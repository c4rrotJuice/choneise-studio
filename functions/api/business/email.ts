import { createAdminClient } from "../../_lib/admin"
import { createFunctionsClient, type FunctionsEnv } from "../../_lib/supabase"

interface EmailEnv extends FunctionsEnv {
  SUPABASE_SERVICE_ROLE_KEY: string
  RESEND_API_KEY: string
  EMAIL_FROM_ADDRESS: string
  APP_URL: string
}

type EmailRequest = {
  kind: "proposal" | "contract" | "invoice" | "project" | "invitation"
  resourceId: string
  token?: string
}

type Context = { request: Request; env: EmailEnv }

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const { supabase, responseCookies } = createFunctionsClient(request, env)
  const { data: auth, error: authError } = await supabase.auth.getUser()
  if (authError || !auth.user) return json({ error: "Sign in before sending workspace email." }, 401)

  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.RESEND_API_KEY || !env.EMAIL_FROM_ADDRESS || !env.APP_URL) {
    return json({ error: "Email delivery is not configured. Set SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_FROM_ADDRESS and APP_URL in Cloudflare Pages secrets." }, 503)
  }

  let body: EmailRequest
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object") return json({ error: "Invalid email request." }, 400)
    const candidate = parsed as Record<string, unknown>
    if (!(["proposal", "contract", "invoice", "project", "invitation"] as const).includes(candidate.kind as EmailRequest["kind"])
      || typeof candidate.resourceId !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate.resourceId)) {
      return json({ error: "Invalid email request." }, 400)
    }
    if (candidate.kind !== "invitation" && (typeof candidate.token !== "string" || !/^[0-9a-f]{64}$/i.test(candidate.token))) {
      return json({ error: "A valid portal token is required." }, 400)
    }
    body = candidate as unknown as EmailRequest
  } catch {
    return json({ error: "Invalid JSON request." }, 400)
  }

  let recipient: string | null = null
  let subject: string
  let intro: string
  let actionUrl: string
  let workspaceId: string | null = null
  const admin = createAdminClient(env)

  try {
    const appUrl = new URL(env.APP_URL)
    if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") throw new Error("APP_URL must use HTTPS.")
    appUrl.pathname = "/"
    appUrl.search = ""
    appUrl.hash = ""

    if (body.kind === "invitation") {
      const { data: invite, error: inviteError } = await supabase.from("business_workspace_members")
        .select("id, workspace_id, invited_email, status")
        .eq("id", body.resourceId).maybeSingle()
      if (inviteError) throw inviteError
      if (!invite || invite.status !== "pending" || !invite.invited_email) {
        return withCookies(json({ error: "This invitation is not available to send." }, 404), responseCookies)
      }
      const { data: canManage, error: permissionError } = await supabase.rpc("business_can_manage_team", { _workspace_id: invite.workspace_id })
      if (permissionError) throw permissionError
      if (!canManage) return withCookies(json({ error: "You cannot manage this workspace invitation." }, 403), responseCookies)

      const { data: authLink, error: linkError } = await admin.auth.admin.generateLink({
        type: "invite",
        email: invite.invited_email,
        options: { redirectTo: appUrl.toString() },
      })
      if (linkError || !authLink.properties.action_link) throw linkError ?? new Error("Could not create the invitation link.")
      recipient = invite.invited_email
      workspaceId = invite.workspace_id
      subject = "Your Choneise Studio workspace invitation"
      intro = "You have been invited to join a Choneise Studio workspace. Accept the invitation to confirm your email and activate your access."
      actionUrl = authLink.properties.action_link
    } else {
      const tokenHash = await hashToken(body.token!)
      let permissionModule: "proposals" | "contracts" | "invoices" | "projects"
      let record: { id: string; workspace_id: string; client_id: string; status: string; title: string }
      if (body.kind === "proposal") {
        permissionModule = "proposals"
        const { data, error } = await supabase.from("business_proposals")
          .select("id, workspace_id, client_id, title, status").eq("id", body.resourceId).maybeSingle()
        if (error) throw error
        if (!data) return withCookies(json({ error: "This client document is not available to send." }, 404), responseCookies)
        record = data
      } else if (body.kind === "contract") {
        permissionModule = "contracts"
        const { data, error } = await supabase.from("business_contracts")
          .select("id, workspace_id, client_id, title, status").eq("id", body.resourceId).maybeSingle()
        if (error) throw error
        if (!data) return withCookies(json({ error: "This client document is not available to send." }, 404), responseCookies)
        record = data
      } else if (body.kind === "invoice") {
        permissionModule = "invoices"
        const { data, error } = await supabase.from("business_invoices")
          .select("id, workspace_id, client_id, invoice_number, status").eq("id", body.resourceId).maybeSingle()
        if (error) throw error
        if (!data) return withCookies(json({ error: "This client document is not available to send." }, 404), responseCookies)
        record = { ...data, title: `Invoice ${data.invoice_number}` }
      } else {
        permissionModule = "projects"
        const { data, error } = await supabase.from("business_projects")
          .select("id, workspace_id, client_id, name, status").eq("id", body.resourceId).maybeSingle()
        if (error) throw error
        if (!data) return withCookies(json({ error: "This client document is not available to send." }, 404), responseCookies)
        record = { ...data, title: data.name }
      }
      if (["draft", "archived", "cancelled", "void"].includes(record.status)) {
        return withCookies(json({ error: "This client document is not available to send." }, 404), responseCookies)
      }

      const { data: canUpdate, error: permissionError } = await supabase.rpc("business_has_permission", {
        _workspace_id: record.workspace_id,
        _module: permissionModule,
        _action: "update",
      })
      if (permissionError) throw permissionError
      if (!canUpdate) return withCookies(json({ error: "You cannot share this client document." }, 403), responseCookies)
      if (body.kind !== "project") {
        const { data: canViewFinancials, error: financialError } = await supabase.rpc("business_can_view_financials", { _workspace_id: record.workspace_id })
        if (financialError) throw financialError
        if (!canViewFinancials) return withCookies(json({ error: "Financial visibility is required to share this document." }, 403), responseCookies)
      }

      // Portal token tables intentionally deny authenticated SELECT. Validate only on the
      // server after the caller's workspace permissions have been checked; never return the hash.
      const portalTokenValid = await hasValidPortalToken(admin, body.kind, record.workspace_id, record.id, tokenHash)
      if (!portalTokenValid) return withCookies(json({ error: "This client link has expired or been revoked." }, 409), responseCookies)

      const { data: client, error: clientError } = await supabase.from("business_clients")
        .select("email")
        .eq("workspace_id", record.workspace_id)
        .eq("id", record.client_id)
        .maybeSingle()
      if (clientError) throw clientError
      if (!client?.email) return withCookies(json({ error: "Add an email address to this client record before sending the link." }, 422), responseCookies)

      recipient = client.email
      workspaceId = record.workspace_id
      const resourceTitle = record.title
      subject = body.kind === "proposal"
        ? `Proposal for your review: ${resourceTitle}`
        : body.kind === "contract"
          ? `Contract for your signature: ${resourceTitle}`
          : body.kind === "invoice" ? `Invoice from Choneise Studio: ${resourceTitle}` : `Project update: ${resourceTitle}`
      intro = body.kind === "proposal"
        ? "A proposal is ready for your review. You can approve it, request changes or leave a comment from the secure link below."
        : body.kind === "contract"
          ? "A contract is ready for your review and electronic signature."
          : body.kind === "invoice" ? "An invoice is ready to view. The secure link includes payment details and instructions." : "A secure project update is ready. You can review milestones and send comments or change requests."
      const portalUrl = new URL("/portal", appUrl)
      portalUrl.searchParams.set(body.kind, body.token!)
      actionUrl = portalUrl.toString()
    }

    if (!recipient || !workspaceId) throw new Error("Email recipient could not be resolved.")
    const escapedUrl = escapeHtml(actionUrl)
    const escapedIntro = escapeHtml(intro)
    const escapedSubject = escapeHtml(subject)
    const text = `${intro}\n\nOpen the secure link: ${actionUrl}`
    const html = `<main style="font-family:Arial,sans-serif;line-height:1.5"><h1>${escapedSubject}</h1><p>${escapedIntro}</p><p><a href="${escapedUrl}">Open secure link</a></p><p>If you were not expecting this message, you can ignore it.</p></main>`
    const providerResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM_ADDRESS, to: [recipient], subject, text, html }),
    })
    if (!providerResponse.ok) return withCookies(json({ error: `Email provider rejected the message (${providerResponse.status}).` }, 502), responseCookies)
    return withCookies(json({ ok: true, recipient }), responseCookies)
  } catch (cause) {
    return withCookies(json({ error: cause instanceof Error ? cause.message : "Could not send the email." }, 500), responseCookies)
  }
}

async function hashToken(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

async function hasValidPortalToken(
  admin: ReturnType<typeof createAdminClient>,
  kind: Exclude<EmailRequest["kind"], "invitation">,
  workspaceId: string,
  resourceId: string,
  tokenHash: string,
): Promise<boolean> {
  const expiresAt = new Date().toISOString()
  const result = kind === "proposal"
    ? await admin.from("business_proposal_portal_tokens").select("id").eq("workspace_id", workspaceId).eq("proposal_id", resourceId).eq("token_hash", tokenHash).is("revoked_at", null).gt("expires_at", expiresAt).maybeSingle()
    : kind === "contract"
      ? await admin.from("business_contract_portal_tokens").select("id").eq("workspace_id", workspaceId).eq("contract_id", resourceId).eq("token_hash", tokenHash).is("revoked_at", null).gt("expires_at", expiresAt).maybeSingle()
      : kind === "invoice"
        ? await admin.from("business_invoice_portal_tokens").select("id").eq("workspace_id", workspaceId).eq("invoice_id", resourceId).eq("token_hash", tokenHash).is("revoked_at", null).gt("expires_at", expiresAt).maybeSingle()
        : await admin.from("business_project_portal_tokens").select("id").eq("workspace_id", workspaceId).eq("project_id", resourceId).eq("token_hash", tokenHash).is("revoked_at", null).gt("expires_at", expiresAt).maybeSingle()
  if (result.error) throw result.error
  return Boolean(result.data)
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  })
}

function withCookies(response: Response, cookies: Array<{ name: string; value: string }>): Response {
  for (const cookie of cookies) {
    response.headers.append("Set-Cookie", `${cookie.name}=${cookie.value}; Path=/; HttpOnly; SameSite=Lax; Secure`)
  }
  return response
}
