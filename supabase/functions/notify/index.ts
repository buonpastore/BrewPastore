// Supabase Edge Function «notify»: notifiche sul telefono (Web Push) per Pastorizia.
// Azioni (POST, utente loggato):
//   { action: "key" }                                  → chiave pubblica per attivare le notifiche
//   { action: "subscribe", subscription }              → salva il telefono di chi chiama
//   { action: "unsubscribe", endpoint }                → toglie il telefono
//   { action: "send", title, body, url?, to?, dedupe? } → manda a tutti (o solo a «to»), tranne a chi chiama
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via editor → nome «notify» → incolla questo file.
// Non servono chiavi da inserire: la prima volta la funzione crea da sola le chiavi del mittente (tabella push_config, 0033).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: me } = await caller.auth.getUser();
    if (!me?.user) return json({ error: "Non autenticato" }, 401);
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const p = await req.json();

    // chiavi del mittente: create la prima volta e poi sempre le stesse
    let { data: cfg } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
    if (!cfg) {
      const k = webpush.generateVAPIDKeys();
      await db.from("push_config").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
      ({ data: cfg } = await db.from("push_config").select("public_key, private_key").eq("id", 1).single());
    }
    if (!cfg) return json({ error: "Manca la tabella push_config: esegui 0033_notifiche.sql" }, 500);

    if (p.action === "key") return json({ publicKey: cfg.public_key });

    if (p.action === "subscribe") {
      const s = p.subscription;
      if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth) return json({ error: "Iscrizione non valida" }, 400);
      const { error } = await db.from("push_subscriptions").upsert({ endpoint: s.endpoint, user_id: me.user.id, p256dh: s.keys.p256dh, auth: s.keys.auth });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (p.action === "unsubscribe") {
      await db.from("push_subscriptions").delete().eq("endpoint", String(p.endpoint ?? "")).eq("user_id", me.user.id);
      return json({ ok: true });
    }

    if (p.action === "send") {
      const title = String(p.title ?? "").slice(0, 120);
      if (!title) return json({ error: "Manca il titolo" }, 400);
      // una notifica con «dedupe» parte una volta sola (es. i nuovi eventi del giorno)
      if (p.dedupe) {
        const { error } = await db.from("push_sent").insert({ key: String(p.dedupe).slice(0, 200) });
        if (error) return json({ ok: true, skipped: true });
      }
      let q = db.from("push_subscriptions").select("endpoint, p256dh, auth, user_id").neq("user_id", me.user.id);
      if (Array.isArray(p.to)) {
        const to = p.to.filter((x: unknown) => typeof x === "string" && x !== me.user.id);
        if (!to.length) return json({ ok: true, sent: 0 });
        q = q.in("user_id", to);
      }
      const { data: subs } = await q;
      webpush.setVapidDetails("https://github.com/buonpastore/brewpastore", cfg.public_key, cfg.private_key);
      // «{chi}» nel testo diventa il nome di chi manda la notifica
      const { data: prof } = await db.from("profiles").select("display_name").eq("id", me.user.id).maybeSingle();
      const chi = prof?.display_name ?? "Qualcuno";
      const fill = (s: unknown, n: number) => String(s ?? "").replaceAll("{chi}", chi).slice(0, n);
      const payload = JSON.stringify({ title: fill(title, 120), body: fill(p.body, 300), url: String(p.url ?? "") });
      let sent = 0;
      await Promise.all((subs ?? []).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);   // telefono non più valido
        }
      }));
      return json({ ok: true, sent });
    }
    return json({ error: "Azione sconosciuta" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
