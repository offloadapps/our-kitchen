import { accountAddress, usernamePattern } from "./kitchen-account.mjs";

const allowedOrigins = new Set(["https://offloadapps.github.io"]);
const project = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const invitePattern = /^[a-f0-9]{64}$/;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "",
    "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
  };
  const reply = (status: number, message: string) =>
    new Response(JSON.stringify({ message }), { status, headers });

  if (!allowedOrigins.has(origin)) return reply(403, "Signup is only available from Our Kitchen.");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, "Use POST.");
  if (!project || !serviceKey) return reply(503, "Signup is currently unavailable.");

  let body;
  try {
    const reader = req.body?.getReader();
    if (!reader) return reply(400, "Enter a username and password.");
    const decoder = new TextDecoder();
    let size = 0;
    let content = "";
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) {
        await reader.cancel();
        return reply(413, "Signup details were too large.");
      }
      content += decoder.decode(value, {stream:true});
    }
    body = JSON.parse(content + decoder.decode());
  } catch {
    return reply(400, "Enter a username and password.");
  }
  if (!body || typeof body !== "object") return reply(400, "Enter a username and password.");
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = body.password;
  const token = body.invite_token ?? null;
  if (!usernamePattern.test(username)) return reply(400, "Use 3 to 24 letters, numbers or underscores, starting with a letter.");
  if (typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72)
    return reply(400, "Use a password of at least 8 characters and at most 72 bytes.");
  if (token !== null && (typeof token !== "string" || !invitePattern.test(token)))
    return reply(400, "This invite is invalid or expired.");

  const apiHeaders = {
    "Authorization": "Bearer " + serviceKey,
    "apikey": serviceKey,
    "Content-Type": "application/json",
  };
  try {
    const gate = await fetch(project + "/rest/v1/rpc/authorize_kitchen_registration", {
      method: "POST", headers: apiHeaders, body: JSON.stringify({invite_token: token}),
    });
    if (!gate.ok) return reply(503, "Signup is currently unavailable.");
    const outcome = await gate.json();
    if (outcome === "limited") return reply(429, "Too many signups. Try again later.");
    if (outcome !== "allowed") return reply(403, token ? "This invite is invalid or expired." : "New kitchens are paused.");

    const created = await fetch(project + "/auth/v1/admin/users", {
      method: "POST", headers: apiHeaders,
      body: JSON.stringify({email: accountAddress(username), password, email_confirm: true}),
    });
    if (created.ok) return reply(201, "Account created.");
    const failure = await created.json().catch(() => ({}));
    if (["email_exists", "user_already_exists"].includes(failure.error_code ?? failure.code))
      return reply(409, "That username is taken. Choose another or sign in.");
    if ((failure.error_code ?? failure.code) === "weak_password")
      return reply(400, "Choose a stronger password.");
    return reply(503, "Signup is currently unavailable.");
  } catch {
    return reply(503, "Signup is currently unavailable.");
  }
});
