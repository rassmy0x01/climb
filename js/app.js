import { RULES, TIERS, DAY, wkStart, addDays, tierIdx, gainFor, decayFor, rankOf, replay, seasons } from './engine.js';
import { badge, STAR } from './badges.js';
import * as db from './db.js';

/* ---------------- helpers ---------------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
/* test mode: a time offset so a week can be skipped; stored on this device only */
let OFFSET = 0, TEST = false;
try { OFFSET = +localStorage.getItem('climb-offset') || 0; TEST = localStorage.getItem('climb-test') === '1'; } catch {}
const now = () => Date.now() + OFFSET;
const PLAT = { youtube:'YouTube', instagram:'Instagram' };
const ST = { bank:'Bank', active:'Working', ready:'Ready to film', filmed:'Filmed', editing:'Editing', published:'Published', dropped:'Dropped' };
const PIPE = ['active','ready','filmed','editing'];
const ago = t => { const d = Math.floor((now()-t)/DAY); return d<=0 ? 'today' : d===1 ? 'yesterday' : d<14 ? `${d} days ago` : `${Math.round(d/7)} weeks ago`; };
const date = t => new Date(t).toLocaleDateString('en-GB', { day:'numeric', month:'short' });
const weekday = t => new Date(t).toLocaleDateString('en-GB', { weekday:'long' });
const star = (cls = '') => STAR.replace('class="star"', `class="star ${cls}"`);
let toastT;
function toast(t){ const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2200); }
function fail(err){ console.error(err); toast(navigator.onLine ? 'Could not save. Try again' : 'You are offline'); }

/* ---------------- state ---------------- */
const S = { uid:null, email:'', profile:null, ideas:new Map(), events:[], tab:'home', filter:'active', plat:'all',
  open:null, back:'ideas', capPlat:'youtube', urls:{}, step:null, loaded:false };
let R = replay([], now(), now());
const ideas = () => [...S.ideas.values()];
const inPipe = p => ideas().filter(i => i.platform===p && PIPE.includes(i.status));
const pts = i => (i.points||[]).filter(p => p.trim());
const meetsReady = i => (i.hook||'').trim() && pts(i).length >= RULES.readyPoints;
const hasEvent = (type, id) => S.events.some(e => e.type===type && e.ideaId===id);
const started = () => S.profile?.startedAt ?? now();

/* ---------------- views ---------------- */
function show(v){
  S.tab = v;
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-'+v));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $('nav').hidden = v === 'signin' || v === 'idea';
  render(); window.scrollTo(0, 0);
}
function render(){
  R = replay(S.events, started(), now());
  if (S.tab === 'home') renderHome();
  if (S.tab === 'ideas') renderIdeas();
  if (S.tab === 'profile') renderProfile();
  if (S.tab === 'idea') renderEditorActions();
  const step = rankOf(R.total).step;
  if (S.step != null && step > S.step) showRankUp();
  if (S.loaded) S.step = step;
}

/* ---------------- home ---------------- */
function renderHome(){
  const rk = rankOf(R.total), w = R.week, se = seasons(R, started(), S.events, now()).at(-1);
  $('h-season').textContent = `SEASON ${se.n}`;
  $('h-week').textContent = `WEEK ${se.weekOf} OF ${RULES.seasonWeeks}`;
  $('h-hero').innerHTML = badge(rk.t, 200, false, rk.name+' badge') +
    [[34,'left:12%;top:8%'],[16,'left:22%;top:34%'],[30,'right:14%;bottom:12%'],[14,'right:11%;bottom:38%']]
      .map(([s,p]) => `<svg class="s" width="${s}" height="${s}" viewBox="0 0 24 24" style="${p}" aria-hidden="true"><path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z"/></svg>`).join('');
  $('h-rank').textContent = rk.name;
  $('h-lp').innerHTML = `${rk.lp} LP <span class="muted">(${R.total.toLocaleString('en')} total)</span>`;
  $('h-bar').style.width = Math.max(0, Math.min(100, rk.pct)) + '%';
  $('h-tier').textContent = rk.name; $('h-next').textContent = rk.next;
  $('h-capture').innerHTML = `${star()}<span>CAPTURE IDEA</span>${star()}`;

  const left = Math.max(1, Math.ceil((w.end - now()) / DAY));
  $('h-left').textContent = left === 1 ? 'last day' : `${left} days left`;
  const slot = (done, name, sub, gain) => `<div class="slot ${done?'done':''}"><b><span>${name}</span>${done ? '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 L8.5 15 L16 5.5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<span class="o"></span>'}</b><div class="small">${done ? 'Done' : sub}</div></div>`;
  $('h-quest').innerHTML = slot(w.yt, 'YouTube', 'Not yet') + slot(w.reel, 'IG reel', 'Made for IG');
  const miss = (w.yt?0:1) + (w.reel?0:1), d = Math.min(decayFor(R.total, miss), R.total);
  $('h-warn').hidden = !miss;
  $('h-warn').innerHTML = R.total
    ? `<span>${miss===2 ? 'Miss both and lose' : `Miss the ${w.yt?'reel':'video'} and lose`}</span><span class="px">−${d} LP</span>`
    : `<span>Decay starts once you have LP</span><span class="px">−${decayFor(0, miss)} LP</span>`;

  const al = [];
  ideas().forEach(i => { if (i.status==='active' && meetsReady(i)) al.push({ t:'Looks ready to film', s:i.title||'Untitled', b:'Mark ready', fn:() => setStatus(i.id,'ready') }); });
  for (const p of ['youtube','instagram']){
    const need = p==='youtube' ? !w.yt : !w.reel;
    const rd = ideas().filter(i => i.platform===p && ['ready','filmed','editing'].includes(i.status)).sort((a,b) => PIPE.indexOf(b.status)-PIPE.indexOf(a.status));
    if (need && rd.length) al.push({ t:`${PLAT[p]} still open · ${ST[rd[0].status].toLowerCase()}`, s:rd[0].title||'Untitled', b:'Open', fn:() => openIdea(rd[0].id) });
    else if (need && !inPipe(p).length) al.push({ soft:1, t:`Nothing in progress for ${PLAT[p]}`, s:'Start an idea from the bank.', b:'Bank', fn:() => goBank(p) });
    const free = RULES.slots - inPipe(p).length, bank = ideas().filter(i => i.platform===p && i.status==='bank').length;
    if (free>0 && bank && inPipe(p).length) al.push({ soft:1, t:`${free} free ${PLAT[p]} slot`, s:`${bank} waiting in the bank.`, b:'Bank', fn:() => goBank(p) });
  }
  ideas().filter(i => i.status==='ready' && now()-i.statusAt > RULES.stalePickedDays*DAY)
    .forEach(i => al.push({ t:`Ready since ${ago(i.statusAt)} · film it`, s:i.title||'Untitled', b:'Open', fn:() => openIdea(i.id) }));
  ideas().filter(i => i.status==='bank' && now()-i.updatedAt > RULES.staleBankDays*DAY).sort((a,b) => a.updatedAt-b.updatedAt).slice(0,2)
    .forEach(i => al.push({ soft:1, t:`Cooling down · ${ago(i.createdAt)}`, s:i.title||'Untitled', b:'Open', fn:() => openIdea(i.id) }));
  $('h-alerts').innerHTML = al.length
    ? al.map((a,n) => `<div class="al ${a.soft?'soft':''}"><div><p class="t u" dir="auto">${esc(a.t)}</p><p class="s u" dir="auto">${esc(a.s)}</p></div><button class="btn ${a.soft?'':'ink'}" data-al="${n}">${a.b}</button></div>`).join('')
    : `<div class="al soft"><div><p class="t">${S.ideas.size ? 'All clear' : 'Start with one idea'}</p><p class="s">${S.ideas.size ? 'Go make something.' : 'Tap Capture idea. One line is enough.'}</p></div></div>`;
  $('h-alerts').onclick = e => { const b = e.target.closest('[data-al]'); if (b) al[+b.dataset.al].fn(); };
}
function goBank(p){ S.filter = 'bank'; S.plat = p; show('ideas'); }

/* ---------------- ideas ---------------- */
function card(i){
  const cold = i.status==='bank' && now()-i.updatedAt > RULES.staleBankDays*DAY;
  let right = '', extra = '';
  if (i.status==='bank') right = (cold ? 'Cooling down · ' : '') + ago(i.createdAt);
  else if (i.status==='active'){ const have = ((i.hook||'').trim()?1:0) + Math.min(pts(i).length, RULES.readyPoints); right = `${(i.hook||'').trim()?'hook':'no hook'} + ${Math.min(pts(i).length,RULES.readyPoints)}/${RULES.readyPoints} points`; extra = `<div class="mini"><i style="width:${have/(RULES.readyPoints+1)*100}%"></i></div>`; }
  else if (i.status==='published') right = date(i.publishedAt || i.statusAt);
  else right = `since ${ago(i.statusAt)}`;
  const meta = [];
  if (i.status!=='active' && pts(i).length) meta.push(`${pts(i).length} points`);
  if ((i.shots||[]).length) meta.push(`${i.shots.filter(s=>s.done).length}/${i.shots.length} shots`);
  if ((i.refs||[]).length) meta.push(`${i.refs.length} refs`);
  if (i.status==='published' && i.platform==='youtube'){ const n = S.events.filter(e => e.type==='cut' && e.ideaId===i.id && e.parent).length; if (n) meta.push(`${n} cut reels`); }
  const tag = S.filter==='active' ? `<span class="tag ${i.status==='ready'?'ink':''}">${ST[i.status]}</span>` : `<span class="tag">${PLAT[i.platform]}</span>`;
  return `<button class="card ${cold?'cold':''}" data-id="${esc(i.id)}"><span class="row">${tag}<span>${esc(right)}</span></span>
    <span class="ti u" dir="auto">${esc(i.title||'Untitled')}</span>${extra}${meta.length ? `<span class="meta">${meta.join('<span>·</span>')}</span>` : ''}</button>`;
}
function renderIdeas(){
  document.querySelectorAll('#i-filter button').forEach(b => b.classList.toggle('on', b.dataset.f===S.filter));
  document.querySelectorAll('#i-plat button').forEach(b => b.classList.toggle('on', b.dataset.p===S.plat));
  $('i-plat').hidden = S.filter==='active';
  $('i-count').textContent = `${ideas().filter(i => i.status==='bank').length} IN BANK`;
  let html = '';
  if (S.filter==='active'){
    for (const p of ['youtube','instagram']){
      const l = inPipe(p).sort((a,b) => PIPE.indexOf(b.status)-PIPE.indexOf(a.status));
      html += `<div class="lane-h"><span>${PLAT[p]}</span><span class="px">${l.length}/${RULES.slots} SLOTS</span></div>` + l.map(card).join('');
      if (l.length < RULES.slots) html += `<button class="empty" data-bank="${p}">${star()} Free slot — pick from the bank</button>`;
    }
  } else {
    const l = ideas().filter(i => i.status===S.filter && (S.plat==='all' || i.platform===S.plat))
      .sort((a,b) => S.filter==='published' ? (b.publishedAt||0)-(a.publishedAt||0) : b.updatedAt-a.updatedAt);
    html = l.map(card).join('') || `<div class="empty" style="border-style:dashed">${S.filter==='bank' ? 'No ideas here yet. Capture one from Home.' : 'Nothing here yet.'}</div>`;
  }
  $('i-body').innerHTML = html;
}

/* ---------------- editor ---------------- */
async function openIdea(id){
  const i = S.ideas.get(id); if (!i) return;
  if (S.tab!=='idea') S.back = S.tab;
  S.open = id; show('idea');
  $('e-title').value = i.title||''; $('e-notes').value = i.notes||''; $('e-hook').value = i.hook||''; $('e-script').value = i.script||'';
  $('e-link').value = ''; $('e-out').hidden = true; $('e-copyhint').textContent = '';
  renderEditorLists(); renderEditorActions();
  const imgs = (i.refs||[]).filter(r => r.kind==='image' && !S.urls[r.path]).map(r => r.path);
  if (imgs.length){ try { Object.assign(S.urls, await db.signedUrls(imgs)); if (S.open===id) renderRefs(); } catch(e){ console.error(e); } }
}
function closeIdea(){ if (S.open) flush(S.open); S.open = null; show(S.back || 'ideas'); }
function renderEditorLists(){
  const i = S.ideas.get(S.open); if (!i) return;
  $('e-points').innerHTML = (i.points||[]).map((p,n) => `<div class="li"><span class="num">${n+1}</span><input type="text" class="u" dir="auto" id="e-p-${n}" data-pi="${n}" value="${esc(p)}" placeholder="Point ${n+1}"><button class="x" data-pdel="${n}" aria-label="Remove point">×</button></div>`).join('');
  $('e-pcount').textContent = `${Math.min(pts(i).length,RULES.readyPoints)}/${RULES.readyPoints} FOR READY`;
  const sh = i.shots||[];
  $('e-shots').innerHTML = sh.map((s,n) => `<div class="li ${s.done?'done':''}"><input type="checkbox" data-sc="${n}" ${s.done?'checked':''} aria-label="Shot done"><input type="text" class="u" dir="auto" id="e-s-${n}" data-si="${n}" value="${esc(s.t)}" placeholder="Shot ${n+1}"><button class="x" data-sdel="${n}" aria-label="Remove shot">×</button></div>`).join('');
  $('e-scount').textContent = sh.length ? `${sh.filter(s=>s.done).length}/${sh.length}` : '';
  renderRefs();
  const cut = i.status==='published' && i.platform==='youtube';
  $('e-cuts').hidden = !cut;
  $('e-ccount').textContent = cut ? `${S.events.filter(e => e.type==='cut' && e.ideaId===i.id && e.parent).length} LOGGED` : '';
}
function renderRefs(){
  const i = S.ideas.get(S.open); if (!i) return;
  $('e-refs').innerHTML = (i.refs||[]).map((r,n) => r.kind==='image'
    ? `<div class="ref">${S.urls[r.path] ? `<img src="${esc(S.urls[r.path])}" alt="">` : '<span>Loading…</span>'}<button class="x" data-rdel="${n}" aria-label="Remove">×</button></div>`
    : `<a class="ref" href="${/^https:\/\//i.test(r.url)?esc(r.url):'#'}" target="_blank" rel="noopener"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7.5 10.5 L10.5 7.5"/><path d="M8 5 L10 3 A3 3 0 0 1 15 7.5 L13 9.5"/><path d="M10 13 L8 15 A3 3 0 0 1 3 10.5 L5 8.5"/></svg><span>${esc(r.url.replace(/^https?:\/\/(www\.)?/,'').slice(0,60))}</span><button class="x" data-rdel="${n}" aria-label="Remove">×</button></a>`
  ).join('') + `<label class="ref add" for="e-img" aria-label="Add image">+</label>`;
}
function renderEditorActions(){
  const i = S.ideas.get(S.open); if (!i) return;
  $('e-status').textContent = ST[i.status]; $('e-status').className = 'tag' + (i.status==='ready' ? ' ink' : '');
  document.querySelectorAll('#e-plat button').forEach(b => { b.classList.toggle('on', b.dataset.p===i.platform); b.disabled = i.status==='published'; });
  const full = p => inPipe(p).filter(x => x.id!==i.id).length >= RULES.slots, A = [];
  let hint = '';
  const big = (label, act, kind='ink', dis=false) => `<button class="big ${kind==='out'?'out':''}" data-act="${act}" ${dis?'disabled':''}>${kind==='ink'?star():''}<span>${label}</span>${kind==='ink'?star():''}</button>`;
  const sm = (label, act) => `<button class="btn ghost" data-act="${act}">${label}</button>`;
  const g = t => gainFor(t, R.total);
  switch (i.status){
    case 'bank': A.push(big('START WORKING','active','ink',full(i.platform)), sm('Drop','dropped')); if (full(i.platform)) hint = `Both ${PLAT[i.platform]} slots are taken. Finish or drop one first.`; break;
    case 'active': { const r = meetsReady(i), first = !hasEvent('ready', i.id);
      A.push(big(`MARK READY${first?` · +${g('ready')} LP`:''}`,'ready', r?'ink':'out', !r), sm('Back to bank','bank'));
      if (!r) hint = (i.hook||'').trim() ? `Needs ${RULES.readyPoints-pts(i).length} more point${RULES.readyPoints-pts(i).length>1?'s':''} to unlock.` : `Needs a hook${pts(i).length<RULES.readyPoints?` and ${RULES.readyPoints-pts(i).length} more point${RULES.readyPoints-pts(i).length>1?'s':''}`:''} to unlock.`;
      break; }
    case 'ready': A.push(big('FILMED','filmed'), sm('Back to working','active')); break;
    case 'filmed': A.push(big('EDITING','editing'), sm('Back to ready','ready')); break;
    case 'editing': A.push(big('PUBLISH','publish'), sm('Back to filmed','filmed')); break;
    case 'published': A.push(sm('Unpublish','unpublish')); break;
    case 'dropped': A.push(big('BACK TO BANK','bank')); break;
  }
  if (i.status!=='published') A.push(sm('Delete idea','delete'));
  $('e-actions').innerHTML = A.join('') + (hint ? `<p class="hint">${esc(hint)}</p>` : '');
}

/* writes: optimistic, one at a time per idea */
const chains = {}, timers = {};
const queue = (key, fn) => (chains[key] = (chains[key] || Promise.resolve()).then(fn).catch(fail));
function patchIdea(id, patch, delay = 700){
  const i = S.ideas.get(id); if (!i) return;
  Object.assign(i, patch, { updatedAt: now() });
  i._dirty = { ...(i._dirty||{}), ...patch, updatedAt: i.updatedAt };
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => flush(id), delay);
}
function flush(id){
  clearTimeout(timers[id]); delete timers[id];
  const i = S.ideas.get(id); if (!i?._dirty) return;
  const p = i._dirty; delete i._dirty;
  return queue('idea-'+id, () => db.updateIdea(id, p));
}
async function addEvent(type, ideaId, parent = false){
  const g = gainFor(type, R.total);
  const tmp = { id:'tmp-'+Math.random(), type, ideaId, parent, at:now() };
  S.events.push(tmp); render(); toast(`+${g} LP`); schedulePlan();
  try { const e = await db.insertEvent(type, ideaId, parent, tmp.at); Object.assign(tmp, e); }
  catch(err){ S.events = S.events.filter(x => x !== tmp); render(); fail(err); }
}
async function removeEvent(e){
  S.events = S.events.filter(x => x !== e); render(); schedulePlan();
  try { await db.deleteEvent(e.id); } catch(err){ S.events.push(e); render(); fail(err); }
}
async function setStatus(id, to){
  const i = S.ideas.get(id); if (!i) return;
  if (PIPE.includes(to) && !PIPE.includes(i.status) && inPipe(i.platform).length >= RULES.slots){ toast(`No free ${PLAT[i.platform]} slot`); return; }
  if (to==='ready' && !meetsReady(i)) return;
  patchIdea(id, { status:to, statusAt:now() }, 0); schedulePlan();
  if (to==='ready' && !hasEvent('ready', id)) await addEvent('ready', id); else render();
  if (S.tab==='idea') renderEditorLists();
}

/* ---------------- modal ---------------- */
function modal(html){ $('modal').innerHTML = html; $('modal').classList.add('on'); $('scrim').classList.add('on'); }
function closeModal(){ $('modal').classList.remove('on'); if (!$('cap').classList.contains('on')) $('scrim').classList.remove('on'); }
function confirmBox(title, body, yes, fn){
  modal(`<h2>${esc(title)}</h2><p>${esc(body)}</p><button class="big" data-m="yes"><span></span><span>${esc(yes)}</span><span></span></button><button class="btn ghost" data-m="no">Cancel</button>`);
  $('modal').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; closeModal(); if (b.dataset.m==='yes') fn(); };
}
function publish(id){
  const i = S.ideas.get(id), g = t => gainFor(t, R.total);
  const head = `<div style="display:flex;justify-content:center;gap:8px">${star()}${star('big-s')}${star()}</div>`;
  if (i.platform==='youtube'){
    modal(`${head}<h2>Publish video</h2><p>Counts for this week's YouTube goal.</p>
      <button class="choice ink" data-pub="yt"><span><span>Published on YouTube</span><span class="px">+${g('yt')} LP</span></span><span class="small">Counts for this week</span></button>
      <button class="btn ghost" data-pub="">Cancel</button>`);
  } else {
    modal(`${head}<h2>Publish reel</h2><p>Was it made for Instagram, or cut from a YouTube video?</p>
      <button class="choice ink" data-pub="reel"><span><span>Made for Instagram</span><span class="px">+${g('reel')} LP</span></span><span class="small">Counts for this week's reel</span></button>
      <button class="choice" data-pub="cut"><span><span>Cut from YouTube</span><span class="px">+${g('cut')} LP</span></span><span class="small">Earns LP, doesn't count for the week</span></button>
      <button class="btn ghost" data-pub="">Cancel</button>`);
  }
  $('modal').onclick = async e => {
    const b = e.target.closest('[data-pub]'); if (!b) return; closeModal();
    const t = b.dataset.pub; if (!t) return;
    patchIdea(id, { status:'published', statusAt:now(), publishedAt:now(), pubType:t }, 0);
    await addEvent(t, id); if (S.tab==='idea') renderEditorLists();
  };
}
function unpublish(id){
  confirmBox('Unpublish?', 'The LP from publishing is removed and it goes back to Editing.', 'UNPUBLISH', async () => {
    const i = S.ideas.get(id);
    const e = S.events.filter(x => ['yt','reel','cut'].includes(x.type) && x.ideaId===id && !x.parent && (!i.pubType || x.type===i.pubType)).sort((a,b) => b.at-a.at)[0];
    patchIdea(id, { status:'editing', statusAt:now(), publishedAt:null, pubType:null }, 0);
    if (e) await removeEvent(e); else render();
    renderEditorLists();
  });
}
function delIdea(id){
  confirmBox('Delete this idea?', 'It is removed for good. LP already earned from it stays.', 'DELETE', async () => {
    const i = S.ideas.get(id); clearTimeout(timers[id]);
    S.ideas.delete(id); S.open = null; show('ideas');
    try { await db.deleteIdea(id); (i.refs||[]).filter(r => r.kind==='image').forEach(r => db.removeRef(r.path)); }
    catch(err){ S.ideas.set(id, i); render(); fail(err); }
  });
}

/* ---------------- rank up & week result ---------------- */
function showRankUp(){
  const rk = rankOf(R.total), F = 'var(--paper)';
  const stars = [[38,'left:8%;top:14%'],[18,'left:20%;top:22%'],[30,'right:10%;top:40%'],[16,'right:22%;top:36%'],[22,'left:14%;top:48%'],[14,'right:14%;top:16%']]
    .map(([s,p]) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true" style="position:absolute;${p};fill:${F}"><path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z"/></svg>`).join('');
  const t = tierIdx(R.total), m = RULES.mult[t], d = RULES.decay[t];
  $('rankup-in').innerHTML = `${stars}<div class="px" style="text-align:center;margin-top:40px">RANK UP</div>
    <div style="display:grid;place-items:center;margin-top:20px">${badge(rk.t, 250, true, rk.name+' badge')}</div>
    <div style="text-align:center"><div class="px small">PROMOTED TO</div><h1 style="font-size:46px;margin-top:6px">${rk.name}</h1></div>
    <div style="margin-top:auto;display:flex;flex-direction:column;gap:12px">
      <div style="border:2px solid ${F};border-radius:16px;padding:12px 14px;font-size:14px">Here gains are ×${m} and a missed week costs −${d} LP</div>
      <button class="big light" id="ru-ok">${star()}<span>KEEP CLIMBING</span>${star()}</button></div>`;
  $('rankup').classList.add('on');
  $('ru-ok').onclick = () => $('rankup').classList.remove('on');
}
function checkWeekResult(){
  const closed = R.weeks.filter(w => w.end > started() && w.end > (S.profile.seenWeek || 0));
  if (!closed.length) return;
  const w = closed.at(-1), lostAll = closed.reduce((a,x) => a + x.lost, 0);
  const se = seasons(R, started(), S.events, w.start).at(-1);
  const title = !w.miss ? 'Week secured' : w.miss===1 ? 'Half a week' : 'Missed week';
  const sub = !w.miss ? 'Video and reel both shipped. No decay.' : w.miss===1 ? `You shipped the ${w.yt?'video':'reel'} but missed the ${w.yt?'reel':'video'}, so half the decay hit.` : 'Nothing was published, so the full decay hit.';
  const row = (t, ok, s) => `<div class="box" style="padding:14px 16px;display:flex;align-items:center;gap:14px;${ok?'':'border-style:dashed;background:none'}">
    <div style="width:34px;height:34px;border-radius:50%;border:2px solid var(--ink);background:${ok?'var(--ink)':'none'};display:grid;place-items:center;flex:none">${ok ? '<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 L8.5 15 L16 5.5" stroke="#F6F4EF" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" stroke="#111" stroke-width="2.6" stroke-linecap="round"><path d="M3 3 L13 13 M13 3 L3 13"/></svg>'}</div>
    <div><div style="font-weight:700;font-size:17px">${t}</div><div class="small">${s}</div></div></div>`;
  const ready = ideas().filter(i => i.status==='ready');
  const keep = Math.max(0, Math.min(100, (w.after % 100))), gone = Math.min(100 - keep, w.lost);
  $('week-in').innerHTML = `<div class="px small" style="margin-top:20px">WEEK ${se.weekOf} · RESULT</div>
    <h1 style="font-size:38px">${title}</h1><p>${sub}</p>
    ${row('YouTube video', w.yt>0, w.yt ? `${w.yt} published` : 'Nothing published')}
    ${row('Instagram reel', w.reel>0, w.reel ? `${w.reel} made for Instagram` : 'Nothing made for Instagram')}
    ${w.miss ? `<div style="border:2px solid var(--ink);border-radius:20px;background:var(--ink);color:var(--paper);padding:18px;display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-weight:700">Decay</span><span class="px" style="font-size:24px">−${w.lost} LP</span></div>
      <div style="height:16px;border:2px solid var(--paper);border-radius:99px;overflow:hidden;display:flex"><div style="width:${keep}%;background:var(--paper)"></div><div style="width:${gone}%;background:repeating-linear-gradient(135deg,var(--paper) 0 3px,var(--ink) 3px 7px)"></div></div>
      <div class="small" style="display:flex;justify-content:space-between;gap:8px"><span>${rankOf(w.after).name} · ${w.before} → ${w.after} LP</span></div></div>` : ''}
    ${closed.length>1 ? `<p class="small">${closed.length} weeks closed since you last looked: −${lostAll} LP in all.</p>` : ''}
    ${ready.length ? `<div class="box" style="padding:14px 16px;display:flex;gap:12px;align-items:center">${star('big-s')}<div style="font-size:15px">You have ${ready.length} idea${ready.length>1?'s':''} ready to film. Start the week with one.</div></div>` : ''}
    <button class="big" id="wk-ok" style="margin-top:auto"><span></span><span>GOT IT</span><span></span></button>`;
  $('week').classList.add('on');
  $('wk-ok').onclick = () => { $('week').classList.remove('on'); S.profile.seenWeek = w.end; db.setSeenWeek(w.end).catch(console.error); };
}

/* ---------------- profile ---------------- */
function renderProfile(){
  const rk = rankOf(R.total), ev = S.events, c = t => ev.filter(e => e.type===t).length, all = seasons(R, started(), ev, now()), cur = all.at(-1);
  $('p-season').textContent = `SEASON ${cur.n}`;
  $('p-card').innerHTML = `${badge(rk.t, 86, false, rk.name+' badge')}<div><div style="font-weight:800;font-size:24px">${rk.name}</div><div class="small">${R.total.toLocaleString('en')} LP · climbing since ${date(started())}</div></div>`;
  const full = R.weeks.filter(w => !w.miss).length;
  $('p-stats').innerHTML = [[c('yt'),'YouTube videos'],[c('reel'),'IG reels made'],[c('cut'),'Cut reels'],[c('ready'),'Ideas developed'],[`${full}/${R.weeks.length}`,'Full weeks'],[R.weeks.filter(w=>w.miss).length,'Decay weeks']]
    .map(([n,l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
  $('p-seasons').innerHTML = all.slice().reverse().map(s => `<div class="season">${badge(s.peakRank.t, 56, false, s.peakRank.name)}<div style="flex:1"><div style="font-weight:700">Season ${s.n}${s.current?' · now':''}</div>
    <div class="small">Peak ${esc(s.peakRank.name)} · ${s.yt} videos · ${s.reel} reels · ${s.full}/${s.weeks} full weeks</div><div class="small muted">${date(s.start)} – ${date(addDays(s.end,-1))}</div></div></div>`).join('');
  const lbl = { idea:'Idea captured', ready:'Idea ready to film', yt:'YouTube video published', reel:'Instagram reel published', cut:'Cut reel published', decay:'Weekly decay' };
  const log = R.log.slice().reverse().slice(0, 30);
  $('p-log').innerHTML = log.length ? log.map(e => { const it = e.ideaId && S.ideas.get(e.ideaId);
    const sub = e.type==='decay' ? (e.miss===2 ? 'Nothing published' : 'One of the two missed') : (it ? it.title : '');
    return `<div class="lg"><div><div>${lbl[e.type]}</div><div class="small muted u" dir="auto">${esc(sub)}${sub?' · ':''}${date(e.at)}</div></div><span class="px">${e.lp>0?'+':'−'}${Math.abs(e.lp)}</span></div>`; }).join('')
    : '<div class="empty">LP you earn and lose shows up here.</div>';
  const m = RULES.mult, d = RULES.decay;
  $('p-rules').innerHTML = `<div><b>Gains:</b> YouTube ${RULES.lp.yt} · reel made for IG ${RULES.lp.reel} · cut reel ${RULES.lp.cut} · idea ready ${RULES.lp.ready} · new idea ${RULES.lp.idea}</div>
    <div><b>Harder at the top:</b> ×${m[0]} Iron–Silver, ×${m[3]} Gold–Platinum, ×${m[5]} Emerald–Diamond, ×${m[7]} Master+</div>
    <div><b>Weekly goal:</b> one YouTube video and one reel made for Instagram, ${weekday(wkStart(now()))} to ${weekday(addDays(wkStart(now()),6))}. Cut reels earn LP but don't count.</div>
    <div><b>Decay:</b> −${d[0]} Iron–Silver, −${d[3]} Gold–Platinum, −${d[5]} Emerald–Diamond, −${d[7]} Master+. Half if you ship one of the two. No freezes.</div>
    <div><b>Ladder:</b> 100 LP a division, 4 per tier. Master at 2800, Grandmaster +${RULES.gm}, Challenger +${RULES.ch}.</div>
    <div><b>Seasons:</b> ${RULES.seasonWeeks} weeks each, no reset.</div>
    <div><b>In progress:</b> ${RULES.slots} per platform. Ready needs a hook and ${RULES.readyPoints} points.</div>`;
  renderNotif();
  $('p-account').textContent = S.email ? `Signed in as ${S.email}` : '';
  $('p-test').hidden = !TEST; $('p-testbtn').textContent = TEST ? 'Turn off test mode' : 'Test mode';
  $('p-testtime').textContent = `App time: ${new Date(now()).toLocaleString('en-GB', { weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}${OFFSET ? ' (shifted)' : ''}`;
  drawChart();
}
function drawChart(){
  const svg = $('chart'), W = svg.clientWidth || 320, H = 140;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const h = R.hist.concat([{ at:now(), total:R.total }]);
  const x0 = h[0].at, x1 = Math.max(h.at(-1).at, x0+DAY), mx = Math.max(100, ...h.map(p => p.total));
  const X = t => 6 + (t-x0)/(x1-x0)*(W-12), Y = v => H-8-(v/mx)*(H-28);
  let d = `M${X(h[0].at).toFixed(1)},${Y(h[0].total).toFixed(1)}`; h.slice(1).forEach(p => d += ` H${X(p.at).toFixed(1)} V${Y(p.total).toFixed(1)}`);
  const lines = []; for (let v=400; v<mx; v+=400) lines.push(`<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#111" stroke-dasharray="3 4"/><text x="${W-2}" y="${Y(v)-4}" text-anchor="end" font-size="11" fill="#111">${TIERS[Math.min(v/400,9)]}</text>`);
  svg.innerHTML = lines.join('') + `<path d="${d}" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round"/><circle cx="${X(now())}" cy="${Y(R.total)}" r="5" fill="#111"/>`;
}
new ResizeObserver(() => S.tab==='profile' && drawChart()).observe($('chart'));

/* ---------------- notifications ----------------
   The app plans the next weeks of reminders (it knows the rules); the server sends them when due. */
const NOTIF_ON = () => 'Notification' in window && Notification.permission === 'granted';
const standalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function at(dayMs, weekdayFromStart, hour){ const d = new Date(addDays(dayMs, weekdayFromStart)); d.setHours(hour, 0, 0, 0); return d.getTime(); }
function plan(){
  const out = [], t = Date.now(), w = R.week, total = R.total;
  const missing = (yt, reel) => [!yt && 'a YouTube video', !reel && 'a reel made for Instagram'].filter(Boolean);
  for (let k = 0; k < 4; k++){
    const ws = addDays(w.start, 7*k), cur = k === 0, miss = cur ? missing(w.yt, w.reel) : missing(0, 0);
    if (!cur) out.push({ kind:'week-start', at:at(ws, 0, 10), title:'New week', body:'One YouTube video and one reel made for Instagram. Go climb.' });
    if (!miss.length) continue;
    const lose = Math.min(decayFor(total, miss.length), total);
    const cost = lose ? ` or lose ${lose} LP` : '';
    out.push({ kind:'mid-week', at:at(ws, 3, 19), title:'Halfway through the week', body:`Still to do: ${miss.join(' and ')}.` });
    out.push({ kind:'two-days', at:at(ws, 5, 19), title:'2 days left', body:`Ship ${miss.join(' and ')}${cost}.` });
    out.push({ kind:'last-day', at:at(ws, 6, 19), title:'Last day of the week', body:`${miss.join(' and ').replace(/^a/, 'A')} still missing${cost}.` });
  }
  ideas().filter(i => i.status==='ready').forEach(i => {
    const d = new Date(i.statusAt + RULES.stalePickedDays*DAY); d.setHours(18, 0, 0, 0);
    out.push({ kind:'ready-wait', at:d.getTime(), title:'Ready and waiting', body:`“${i.title||'Untitled'}” has been ready to film for a week.` });
  });
  const cold = ideas().filter(i => i.status==='bank').sort((a,b) => a.updatedAt-b.updatedAt)[0];
  if (cold){ const d = new Date(cold.updatedAt + RULES.staleBankDays*DAY); d.setHours(13, 0, 0, 0); out.push({ kind:'cooling', at:d.getTime(), title:'An idea is cooling down', body:`“${cold.title||'Untitled'}” has waited 3 weeks in the bank.` }); }
  return out.filter(x => x.at > t).sort((a,b) => a.at-b.at).slice(0, 40);
}
let planT;
function schedulePlan(){
  if (!S.uid || OFFSET) return; // never plan from shifted test time
  clearTimeout(planT); planT = setTimeout(() => db.replaceQueue(plan()).catch(console.error), 1500);
}
function renderNotif(){
  const el = $('p-notif'), supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let html;
  if (!supported || !standalone()) html = `<p class="small">${standalone() ? 'This device does not support notifications.' : 'Add Climb to your Home Screen first (Safari → Share → Add to Home Screen), then open it from there to turn notifications on.'}</p>`;
  else if (NOTIF_ON()) html = `<p class="small">On for this device. You get a nudge midweek, 2 days before the week closes and on the last day if something is missing, plus ideas that wait too long.</p>
    <div class="two"><button id="n-test">Send a test</button><button id="n-off">Turn off</button></div>`;
  else if (Notification.permission === 'denied') html = '<p class="small">Notifications are blocked. Turn them on for Climb in iPhone Settings → Notifications.</p>';
  else html = `<p class="small">Get reminded before the week closes, and when ideas wait too long.</p><button class="big" id="n-on">${star()}<span>TURN ON</span>${star()}</button>`;
  el.innerHTML = html;
}
$('p-notif').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (b.id === 'n-on'){
      if (await Notification.requestPermission() !== 'granted'){ renderNotif(); return; }
      const key = await db.getPushKey(), raw = Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/') + '==='.slice((key.length+3)%4)), c => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
      await db.saveSub(sub); await db.replaceQueue(plan()); toast('NOTIFICATIONS ON');
    }
    if (b.id === 'n-test'){
      const sub = await reg.pushManager.getSubscription(); if (sub) await db.saveSub(sub);
      await db.replaceQueue([{ kind:'test', at:Date.now()-1000, title:'Climb', body:'Notifications work. Now go make something.' }, ...plan()]);
      await db.sendNow(); toast('SENT');
    }
    if (b.id === 'n-off'){
      const sub = await reg.pushManager.getSubscription();
      if (sub){ await db.deleteSub(sub.endpoint); await sub.unsubscribe(); }
      toast('NOTIFICATIONS OFF');
    }
  } catch(err){ console.error(err); toast(err.message?.slice(0, 60) || 'Could not do that'); }
  renderNotif();
};

/* ---------------- copy for Claude ---------------- */
function ideaText(i){
  const L = [`# ${i.title||'Untitled'}`, `Platform: ${PLAT[i.platform]} · Status: ${ST[i.status]}`];
  if ((i.hook||'').trim()) L.push('', '## Hook', i.hook.trim());
  if (pts(i).length) L.push('', '## Main points', ...pts(i).map((p,n) => `${n+1}. ${p.trim()}`));
  if ((i.notes||'').trim()) L.push('', '## Notes', i.notes.trim());
  if ((i.script||'').trim()) L.push('', '## Script', i.script.trim());
  const sh = (i.shots||[]).filter(s => s.t.trim()); if (sh.length) L.push('', '## Shot list', ...sh.map(s => `- [${s.done?'x':' '}] ${s.t.trim()}`));
  const lk = (i.refs||[]).filter(r => r.kind==='link'), im = (i.refs||[]).filter(r => r.kind==='image').length;
  if (lk.length || im) L.push('', '## References', ...lk.map(r => `- ${r.url}`), ...(im ? [`- ${im} image${im>1?'s':''} (not included)`] : []));
  return L.join('\n');
}

/* ---------------- events ---------------- */
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); };
$('i-filter').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.filter = b.dataset.f; S.plat = 'all'; renderIdeas(); };
$('i-plat').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.plat = b.dataset.p; renderIdeas(); };
$('i-body').onclick = e => { const c = e.target.closest('.card'); if (c) return openIdea(c.dataset.id); const f = e.target.closest('[data-bank]'); if (f) goBank(f.dataset.bank); };
$('e-back').onclick = () => closeIdea();
$('e-title').oninput = e => patchIdea(S.open, { title:e.target.value });
$('e-notes').oninput = e => patchIdea(S.open, { notes:e.target.value });
$('e-script').oninput = e => patchIdea(S.open, { script:e.target.value });
$('e-hook').oninput = e => { patchIdea(S.open, { hook:e.target.value }); renderEditorActions(); };
$('e-plat').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const i = S.ideas.get(S.open);
  if (b.dataset.p===i.platform) return;
  if (PIPE.includes(i.status) && inPipe(b.dataset.p).length >= RULES.slots){ toast(`No free ${PLAT[b.dataset.p]} slot`); return; }
  patchIdea(S.open, { platform:b.dataset.p }, 0); renderEditorActions(); };
$('e-points').oninput = e => { const n = e.target.dataset.pi; if (n==null) return; const i = S.ideas.get(S.open), p = [...i.points]; p[n] = e.target.value;
  patchIdea(S.open, { points:p }); $('e-pcount').textContent = `${Math.min(pts(i).length,RULES.readyPoints)}/${RULES.readyPoints} FOR READY`; renderEditorActions(); };
$('e-points').onclick = e => { const n = e.target.dataset.pdel; if (n==null) return; const i = S.ideas.get(S.open), p = [...i.points]; p.splice(n,1); patchIdea(S.open, { points:p }); renderEditorLists(); renderEditorActions(); };
$('e-addp').onclick = () => { const i = S.ideas.get(S.open), p = [...(i.points||[]), '']; patchIdea(S.open, { points:p }); renderEditorLists(); $('e-p-'+(p.length-1))?.focus(); };
$('e-shots').oninput = e => { const n = e.target.dataset.si; if (n==null) return; const i = S.ideas.get(S.open), s = i.shots.map(x => ({...x})); s[n].t = e.target.value; patchIdea(S.open, { shots:s }); };
$('e-shots').onchange = e => { const n = e.target.dataset.sc; if (n==null) return; const i = S.ideas.get(S.open), s = i.shots.map(x => ({...x})); s[n].done = e.target.checked; patchIdea(S.open, { shots:s }, 0); renderEditorLists(); };
$('e-shots').onclick = e => { const n = e.target.dataset.sdel; if (n==null) return; const i = S.ideas.get(S.open), s = i.shots.map(x => ({...x})); s.splice(n,1); patchIdea(S.open, { shots:s }); renderEditorLists(); };
$('e-adds').onclick = () => { const i = S.ideas.get(S.open), s = [...(i.shots||[]).map(x => ({...x})), { t:'', done:false }]; patchIdea(S.open, { shots:s }); renderEditorLists(); $('e-s-'+(s.length-1))?.focus(); };
$('e-addl').onclick = () => { let v = $('e-link').value.trim(); if (!v) return; if (!/^https?:\/\//i.test(v)) v = 'https://'+v; v = v.replace(/^http:/i, 'https:');
  const i = S.ideas.get(S.open); patchIdea(S.open, { refs:[...(i.refs||[]), { kind:'link', url:v }] }, 0); $('e-link').value = ''; renderRefs(); };
$('e-link').onkeydown = e => { if (e.key==='Enter'){ e.preventDefault(); $('e-addl').click(); } };
$('e-refs').onclick = e => { const n = e.target.dataset.rdel; if (n==null) return; e.preventDefault(); const i = S.ideas.get(S.open), r = [...i.refs], [gone] = r.splice(n,1);
  patchIdea(S.open, { refs:r }, 0); if (gone?.kind==='image') db.removeRef(gone.path).catch(console.error); renderRefs(); };
$('e-img').onchange = async e => {
  const id = S.open, files = [...e.target.files]; e.target.value = '';
  for (const f of files){
    try { toast('Uploading…'); const path = await db.uploadRef(S.uid, f); S.urls[path] = URL.createObjectURL(f);
      const i = S.ideas.get(id); patchIdea(id, { refs:[...(i.refs||[]), { kind:'image', path }] }, 0); if (S.open===id) renderRefs(); }
    catch(err){ fail(err); }
  }
};
$('e-actions').onclick = e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act, id = S.open;
  if (a==='publish') publish(id); else if (a==='unpublish') unpublish(id); else if (a==='delete') delIdea(id); else setStatus(id, a); };
$('e-addcut').onclick = async () => { await addEvent('cut', S.open, true); renderEditorLists(); };
$('e-undocut').onclick = async () => { const e = S.events.filter(x => x.type==='cut' && x.ideaId===S.open && x.parent).sort((a,b) => b.at-a.at)[0]; if (e){ await removeEvent(e); renderEditorLists(); toast('Removed one cut reel'); } };
$('e-copy').onclick = async () => {
  const t = ideaText(S.ideas.get(S.open));
  try { await navigator.clipboard.writeText(t); $('e-out').hidden = true; $('e-copyhint').textContent = 'Copied. Paste it in a chat with Claude.'; toast('COPIED'); }
  catch { $('e-out').value = t; $('e-out').hidden = false; $('e-out').select(); $('e-copyhint').textContent = 'Copy the text above and paste it in a chat with Claude.'; }
};

/* capture sheet */
function openCapture(){ $('cap').classList.add('on'); $('scrim').classList.add('on'); $('cap-save').innerHTML = `${star()}<span>SAVE · +${gainFor('idea', R.total)} LP</span>${star()}`; setTimeout(() => $('cap-in').focus(), 50); }
function closeCapture(){ $('cap').classList.remove('on'); $('scrim').classList.remove('on'); }
$('h-capture').onclick = openCapture;
$('cap-x').onclick = closeCapture;
$('scrim').onclick = () => { closeCapture(); closeModal(); };
$('cap-plat').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.capPlat = b.dataset.p; document.querySelectorAll('#cap-plat button').forEach(x => x.classList.toggle('on', x===b)); };
$('cap').onsubmit = async e => {
  e.preventDefault(); const t = $('cap-in').value.trim(); if (!t) return;
  $('cap-in').value = ''; closeCapture();
  try { const i = await db.insertIdea({ title:t, platform:S.capPlat, status:'bank', createdAt:now(), updatedAt:now(), statusAt:now() }); S.ideas.set(i.id, i); await addEvent('idea', i.id); }
  catch(err){ $('cap-in').value = t; fail(err); }
};
document.addEventListener('keydown', e => { if (e.key==='Escape'){ closeModal(); closeCapture(); } });

/* sign in */
let siMode = 'in', recovering = false;
$('si-mode').onclick = e => { const b = e.target.closest('button'); if (!b) return; siMode = b.dataset.m;
  document.querySelectorAll('#si-mode button').forEach(x => x.classList.toggle('on', x===b));
  $('si-go').innerHTML = `<span></span><span>${siMode==='in'?'SIGN IN':'CREATE ACCOUNT'}</span><span></span>`;
  $('si-pass').autocomplete = siMode==='in' ? 'current-password' : 'new-password';
  $('si-forgot').hidden = siMode!=='in'; $('si-msg').textContent = siMode==='up' ? 'At least 8 characters.' : ''; };
$('si-f').onsubmit = async e => {
  e.preventDefault(); const email = $('si-email').value.trim(), pw = $('si-pass').value;
  $('si-msg').textContent = siMode==='in' ? 'Signing in…' : 'Creating your account…';
  try {
    if (siMode==='in') { await db.signIn(email, pw); $('si-msg').textContent = ''; }
    else { const d = await db.signUp(email, pw); $('si-msg').textContent = d.session ? '' : `Check ${email} and confirm your account, then come back here and sign in.`; }
  } catch(err){ $('si-msg').textContent = err.message || 'That did not work.'; }
};
$('si-forgot').onclick = async () => { const email = $('si-email').value.trim();
  if (!email){ $('si-msg').textContent = 'Type your email first.'; return; }
  try { await db.sendReset(email); $('si-msg').textContent = `Reset link sent to ${email}. Open it, set a new password, then sign in here.`; }
  catch(err){ $('si-msg').textContent = err.message || 'Could not send the link.'; } };
$('si-new-f').onsubmit = async e => {
  e.preventDefault();
  try { await db.setPassword($('si-new').value); recovering = false; $('si-new-f').hidden = true; $('si-f').hidden = false; $('si-mode').hidden = false;
    toast('PASSWORD SAVED'); onSession(await db.getSession()); }
  catch(err){ $('si-msg').textContent = err.message || 'Could not save it.'; } };
$('p-signout').onclick = async () => { await db.signOut(); };

/* test tools */
function setOffset(v){ OFFSET = v; try { localStorage.setItem('climb-offset', String(v)); } catch {} banner(); load(); }
function banner(){ $('testbar').hidden = !OFFSET; $('testbar').textContent = `TEST TIME · ${new Date(now()).toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' })}`; }
$('p-testbtn').onclick = () => { TEST = !TEST; try { localStorage.setItem('climb-test', TEST ? '1' : '0'); } catch {} if (!TEST && OFFSET) setOffset(0); else renderProfile(); };
$('p-day').onclick = () => setOffset(OFFSET + DAY);
$('p-week').onclick = () => setOffset(OFFSET + 7*DAY);
$('p-today').onclick = () => setOffset(0);
$('p-reset').onclick = () => confirmBox('Reset everything?', 'Deletes all your ideas, images and LP, and puts you back at Iron IV from today. This cannot be undone.', 'RESET', async () => {
  try { toast('RESETTING…'); await db.resetAll(S.uid); OFFSET = 0; try { localStorage.setItem('climb-offset', '0'); } catch {}
    S.loaded = false; S.step = null; S.urls = {}; banner(); await load(); show('home'); toast('FRESH START'); }
  catch(err){ fail(err); }
});
banner();

/* ---------------- boot ---------------- */
async function load(){
  try {
    const d = await db.loadAll();
    S.profile = d.profile; S.ideas = new Map(d.ideas.map(i => [i.id, i])); S.events = d.events;
    R = replay(S.events, started(), now());
    if (!S.loaded){ S.step = rankOf(R.total).step; S.loaded = true; }
    render(); checkWeekResult(); schedulePlan();
  } catch(err){ fail(err); }
}
async function onSession(s){
  if (recovering) return;
  if (s){
    const first = S.uid !== s.user.id;
    S.uid = s.user.id; S.email = s.user.email || '';
    if (first){ S.loaded = false; S.step = null; show(S.tab==='signin' || S.tab==='idea' ? 'home' : S.tab); await load(); }
  } else {
    S.uid = null; S.ideas.clear(); S.events = []; S.profile = null; S.loaded = false; S.step = null;
    $('si-badge').innerHTML = badge(3, 140, false, 'Climb'); show('signin');
  }
}
db.onAuth((s, ev) => {
  if (ev === 'PASSWORD_RECOVERY'){ recovering = true; show('signin'); $('si-f').hidden = true; $('si-mode').hidden = true; $('si-new-f').hidden = false; $('si-msg').textContent = 'Choose a new password.'; return; }
  if (!recovering) onSession(s);
});
onSession(await db.getSession());
document.addEventListener('visibilitychange', () => { if (document.visibilityState==='visible' && S.uid && !Object.keys(timers).length) load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(console.error);
