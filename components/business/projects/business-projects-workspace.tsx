"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { createPortalToken } from "@/lib/business/portal-token"
import { sendBusinessEmail } from "@/lib/business/email"
import { isBusinessCurrency, moneyFromDecimal, moneyToDecimal, type BusinessCurrency } from "@/lib/finance/currency"
import type { Database } from "@/supabase/types/database"
import styles from "./business-projects-workspace.module.css"

type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Milestone = Database["public"]["Tables"]["business_milestones"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Task = Database["public"]["Tables"]["business_tasks"]["Row"]
type PortalToken = Database["public"]["Tables"]["business_project_portal_tokens"]["Row"]
type ProjectComment = Database["public"]["Tables"]["business_project_comments"]["Row"]

type ProjectForm = {
  name: string
  client_id: string
  description: string
  status: Project["status"]
  billing_type: Project["billing_type"]
  budget_amount: string
  currency: BusinessCurrency
  start_date: string
  due_date: string
}

type MilestoneForm = { title: string; description: string; due_date: string }

const blankProject: ProjectForm = {
  name: "",
  client_id: "",
  description: "",
  status: "planning",
  billing_type: "fixed",
  budget_amount: "",
  currency: "UGX",
  start_date: "",
  due_date: "",
}

const blankMilestone: MilestoneForm = { title: "", description: "", due_date: "" }
const projectStatuses: Project["status"][] = ["planning", "active", "on_hold", "completed", "cancelled"]
const milestoneStatuses: Milestone["status"][] = ["pending", "in_progress", "completed", "cancelled"]

export function BusinessProjectsWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error: workspaceError, setError } = useBusinessWorkspace()
  const [projects, setProjects] = useState<Project[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [portalTokens, setPortalTokens] = useState<PortalToken[]>([])
  const [projectComments, setProjectComments] = useState<ProjectComment[]>([])
  const [shareUrl, setShareUrl] = useState<{ projectId: string; url: string } | null>(null)
  const [shareToken, setShareToken] = useState<{ projectId: string; token: string } | null>(null)
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [form, setForm] = useState<ProjectForm>(blankProject)
  const [milestoneForm, setMilestoneForm] = useState<MilestoneForm>(blankMilestone)
  const [showProjectForm, setShowProjectForm] = useState(false)
  const [milestoneProjectId, setMilestoneProjectId] = useState<string | null>(null)
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [projectResult, clientResult, taskResult, tokenResult, commentResult] = await Promise.all([
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("updated_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).eq("status", "active").order("client_name"),
      supabase.from("business_tasks").select("*").eq("workspace_id", id),
      supabase.from("business_project_portal_tokens").select("*").eq("workspace_id", id).order("created_at", { ascending: false }),
      supabase.from("business_project_comments").select("*").eq("workspace_id", id).order("created_at", { ascending: false }).limit(500),
    ])
    if (projectResult.error) throw projectResult.error
    if (clientResult.error) throw clientResult.error
    if (taskResult.error) throw taskResult.error
    if (tokenResult.error) throw tokenResult.error
    if (commentResult.error) throw commentResult.error
    const nextProjects = projectResult.data ?? []
    setProjects(nextProjects)
    setClients(clientResult.data ?? [])
    setTasks(taskResult.data ?? [])
    setPortalTokens(tokenResult.data ?? [])
    setProjectComments(commentResult.data ?? [])
    if (nextProjects.length) {
      const milestoneResult = await supabase.from("business_milestones")
        .select("*").eq("workspace_id", id).in("project_id", nextProjects.map((project) => project.id))
        .order("sort_order").order("due_date", { nullsFirst: false })
      if (milestoneResult.error) throw milestoneResult.error
      setMilestones(milestoneResult.data ?? [])
    } else {
      setMilestones([])
    }
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Could not load business projects.")
    }).finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      let budget: string | null = null
      if (form.budget_amount.trim()) {
        const money = moneyFromDecimal(form.budget_amount, form.currency)
        if (money.minorUnits < BigInt(0)) throw new RangeError("Budget cannot be negative.")
        budget = moneyToDecimal(money)
      }
      const payload = {
        workspace_id: workspaceId,
        name: form.name.trim(),
        client_id: form.client_id || null,
        description: form.description.trim(),
        status: form.status,
        billing_type: form.billing_type,
        budget_amount: budget as unknown as number | null,
        currency: form.currency,
        start_date: form.start_date || null,
        due_date: form.due_date || null,
      }
      const { error: insertError } = await supabase.from("business_projects").insert(payload)
      if (insertError) throw insertError
      await load(workspaceId)
      setForm({ ...blankProject, currency: workspaces.find((workspace) => workspace.id === workspaceId)?.default_currency as BusinessCurrency ?? "UGX" })
      setShowProjectForm(false)
      setNotice("Business project created.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this project.")
    } finally {
      setSaving(false)
    }
  }

  async function updateProject(project: Project, patch: Partial<Project>) {
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_projects")
        .update(patch).eq("workspace_id", project.workspace_id).eq("id", project.id)
      if (updateError) throw updateError
      if (workspaceId) await load(workspaceId)
      setNotice("Project updated.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this project.")
    } finally {
      setSaving(false)
    }
  }

  async function saveMilestone(event: FormEvent<HTMLFormElement>, project: Project) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { error: insertError } = await supabase.from("business_milestones").insert({
        workspace_id: project.workspace_id,
        project_id: project.id,
        title: milestoneForm.title.trim(),
        description: milestoneForm.description.trim(),
        due_date: milestoneForm.due_date || null,
        sort_order: milestones.filter((item) => item.project_id === project.id).length,
      })
      if (insertError) throw insertError
      if (workspaceId) await load(workspaceId)
      setMilestoneForm(blankMilestone)
      setMilestoneProjectId(null)
      setNotice("Milestone added.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this milestone.")
    } finally {
      setSaving(false)
    }
  }

  async function updateMilestone(milestone: Milestone, status: Milestone["status"]) {
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_milestones")
        .update({ status }).eq("workspace_id", milestone.workspace_id).eq("id", milestone.id)
      if (updateError) throw updateError
      if (workspaceId) await load(workspaceId)
      setNotice("Milestone status updated.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this milestone.")
    } finally {
      setSaving(false)
    }
  }

  async function createProjectPortalLink(project: Project) {
    if (!project.client_id) {
      setError("Link a client to this project before creating a client portal link.")
      return
    }
    setSaving(true)
    setError(null)
    setShareUrl(null)
    setShareToken(null)
    try {
      const { raw, hash } = await createPortalToken()
      const { error: tokenError } = await supabase.from("business_project_portal_tokens").insert({
        workspace_id: project.workspace_id,
        project_id: project.id,
        token_hash: hash,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      })
      if (tokenError) throw tokenError
      const url = `${window.location.origin}/portal?project=${encodeURIComponent(raw)}`
      setShareUrl({ projectId: project.id, url })
      setShareToken({ projectId: project.id, token: raw })
      try { await navigator.clipboard.writeText(url) } catch { /* The URL remains available for manual copying. */ }
      if (workspaceId) await load(workspaceId)
      setNotice("Secure project link created and copied. It expires in 90 days.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the client project link.")
    } finally {
      setSaving(false)
    }
  }

  async function revokeProjectPortalLink(token: PortalToken) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: revokeError } = await supabase.from("business_project_portal_tokens")
        .update({ revoked_at: new Date().toISOString() })
        .eq("workspace_id", token.workspace_id).eq("id", token.id)
      if (revokeError) throw revokeError
      await load(workspaceId)
      setNotice("Project link revoked.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke this project link.")
    } finally {
      setSaving(false)
    }
  }

  async function replyToProjectComment(comment: ProjectComment) {
    if (!workspaceId) return
    const response = replyDrafts[comment.id]?.trim()
    if (!response) return
    setSaving(true)
    setError(null)
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!auth.user) throw new Error("Sign in before replying to client feedback.")
      const { error: replyError } = await supabase.from("business_project_comments")
        .update({ studio_response: response, responded_at: new Date().toISOString(), responded_by: auth.user.id })
        .eq("workspace_id", comment.workspace_id).eq("id", comment.id)
      if (replyError) throw replyError
      setReplyDrafts((current) => ({ ...current, [comment.id]: "" }))
      await load(workspaceId)
      setNotice("Reply saved to the client portal thread.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reply to this client comment.")
    } finally {
      setSaving(false)
    }
  }

  async function setProjectCommentStatus(comment: ProjectComment, status: ProjectComment["status"]) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_project_comments")
        .update({ status }).eq("workspace_id", comment.workspace_id).eq("id", comment.id)
      if (updateError) throw updateError
      await load(workspaceId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the feedback status.")
    } finally {
      setSaving(false)
    }
  }

  const hasError = workspaceError
  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return (
    <section className={styles.page} aria-label="Client projects workspace">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Client delivery</p>
          <h2>Client projects</h2>
          <p>Track client engagements, delivery milestones, task progress and client portal feedback.</p>
        </div>
        <div className={styles.headerActions}>
          {workspaces.length > 1 && (
            <label className={styles.workspaceSelect}>Workspace
              <select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            </label>
          )}
          <Button variant="primary" onClick={() => { setForm({ ...blankProject, currency: isBusinessCurrency(workspaces.find((workspace) => workspace.id === workspaceId)?.default_currency ?? "UGX") ? workspaces.find((workspace) => workspace.id === workspaceId)!.default_currency as BusinessCurrency : "UGX" }); setShowProjectForm((value) => !value) }}>
            {showProjectForm ? "Close form" : "New project"}
          </Button>
        </div>
      </header>

      {hasError && <p role="alert" className={styles.error}>{hasError}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}

      {showProjectForm && (
        <Card padding="standard" className={styles.formCard}>
          <form className={styles.form} onSubmit={saveProject}>
            <div className={styles.sectionTitle}><h2>Create a client project</h2><p>Client delivery records stay separate from public portfolio entries.</p></div>
            <div className={styles.formGrid}>
              <label className={styles.field}>Project name<input required maxLength={200} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label className={styles.field}>Client<select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value })}><option value="">No client linked</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label>
              <label className={styles.field}>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Project["status"] })}>{projectStatuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
              <label className={styles.field}>Billing type<select value={form.billing_type} onChange={(event) => setForm({ ...form, billing_type: event.target.value as Project["billing_type"] })}><option value="fixed">Fixed fee</option><option value="hourly">Hourly</option><option value="retainer">Retainer</option><option value="non_billable">Non-billable</option></select></label>
              <label className={styles.field}>Budget<input inputMode="decimal" type="text" value={form.budget_amount} onChange={(event) => setForm({ ...form, budget_amount: event.target.value })} placeholder={form.currency === "UGX" ? "Whole shillings" : "0.00"} /></label>
              <label className={styles.field}>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX — Ugandan Shilling</option><option value="USD">USD — US Dollar</option></select></label>
              <label className={styles.field}>Start date<input type="date" value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} /></label>
              <label className={styles.field}>Due date<input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} /></label>
              <label className={`${styles.field} ${styles.fullWidth}`}>Description<textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            </div>
            <div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Create project"}</Button><Button onClick={() => setShowProjectForm(false)}>Cancel</Button></div>
          </form>
        </Card>
      )}

      {loading ? <p className={styles.empty}>Loading projects…</p> : projects.length === 0 ? (
        <Card padding="editorial" className={styles.emptyState}><h2>No client projects yet</h2><p>Create a delivery project and organize it with milestones and tasks.</p><Button variant="primary" onClick={() => setShowProjectForm(true)}>Create a project</Button></Card>
      ) : (
        <section className={styles.projectGrid} aria-label="Business projects">
          {projects.map((project) => {
            const projectMilestones = milestones.filter((milestone) => milestone.project_id === project.id)
            const projectTasks = tasks.filter((task) => task.project_id === project.id)
            const finished = projectTasks.filter((task) => task.status === "done").length
            const progress = projectTasks.length ? Math.round(finished * 100 / projectTasks.length) : projectMilestones.length ? Math.round(projectMilestones.filter((milestone) => milestone.status === "completed").length * 100 / projectMilestones.length) : 0
            const expanded = expandedProjectId === project.id
            return (
              <Card as="article" padding="standard" className={styles.projectCard} key={project.id}>
                <div className={styles.projectTopline}><span className={styles.eyebrow}>{clientNames.get(project.client_id ?? "") ?? "Unlinked client"}</span><select aria-label={`Status for ${project.name}`} value={project.status} disabled={saving} onChange={(event) => void updateProject(project, { status: event.target.value as Project["status"] })}>{projectStatuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></div>
                <h2>{project.name}</h2>
                <p className={styles.description}>{project.description || "No project description."}</p>
                <div className={styles.projectMeta}><span>{label(project.billing_type)}</span><span>{project.currency}</span><span>{project.due_date ? `Due ${project.due_date}` : "No due date"}</span></div>
                <div className={styles.progressLabel}><span>Delivery progress</span><strong>{progress}%</strong></div><div className={styles.progressTrack} role="progressbar" aria-label={`${project.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
                <div className={styles.projectFooter}><span>{projectTasks.length} task{projectTasks.length === 1 ? "" : "s"} · {projectMilestones.length} milestone{projectMilestones.length === 1 ? "" : "s"}</span><Button size="compact" onClick={() => setExpandedProjectId(expanded ? null : project.id)}>{expanded ? "Hide details" : "Milestones"}</Button></div>
                {expanded && (
                  <div className={styles.milestoneArea}>
                    <section className={styles.portalPanel} aria-label={`Client portal for ${project.name}`}>
                      <div className={styles.sectionTitle}><h3>Client portal</h3><Button size="compact" disabled={saving || !project.client_id} onClick={() => void createProjectPortalLink(project)}>Create client link</Button></div>
                      {!project.client_id && <p className={styles.subtle}>Link a client to enable a client portal.</p>}
                      {shareUrl?.projectId === project.id && <><label className={styles.field}>Project portal link<input readOnly value={shareUrl.url} onFocus={(event) => event.currentTarget.select()} /></label><Button size="compact" disabled={saving || shareToken?.projectId !== project.id} onClick={() => void sendBusinessEmail("project", project.id, shareToken?.token).then((recipient) => setNotice(`Project link emailed to ${recipient}.`)).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not email the project link."))}>Email client</Button></>}
                      {portalTokens.filter((token) => token.project_id === project.id).map((token) => {
                        const expired = new Date(token.expires_at).getTime() <= Date.now()
                        return <div className={styles.portalToken} key={token.id}><span>Created {new Date(token.created_at).toLocaleDateString()} · expires {new Date(token.expires_at).toLocaleDateString()}{token.revoked_at ? " · revoked" : expired ? " · expired" : " · active"}</span>{!token.revoked_at && !expired && <Button size="compact" disabled={saving} onClick={() => void revokeProjectPortalLink(token)}>Revoke</Button>}</div>
                      })}
                    </section>
                    <section className={styles.portalPanel} aria-label={`Client feedback for ${project.name}`}>
                      <div className={styles.sectionTitle}><h3>Client feedback</h3><span className={styles.subtle}>{projectComments.filter((comment) => comment.project_id === project.id).length} messages</span></div>
                      {projectComments.filter((comment) => comment.project_id === project.id).length === 0 ? <p className={styles.subtle}>Client comments and change requests submitted through this project link appear here.</p> : <ul className={styles.commentList}>{projectComments.filter((comment) => comment.project_id === project.id).map((comment) => <li key={comment.id}>
                        <div className={styles.commentHeading}><strong>{comment.author_name} · {label(comment.comment_type)}</strong><time>{new Date(comment.created_at).toLocaleString()}</time><span>{comment.status}</span></div>
                        <p>{comment.message}</p>
                        {comment.studio_response && <p className={styles.studioResponse}><strong>Studio reply</strong>{comment.studio_response}</p>}
                        <label className={styles.field}>Reply in the client portal<textarea rows={2} value={replyDrafts[comment.id] ?? ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [comment.id]: event.target.value }))} /></label>
                        <div className={styles.formActions}><Button size="compact" variant="primary" disabled={saving || !replyDrafts[comment.id]?.trim()} onClick={() => void replyToProjectComment(comment)}>Send reply</Button>{comment.status === "open" && <Button size="compact" disabled={saving} onClick={() => void setProjectCommentStatus(comment, "resolved")}>Resolve</Button>}{comment.status === "resolved" && <Button size="compact" disabled={saving} onClick={() => void setProjectCommentStatus(comment, "open")}>Reopen</Button>}</div>
                      </li>)}</ul>}
                    </section>
                    <div className={styles.sectionTitle}><h3>Milestones</h3><Button size="compact" onClick={() => { setMilestoneProjectId(milestoneProjectId === project.id ? null : project.id); setMilestoneForm(blankMilestone) }}>{milestoneProjectId === project.id ? "Close" : "Add milestone"}</Button></div>
                    {milestoneProjectId === project.id && <form className={styles.milestoneForm} onSubmit={(event) => void saveMilestone(event, project)}><label className={styles.field}>Milestone<input required maxLength={200} value={milestoneForm.title} onChange={(event) => setMilestoneForm({ ...milestoneForm, title: event.target.value })} /></label><label className={styles.field}>Due date<input type="date" value={milestoneForm.due_date} onChange={(event) => setMilestoneForm({ ...milestoneForm, due_date: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Details<textarea rows={2} value={milestoneForm.description} onChange={(event) => setMilestoneForm({ ...milestoneForm, description: event.target.value })} /></label><Button size="compact" variant="primary" disabled={saving} type="submit">Add milestone</Button></form>}
                    {projectMilestones.length === 0 ? <p className={styles.subtle}>No milestones have been added.</p> : <ul className={styles.milestoneList}>{projectMilestones.map((milestone) => <li key={milestone.id}><div><strong>{milestone.title}</strong><span>{milestone.due_date ? `Due ${milestone.due_date}` : milestone.description || "No due date"}</span></div><select aria-label={`Status for milestone ${milestone.title}`} value={milestone.status} disabled={saving} onChange={(event) => void updateMilestone(milestone, event.target.value as Milestone["status"])}>{milestoneStatuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></li>)}</ul>}
                  </div>
                )}
              </Card>
            )
          })}
        </section>
      )}
    </section>
  )
}

function label(value: string) {
  return value.replaceAll("_", " ")
}
