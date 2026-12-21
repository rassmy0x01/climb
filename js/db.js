// Everything that talks to Supabase lives here.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const ms = t => t ? Date.parse(t) : null;
const iso = n => n == null ? null : new Date(n).toISOString();

const ideaFromRow = r => ({
  id: r.id, title: r.title, platform: r.platform, status: r.status, notes: r.notes, hook: r.hook,
  points: r.points || [], script: r.script, shots: r.shots || [], refs: r.refs || [], pubType: r.pub_type,
  createdAt: ms(r.created_at), updatedAt: ms(r.updated_at), statusAt: ms(r.status_at), publishedAt: ms(r.published_at)
});
const MAP = { createdAt:'created_at', title:'title', platform:'platform', status:'status', notes:'notes', hook:'hook', points:'points', script:'script',
  shots:'shots', refs:'refs', pubType:'pub_type', updatedAt:'updated_at', statusAt:'status_at', publishedAt:'published_at' };
function toRow(patch){
  const r = {};
  for (const [k, v] of Object.entries(patch)) if (MAP[k]) r[MAP[k]] = /At$/.test(k) ? iso(v) : v;
  return r;
}
const eventFromRow = r => ({ id: r.id, type: r.type, ideaId: r.idea_id, parent: r.parent, at: ms(r.at) });
const ok = ({ data, error }) => { if (error) throw error; return data; };

/* auth */
export const getSession = async () => (await sb.auth.getSession()).data.session;
export const onAuth = fn => sb.auth.onAuthStateChange((event, s) => fn(s, event));
const here = () => location.origin + location.pathname;
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password }).then(ok);
export const signUp = (email, password) => sb.auth.signUp({ email, password, options: { emailRedirectTo: here() } }).then(ok);
export const sendReset = email => sb.auth.resetPasswordForEmail(email, { redirectTo: here() }).then(ok);
export const setPassword = password => sb.auth.updateUser({ password }).then(ok);
export const signOut = () => sb.auth.signOut();

/* data */
export async function loadAll(){
  const [p, i, e] = await Promise.all([
    sb.from('profiles').select('*').maybeSingle(),
    sb.from('ideas').select('*'),
    sb.from('events').select('*').order('at')
  ]);
  let profile = ok(p);
  if (!profile) profile = ok(await sb.from('profiles').insert({}).select().single());
  return {
    profile: { startedAt: ms(profile.started_at), seenWeek: ms(profile.seen_week) },
    ideas: ok(i).map(ideaFromRow),
    events: ok(e).map(eventFromRow)
  };
}
export const insertIdea = async body => ideaFromRow(ok(await sb.from('ideas').insert(toRow(body)).select().single()));
export const updateIdea = (id, patch) => sb.from('ideas').update(toRow(patch)).eq('id', id).then(ok);
export const deleteIdea = id => sb.from('ideas').delete().eq('id', id).then(ok);
export const insertEvent = async (type, ideaId, parent = false, at = Date.now()) =>
  eventFromRow(ok(await sb.from('events').insert({ type, idea_id: ideaId, parent, at: iso(at) }).select().single()));
export const deleteEvent = id => sb.from('events').delete().eq('id', id).then(ok);
export const setSeenWeek = t => sb.from('profiles').update({ seen_week: iso(t) }).not('user_id', 'is', null).then(ok);

/* reference images (private bucket, folder per user) */
export async function uploadRef(uid, file){
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  ok(await sb.storage.from('refs').upload(path, file, { contentType: file.type || 'image/jpeg' }));
  return path;
}
export async function signedUrls(paths){
  if (!paths.length) return {};
  const data = ok(await sb.storage.from('refs').createSignedUrls(paths, 3600));
  return Object.fromEntries(data.filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
}
export const removeRef = path => sb.storage.from('refs').remove([path]);

/* notifications */
export async function getPushKey(){
  const r = await fetch(`${SUPABASE_URL}/functions/v1/notify?key=1`, { headers: { apikey: SUPABASE_KEY } });
  if (!r.ok) throw new Error('Notifications are not set up on the server yet');
  return r.json();
}
export async function saveSub(sub){
  const j = sub.toJSON();
  ok(await sb.from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' }));
}
export const deleteSub = endpoint => sb.from('push_subs').delete().eq('endpoint', endpoint).then(ok);
export async function replaceQueue(items){
  ok(await sb.from('push_queue').delete().is('sent_at', null));
  if (items.length) ok(await sb.from('push_queue').insert(items.map(i => ({ kind: i.kind, title: i.title, body: i.body, send_at: iso(i.at) }))));
}
export async function sendNow(){
  await fetch(`${SUPABASE_URL}/functions/v1/notify`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}' });
}

/* wipe all of this user's data (test tools) */
export async function resetAll(uid){
  const files = ok(await sb.storage.from('refs').list(uid, { limit: 1000 })) || [];
  if (files.length) ok(await sb.storage.from('refs').remove(files.map(f => `${uid}/${f.name}`)));
  ok(await sb.from('push_queue').delete().not('id', 'is', null));
  ok(await sb.from('events').delete().not('id', 'is', null));
  ok(await sb.from('ideas').delete().not('id', 'is', null));
  ok(await sb.from('profiles').delete().not('user_id', 'is', null));
}
