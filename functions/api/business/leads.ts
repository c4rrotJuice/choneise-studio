import { createAdminClient } from "../../_lib/admin"
import type { FunctionsEnv } from "../../_lib/supabase"

type Context = { request: Request; env: FunctionsEnv & { SUPABASE_SERVICE_ROLE_KEY: string; APP_URL?: string } }

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "Send the enquiry as JSON." }, 415)
  }
  const origin = request.headers.get("origin")
  if (origin && env.APP_URL) {
    try {
      if (new URL(origin).origin !== new URL(env.APP_URL).origin) return json({ error: "This enquiry form is unavailable from this site." }, 403)
    } catch {
      return json({ error: "Enquiry form configuration is invalid." }, 503)
    }
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: "Enter your details and try again." }, 400)
  }
  if (!body || typeof body !== "object") return json({ error: "Enter your details and try again." }, 400)
  const values = body as Record<string, unknown>
  const fullName = boundedString(values.fullName, 160)
  const email = boundedString(values.email, 320)
  const company = boundedString(values.company, 160, true)
  const message = boundedString(values.message, 5000)
  const website = boundedString(values.website, 200, true)
  const ipAddress = request.headers.get("cf-connecting-ip")
  if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message || message.trim().length < 10 || !company || !website || !ipAddress) {
    return json({ error: "Please check your name, email and message." }, 400)
  }

  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${env.SUPABASE_SERVICE_ROLE_KEY}:${ipAddress}`))
    const ipDigest = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
    const admin = createAdminClient(env)
    const rpc = admin.rpc as unknown as (name: string, args: Record<string, string>) => Promise<{ data: boolean | null; error: { message: string } | null }>
    const { data, error } = await rpc.call(admin, "business_submit_public_lead", {
      _full_name: fullName,
      _email: email,
      _company: company,
      _message: message,
      _website: website,
      _ip_digest: ipDigest,
    })
    if (error) {
      const limited = error.message.toLowerCase().includes("too many enquiries")
      return json({ error: limited ? "Too many enquiries. Please try again tomorrow." : "Your enquiry could not be saved. Please try again shortly." }, limited ? 429 : 503)
    }
    if (!data) return json({ error: "Your enquiry could not be saved. Please try again shortly." }, 503)
    return json({ ok: true })
  } catch {
    return json({ error: "Your enquiry could not be saved. Please try again shortly." }, 503)
  }
}

function boundedString(value: unknown, max: number, optional = false): string | null {
  if (value === undefined && optional) return ""
  if (typeof value !== "string" || value.length > max) return null
  return value.trim()
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  })
}
