/* =========================================================
   RULES — every game number lives here. Change, push, done.
   ========================================================= */
export const RULES = {
  lp: { idea: 1, ready: 10, yt: 40, reel: 20, cut: 8 },
  // gain multiplier by tier index (0 Iron … 6 Diamond, 7 Master and above)
  mult:  [1, 1, 1, 0.8, 0.8, 0.62, 0.62, 0.48],
  // LP lost when a week ends with nothing published (half if one of the two)
  decay: [25, 25, 25, 40, 40, 55, 55, 75],
  gm: 200, ch: 500,          // LP above Master for Grandmaster / Challenger
  slots: 2,                  // ideas in progress per platform
  weekStartDay: 0,           // 0 = Sunday
  readyPoints: 3,            // points (plus a hook) needed to mark ready
  seasonWeeks: 13,           // about 3 months, no rank reset
  stalePickedDays: 7,
  staleBankDays: 21
};
export const TIERS = ['Iron','Bronze','Silver','Gold','Platinum','Emerald','Diamond','Master','Grandmaster','Challenger'];
export const DIVS = ['IV','III','II','I'];
export const DAY = 864e5;

export function wkStart(ms){ const d=new Date(ms); d.setHours(0,0,0,0); d.setDate(d.getDate()-((d.getDay()-RULES.weekStartDay+7)%7)); return d.getTime(); }
export function addDays(ms,n){ const d=new Date(ms); d.setDate(d.getDate()+n); return d.getTime(); }
export const tierIdx = total => Math.min(Math.floor(total/400), 7);
export const gainFor = (type,total) => Math.round(RULES.lp[type]*RULES.mult[tierIdx(total)]);
export const decayFor = (total,miss) => Math.round(RULES.decay[tierIdx(total)]*miss/2);

export function rankOf(total){
  if (total >= 2800){
    const lp=total-2800, t = lp>=RULES.ch?9 : lp>=RULES.gm?8 : 7;
    const pct = t===9 ? 100 : t===8 ? (lp-RULES.gm)/(RULES.ch-RULES.gm)*100 : lp/RULES.gm*100;
    const next = t===7 ? `${RULES.gm-lp} LP to Grandmaster` : t===8 ? `${RULES.ch-lp} LP to Challenger` : 'Top of the ladder';
    return { t, name:TIERS[t], lp, apex:true, pct, step:t*4+3, next };
  }
  const t=Math.floor(total/400), d=Math.floor((total%400)/100), lp=total%100;
  const nextName = d<3 ? `${TIERS[t]} ${DIVS[d+1]}` : (t<6 ? `${TIERS[t+1]} IV` : 'Master');
  return { t, name:`${TIERS[t]} ${DIVS[d]}`, lp, apex:false, pct:lp, step:t*4+d, next:`${100-lp} LP to ${nextName}` };
}

/* Replays the LP log from the first week to now. Returns the total, a log with
   the LP of every entry, a history for the chart, closed weeks and this week. */
export function replay(events, startedAt, now){
  const evs=[...events].sort((a,b)=>a.at-b.at);
  let total=0, i=0, w=wkStart(Math.min(startedAt, evs[0]?.at ?? startedAt));
  const log=[], hist=[{at:w,total:0}], weeks=[];
  for(;;){
    const we=addDays(w,7); let yt=0, reel=0;
    while(i<evs.length && evs[i].at<we){
      const e=evs[i++]; if(RULES.lp[e.type]==null) continue;
      const g=gainFor(e.type,total); total+=g;
      log.push({...e, lp:g, after:total}); hist.push({at:e.at,total});
      if(e.type==='yt') yt++; if(e.type==='reel') reel++;
    }
    if(we>now) return { total, log, hist, weeks, week:{start:w,end:we,yt,reel} };
    const miss=(yt?0:1)+(reel?0:1), before=total;
    if(miss){ total=Math.max(0,total-decayFor(total,miss)); if(before!==total) log.push({type:'decay',at:we,lp:total-before,after:total,miss}); hist.push({at:we,total}); }
    weeks.push({start:w,end:we,yt,reel,miss,lost:before-total,before,after:total});
    w=we;
  }
}

/* Seasons: blocks of RULES.seasonWeeks weeks from the first week. No reset.
   Weeks are counted by index so clock changes can't shift a boundary. */
export function seasons(R, startedAt, events, now){
  const first=wkStart(startedAt), W=RULES.seasonWeeks;
  const idx=x=>Math.round((wkStart(x)-first)/(7*DAY)), sn=x=>Math.floor(idx(x)/W);
  const cur=sn(now), out=[];
  for(let k=0;k<=cur;k++){
    const inS=x=>sn(x)===k, ev=events.filter(x=>inS(x.at)), c=t=>ev.filter(x=>x.type===t).length;
    const before=R.hist.filter(h=>sn(h.at)<k).slice(-1).map(h=>h.total);
    const peak=Math.max(0,...before,...R.hist.filter(h=>inS(h.at)).map(h=>h.total));
    const wk=R.weeks.filter(w=>inS(w.start));
    out.push({ n:k+1, start:addDays(first,k*W*7), end:addDays(first,(k+1)*W*7), current:k===cur,
      peak, peakRank:rankOf(peak), yt:c('yt'), reel:c('reel'), cut:c('cut'),
      full:wk.filter(w=>!w.miss).length, weeks:wk.length, weekOf:idx(now)-k*W+1 });
  }
  return out;
}
