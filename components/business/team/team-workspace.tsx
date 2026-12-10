"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { sendBusinessEmail } from "@/lib/business/email"
import type { Database } from "@/supabase/types/database"
import styles from "./team-workspace.module.css"

type Member = Database["public"]["Tables"]["business_workspace_members"]["Row"]
type Permission = Database["public"]["Tables"]["business_member_permissions"]["Row"]
type Module = Permission["module"]
type Access = Pick<Permission, "can_create" | "can_read" | "can_update" | "can_delete">
type Matrix = Record<Module, Access>

const modules: Module[] = ["clients", "projects", "tasks", "proposals", "contracts", "templates", "timesheets", "invoices", "expenses", "notes", "documents", "notifications", "settings"]
const actions: (keyof Access)[] = ["can_read", "can_create", "can_update", "can_delete"]
const emptyAccess = (): Access => ({ can_read: false, can_create: false, can_update: false, can_delete: false })
const blankMatrix = (): Matrix => Object.fromEntries(modules.map((module) => [module, emptyAccess()])) as Matrix
const moduleNames: Record<Module, string> = { clients: "Clients", projects: "Projects", tasks: "Tasks", proposals: "Proposals", contracts: "Contracts", templates: "Templates", timesheets: "Timesheets", invoices: "Invoices", expenses: "Expenses", notes: "Notes", documents: "Documents", notifications: "Notifications", settings: "Settings" }

export function TeamWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [members, setMembers] = useState<Member[]>([])
  const [permissions, setPermissions] = useState<Permission[]>([])
  const [canManage, setCanManage] = useState(false)
  const [isOwner, setIsOwner] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState("contributor")
  const [inviteFinancials, setInviteFinancials] = useState(false)
  const [draftMatrix, setDraftMatrix] = useState<Matrix>(() => preset("contributor"))
  const [editMemberId, setEditMemberId] = useState<string | null>(null)
  const [inviteMessage, setInviteMessage] = useState("")
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [{ data: auth, error: authError }, manageResult, memberResult, permissionResult] = await Promise.all([
      supabase.auth.getUser(),
      supabase.rpc("business_can_manage_team", { _workspace_id: id }),
      supabase.from("business_workspace_members").select("*").eq("workspace_id", id).order("created_at"),
      supabase.from("business_member_permissions").select("*").eq("workspace_id", id),
    ])
    if (authError) throw authError
    if (manageResult.error) throw manageResult.error
    if (memberResult.error) throw memberResult.error
    if (permissionResult.error) throw permissionResult.error
    setCanManage(Boolean(manageResult.data))
    setIsOwner(workspaces.find((workspace) => workspace.id === id)?.owner_user_id === auth.user?.id)
    setMembers(memberResult.data ?? [])
    setPermissions(permissionResult.data ?? [])
  }, [supabase, workspaces])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load workspace members."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const permissionsByMember = useMemo(() => {
    const grouped = new Map<string, Matrix>()
    for (const member of members) grouped.set(member.id, blankMatrix())
    for (const permission of permissions) {
      const matrix = grouped.get(permission.team_member_id)
      if (matrix) matrix[permission.module as Module] = { can_read: permission.can_read, can_create: permission.can_create, can_update: permission.can_update, can_delete: permission.can_delete }
    }
    return grouped
  }, [members, permissions])

  function changeInviteRole(role: string) {
    setInviteRole(role)
    setDraftMatrix(preset(role))
  }

  function changeAccess(matrix: Matrix, module: Module, action: keyof Access, value: boolean, setter: (next: Matrix) => void) {
    setter({ ...matrix, [module]: { ...matrix[module], [action]: value } })
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId || !canManage) return
    setSaving(true)
    setError(null)
    setNotice(null)
    setInviteMessage("")
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!auth.user) throw new Error("Sign in before inviting a teammate.")
      const { data: member, error: inviteError } = await supabase.from("business_workspace_members").insert({
        workspace_id: workspaceId,
        invited_email: inviteEmail.trim().toLowerCase(),
        invited_by: auth.user.id,
        role: inviteRole,
        status: "pending",
        can_view_financials: inviteFinancials,
      }).select("*").single()
      if (inviteError) throw inviteError
      if (inviteRole !== "admin" && inviteRole !== "manager") {
        const rows = modules.map((module) => ({ workspace_id: workspaceId, team_member_id: member.id, module, ...draftMatrix[module] }))
        const { error: permissionError } = await supabase.from("business_member_permissions").upsert(rows, { onConflict: "team_member_id,module" })
        if (permissionError) {
          await supabase.from("business_workspace_members").delete().eq("workspace_id", workspaceId).eq("id", member.id)
          throw permissionError
        }
      }
      await load(workspaceId)
      const workspaceName = workspaces.find((workspace) => workspace.id === workspaceId)?.name ?? "Choneise Studio"
      const manualMessage = `You have been invited to ${workspaceName}. Sign in at ${window.location.origin}/login using ${inviteEmail.trim().toLowerCase()}. The invitation activates after you sign in with that confirmed email address.`
      try {
        const recipient = await sendBusinessEmail("invitation", member.id)
        setInviteMessage("")
        setNotice(`Invitation email sent to ${recipient}.`)
      } catch (emailCause) {
        setInviteMessage(manualMessage)
        setNotice(`Invitation saved. Email could not be sent: ${emailCause instanceof Error ? emailCause.message : "delivery is unavailable"}`)
      }
      setInviteEmail("")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this invitation.")
    } finally {
      setSaving(false)
    }
  }

  async function updateFinancialAccess(member: Member, value: boolean) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_workspace_members").update({ can_view_financials: value }).eq("workspace_id", workspaceId).eq("id", member.id)
      if (updateError) throw updateError
      await load(workspaceId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update financial visibility.")
    } finally { setSaving(false) }
  }

  async function updateRole(member: Member, role: string) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_workspace_members").update({ role }).eq("workspace_id", workspaceId).eq("id", member.id)
      if (updateError) throw updateError
      await load(workspaceId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this role.")
    } finally { setSaving(false) }
  }

  async function savePermissions(member: Member) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const matrix = permissionsByMember.get(member.id) ?? blankMatrix()
      const rows = modules.map((module) => ({ workspace_id: workspaceId, team_member_id: member.id, module, ...matrix[module] }))
      const { error: saveError } = await supabase.from("business_member_permissions").upsert(rows, { onConflict: "team_member_id,module" })
      if (saveError) throw saveError
      await load(workspaceId)
      setEditMemberId(null)
      setNotice("Module permissions saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save module permissions.")
    } finally { setSaving(false) }
  }

  async function revoke(member: Member) {
    if (!workspaceId || !window.confirm(`Revoke ${member.invited_email ?? "this teammate"}'s workspace access?`)) return
    setSaving(true)
    setError(null)
    try {
      if (member.status === "pending") {
        const { error: deleteError } = await supabase.from("business_workspace_members").delete().eq("workspace_id", workspaceId).eq("id", member.id)
        if (deleteError) throw deleteError
      } else {
        const { error: updateError } = await supabase.from("business_workspace_members").update({ status: "revoked" }).eq("workspace_id", workspaceId).eq("id", member.id)
        if (updateError) throw updateError
      }
      await load(workspaceId)
      setNotice("Workspace access revoked.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke workspace access.")
    } finally { setSaving(false) }
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>
  const memberMatrix = editMemberId ? permissionsByMember.get(editMemberId) ?? blankMatrix() : blankMatrix()
  const setMemberMatrix = (next: Matrix) => setPermissions((current) => {
    const forOthers = current.filter((permission) => permission.team_member_id !== editMemberId)
    const rows = modules.map((module) => ({ workspace_id: workspaceId!, team_member_id: editMemberId!, module, ...next[module], created_at: "", updated_at: "" }))
    return [...forOthers, ...rows]
  })

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Workspace</p><h1>Team and access</h1><p>Invite teammates, assign module permissions and control financial visibility separately.</p></div>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}</header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!canManage && <Card padding="standard"><p className={styles.empty}>Only the workspace owner or an administrator can manage invitations and permissions.</p></Card>}
    {canManage && <>
      <Card padding="standard"><form className={styles.form} onSubmit={invite}><div><p className={styles.eyebrow}>Invite teammate</p><h2>New invitation</h2><p>Invitations are stored for the confirmed email address. Send the generated sign-in message manually because transactional email is not configured.</p></div><div className={styles.formGrid}><label className={styles.field}>Email<input required type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} /></label><label className={styles.field}>Role<select value={inviteRole} onChange={(event) => changeInviteRole(event.target.value)}><option value="viewer">Viewer</option><option value="contributor">Contributor</option><option value="custom">Custom</option>{isOwner && <><option value="manager">Manager</option><option value="admin">Administrator</option></>}</select></label><label className={styles.checkbox}><input type="checkbox" checked={inviteFinancials} onChange={(event) => setInviteFinancials(event.target.checked)} /> Allow access to financial amounts</label></div>{inviteRole !== "admin" && inviteRole !== "manager" && <PermissionMatrix matrix={draftMatrix} onChange={(matrix) => setDraftMatrix(matrix)} changeAccess={changeAccess} setter="invite" />}{inviteMessage && <label className={`${styles.field} ${styles.fullWidth}`}>Invitation message<textarea readOnly rows={3} value={inviteMessage} onFocus={(event) => event.currentTarget.select()} /></label>}<div className={styles.actions}><Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Create invitation"}</Button>{inviteMessage && <Button onClick={() => void navigator.clipboard.writeText(inviteMessage)}>Copy message</Button>}</div></form></Card>
      <section className={styles.members}><div className={styles.sectionHeading}><div><h2>Workspace members</h2><p>{members.length} member{members.length === 1 ? "" : "s"}</p></div></div>{loading ? <p className={styles.empty}>Loading team…</p> : members.length === 0 ? <Card padding="standard"><p className={styles.empty}>No invitations have been created.</p></Card> : <ul className={styles.memberList}>{members.map((member) => <li key={member.id}><div className={styles.memberTop}><div><strong>{member.invited_email ?? "Workspace member"}</strong><span className={styles.status}>{member.status} · {member.role}</span></div>{member.status !== "revoked" && <Button size="compact" disabled={saving} onClick={() => void revoke(member)}>{member.status === "pending" ? "Cancel invite" : "Revoke access"}</Button>}</div>{member.status !== "revoked" && <div className={styles.memberControls}><label className={styles.field}>Role<select disabled={saving || (!isOwner && ["admin", "manager"].includes(member.role))} value={member.role} onChange={(event) => void updateRole(member, event.target.value)}><option value="viewer">Viewer</option><option value="contributor">Contributor</option><option value="custom">Custom</option>{isOwner && <><option value="manager">Manager</option><option value="admin">Administrator</option></>}</select></label><label className={styles.checkbox}><input type="checkbox" disabled={saving} checked={member.can_view_financials} onChange={(event) => void updateFinancialAccess(member, event.target.checked)} /> Financial visibility</label>{member.role !== "admin" && member.role !== "manager" && <Button size="compact" onClick={() => setEditMemberId(editMemberId === member.id ? null : member.id)}>{editMemberId === member.id ? "Close permissions" : "Edit permissions"}</Button>}</div>}{editMemberId === member.id && <div className={styles.permissionEditor}><PermissionMatrix matrix={memberMatrix} onChange={setMemberMatrix} changeAccess={changeAccess} setter={member.id} /><Button variant="primary" disabled={saving} onClick={() => void savePermissions(member)}>Save permissions</Button></div>}</li>)}</ul>}</section>
    </>}
  </main>
}

function PermissionMatrix({ matrix, onChange, changeAccess, setter }: { matrix: Matrix; onChange: (matrix: Matrix) => void; changeAccess: (matrix: Matrix, module: Module, action: keyof Access, value: boolean, setter: (next: Matrix) => void) => void; setter: string }) {
  return <div className={styles.permissionWrap} data-editor={setter}><div className={styles.permissionGrid}><span>Module</span>{actions.map((action) => <span key={action}>{action.replace("can_", "")}</span>)}{modules.map((module) => <div className={styles.permissionRow} key={module}><strong>{moduleNames[module]}</strong>{actions.map((action) => <label key={action} aria-label={`${moduleNames[module]} ${action.replace("can_", "")}`}><input type="checkbox" checked={matrix[module][action]} onChange={(event) => changeAccess(matrix, module, action, event.target.checked, onChange)} /></label>)}</div>)}</div></div>
}

function preset(role: string): Matrix {
  const matrix = blankMatrix()
  for (const module of modules) {
    if (role === "viewer") matrix[module] = { can_read: true, can_create: false, can_update: false, can_delete: false }
    if (role === "contributor") matrix[module] = { can_read: true, can_create: true, can_update: true, can_delete: false }
  }
  if (role === "contributor") {
    matrix.invoices = { can_read: true, can_create: false, can_update: false, can_delete: false }
    matrix.expenses = { can_read: true, can_create: false, can_update: false, can_delete: false }
    matrix.settings = { can_read: true, can_create: false, can_update: false, can_delete: false }
  }
  return matrix
}
