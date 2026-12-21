// Sends due reminders from push_queue to every device the user turned notifications on for.
// GET ?key  -> the public key the app needs to subscribe.
// anything else -> send what is due (called every 15 minutes by pg_cron).
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const STALE_MS = 12 * 3600 * 1000; // a reminder this late is dropped, not sent

let cached: CryptoKeyPair | null = null;
async function vapidKeys(): Promise<CryptoKeyPair> {
  if (cached) return cached;
  let { data } = await sb.from("push_keys").select("keys").eq("id", 1).maybeSingle();
  if (!data) {
    const exported = await webpush.exportVapidKeys(await webpush.generateVapidKeys({ extractable: true }));
    await sb.from("push_keys").upsert({ id: 1, keys: exported }, { onConflict: "id", ignoreDuplicates: true });
    ({ data } = await sb.from("push_keys").select("keys").eq("id", 1).single());
  }
  cached = await webpush.importVapidKeys(data!.keys, { extractable: false });
  return cached;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const keys = await vapidKeys();
    if (new URL(req.url).searchParams.has("key")) return json(await webpush.exportApplicationServerKey(keys));

    const now = Date.now();
    const { data: due, error } = await sb.from("push_queue").select("*").is("sent_at", null)
      .lte("send_at", new Date(now).toISOString()).order("send_at").limit(200);
    if (error) throw error;
    if (!due?.length) return json({ sent: 0 });

    const app = await webpush.ApplicationServer.new({ contactInformation: "mailto:climb-app@users.noreply.github.com", vapidKeys: keys });
    const users = [...new Set(due.map((d) => d.user_id))];
    const { data: subs } = await sb.from("push_subs").select("*").in("user_id", users);
    let sent = 0;
    for (const d of due) {
      if (now - Date.parse(d.send_at) < STALE_MS) {
        for (const s of (subs ?? []).filter((x) => x.user_id === d.user_id)) {
          try {
            await app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
              .pushTextMessage(JSON.stringify({ title: d.title, body: d.body, tag: d.kind }), {});
            sent++;
          } catch (e) {
            if (e instanceof webpush.PushMessageError && e.isGone()) await sb.from("push_subs").delete().eq("id", s.id);
            else console.error(e);
          }
        }
      }
      await sb.from("push_queue").update({ sent_at: new Date().toISOString() }).eq("id", d.id);
    }
    return json({ sent });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
