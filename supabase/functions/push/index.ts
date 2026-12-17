// Pitlean push: database triggers (pl/supabase-push.sql) call this with {to, k, from, id?}.
// It re-reads everything from the database, skips blocked/muted senders, and sends an Apple push (APNs)
// to every iPhone the rider is signed in on.
// Secrets (Supabase > Edge Functions > Secrets): APNS_KEY_P8 (the .p8 text), APNS_KEY_ID. Team ID defaults to 8T4GD7B3Q6.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TOPIC = "com.pitlean.app";
const TEAM = Deno.env.get("APNS_TEAM_ID") || "8T4GD7B3Q6";

let jwt = { v: "", t: 0 };
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const s = typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b as ArrayBuffer));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function apnsJwt(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (jwt.v && now - jwt.t < 2400) return jwt.v;
  const pem = (Deno.env.get("APNS_KEY_P8") || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") }));
  const body = b64u(JSON.stringify({ iss: TEAM, iat: now }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + body));
  jwt = { v: `${head}.${body}.${b64u(sig)}`, t: now };
  return jwt.v;
}

async function nameOf(id: string): Promise<string> {
  const { data } = await db.from("profiles").select("username,pub").eq("id", id).maybeSingle();
  if (!data) return "A rider";
  const n = (data.pub && typeof data.pub.name === "string" && data.pub.name.trim()) || "";
  return n || "@" + data.username;
}

async function badge(uid: string): Promise<number> {
  const [a, b, c] = await Promise.all([
    db.from("dm_messages").select("id", { count: "exact", head: true }).eq("recipient", uid).is("read_at", null),
    db.from("friend_requests").select("from_id", { count: "exact", head: true }).eq("to_id", uid).eq("status", "pending"),
    db.from("ride_invites").select("from_id", { count: "exact", head: true }).eq("to_id", uid).eq("status", "pending"),
  ]);
  return (a.count || 0) + (b.count || 0) + (c.count || 0);
}

async function send(token: string, payload: unknown, host: string) {
  return await fetch(`https://${host}/3/device/${token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${await apnsJwt()}`, "apns-topic": TOPIC, "apns-push-type": "alert", "apns-priority": "10",
      // phone off, flight mode or no signal: Apple keeps the message and delivers it when the phone is back (up to 2 days), like WhatsApp
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 2 * 86400),
    },
    body: JSON.stringify(payload),
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("no", { status: 405 });
  const sec = req.headers.get("x-push-secret") || "";
  const { data: ok } = await db.rpc("push_secret_ok", { s: sec });
  if (!ok) return new Response("forbidden", { status: 403 });
  if (!Deno.env.get("APNS_KEY_P8") || !Deno.env.get("APNS_KEY_ID")) return Response.json({ skipped: "no APNs key yet" });

  const ev = await req.json();
  const to: string = ev.to, from: string = ev.from, k: string = ev.k;
  if (!to || !k) return Response.json({ skipped: "bad event" });

  // never notify about someone the rider blocked (or who blocked them)
  if (from) {
    const { data: bl } = await db.from("blocks").select("blocker").or(`and(blocker.eq.${to},blocked.eq.${from}),and(blocker.eq.${from},blocked.eq.${to})`).limit(1);
    if (bl && bl.length) return Response.json({ skipped: "blocked" });
  }

  const who = from ? await nameOf(from) : "Pitlean";
  let title = who, body = "", thread = k, sound = "default";
  if (k === "dm") {
    const { data: st } = await db.from("app_state").select("data").eq("user_id", to).maybeSingle();
    const mute = st?.data?.me?.dmMute;
    if (Array.isArray(mute) && mute.includes(from)) return Response.json({ skipped: "muted" });
    const { data: m } = await db.from("dm_messages").select("body,read_at").eq("id", ev.id).maybeSingle();
    if (!m) return Response.json({ skipped: "gone" });
    body = String(m.body || "").slice(0, 180) || "New message";
    thread = "dm-" + from; sound = "pl_msg.caf"; // Ali 18:21Z Dec 17: M1A helmet intercom chime (bundled in the iPhone app; older builds fall back to the default sound)
  } else if (k === "focus") { // a friend focused a message in your chat (press and hold > Focus)
    const { data: st } = await db.from("app_state").select("data").eq("user_id", to).maybeSingle();
    const mute = st?.data?.me?.dmMute;
    if (Array.isArray(mute) && mute.includes(from)) return Response.json({ skipped: "muted" });
    const { data: m } = await db.from("dm_messages").select("body,focus_at").eq("id", ev.id).maybeSingle();
    if (!m || !m.focus_at) return Response.json({ skipped: "gone" });
    title = `${who} focused a message`; body = String(m.body || "").slice(0, 180); thread = "dm-" + from; sound = "pl_msg.caf";
  } else if (k === "fr") { title = "Friend request"; body = `${who} wants to be friends`; sound = "pl_inv.caf"; } // Ali 18:41Z Dec 17: I4A horn double beep
  else if (k === "fra") { title = "Friend request accepted"; body = `${who} accepted your friend request`; sound = "pl_inv.caf"; }
  else if (k === "inv") { title = "Ride invite"; body = `${who} invited you to ride`; sound = "pl_inv.caf"; }
  else if (k === "inva") { title = "Ride invite accepted"; body = `${who} is joining your ride`; sound = "pl_inv.caf"; }
  else if (k === "cam" && ev.what === "red") { title = "Red light cam report to review"; body = `${who} reported a red light camera`; sound = "default"; }
  else if (k === "cam") { title = "Speed-cam report to review"; body = `${who} reported a speed camera`; sound = "default"; }
  else return Response.json({ skipped: "unknown kind" });

  const payload = {
    aps: { alert: { title, body }, sound, badge: await badge(to), "thread-id": thread, "mutable-content": 0, "content-available": 1 }, // content-available: wakes the app briefly so it fetches the message in the background (Ali 18:24Z Dec 17)
    pl: { k, from },
  };
  const { data: toks } = await db.from("push_tokens").select("token").eq("user_id", to);
  const out: unknown[] = [];
  for (const { token } of toks || []) {
    let host = "prod";
    let r = await send(token, payload, "api.push.apple.com");
    let why = r.ok ? "" : ((await r.json().catch(() => ({}))).reason || String(r.status));
    if (why === "BadDeviceToken") { // a build installed straight from Xcode uses Apple's test server
      host = "sandbox"; r = await send(token, payload, "api.sandbox.push.apple.com");
      why = r.ok ? "" : ((await r.json().catch(() => ({}))).reason || String(r.status));
    }
    if (why === "BadDeviceToken" || why === "Unregistered" || r.status === 410) await db.from("push_tokens").delete().eq("token", token);
    out.push({ ok: r.ok, why, host, tok: token.slice(0, 6), id: r.headers.get("apns-id") });
  }
  return Response.json({ sent: out });
});
