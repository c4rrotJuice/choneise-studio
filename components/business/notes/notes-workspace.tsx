"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import type { Database } from "@/supabase/types/database"
import styles from "./notes-workspace.module.css"

type Note = Database["public"]["Tables"]["business_notes"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type NoteForm = { title: string; body: string; client_id: string; project_id: string }
const blankForm: NoteForm = { title: "", body: "", client_id: "", project_id: "" }

export function NotesWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [notes, setNotes] = useState<Note[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [canCreate, setCanCreate] = useState(false)
  const [canUpdate, setCanUpdate] = useState(false)
  const [canDelete, setCanDelete] = useState(false)
  const [form, setForm] = useState<NoteForm>(blankForm)
  const [editing, setEditing] = useState<Note | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [filter, setFilter] = useState("all")

  const load = useCallback(async (id: string) => {
    const [createPermission, updatePermission, deletePermission, noteResult, clientResult, projectResult] = await Promise.all([
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "notes", _action: "create" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "notes", _action: "update" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "notes", _action: "delete" }),
      supabase.from("business_notes").select("*").eq("workspace_id", id).order("pinned", { ascending: false }).order("updated_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
    ])
    for (const result of [createPermission, updatePermission, deletePermission, noteResult, clientResult, projectResult]) if (result.error) throw result.error
    setCanCreate(Boolean(createPermission.data))
    setCanUpdate(Boolean(updatePermission.data))
    setCanDelete(Boolean(deletePermission.data))
    setNotes(noteResult.data ?? [])
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load workspace notes."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const visibleNotes = useMemo(() => notes.filter((note) => filter === "all" || (filter === "clients" ? Boolean(note.client_id) : Boolean(note.project_id))), [filter, notes])

  function beginEdit(note?: Note) {
    setEditing(note ?? null)
    setForm(note ? { title: note.title, body: note.body, client_id: note.client_id ?? "", project_id: note.project_id ?? "" } : blankForm)
    setShowForm(true)
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    if (!form.client_id && !form.project_id) { setError("Link this note to a client or project."); return }
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const payload = { title: form.title.trim(), body: form.body, client_id: form.client_id || null, project_id: form.project_id || null }
      const result = editing
        ? await supabase.from("business_notes").update(payload).eq("workspace_id", workspaceId).eq("id", editing.id)
        : await supabase.from("business_notes").insert({ ...payload, workspace_id: workspaceId })
      if (result.error) throw result.error
      await load(workspaceId)
      setShowForm(false)
      setEditing(null)
      setForm(blankForm)
      setNotice(editing ? "Note updated." : "Note created.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this note.")
    } finally { setSaving(false) }
  }

  async function setPinned(note: Note) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_notes").update({ pinned: !note.pinned }).eq("workspace_id", workspaceId).eq("id", note.id)
      if (updateError) throw updateError
      await load(workspaceId)
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update this note.") }
    finally { setSaving(false) }
  }

  async function deleteNote(note: Note) {
    if (!workspaceId || !window.confirm(`Delete “${note.title}”?`)) return
    setSaving(true)
    setError(null)
    try {
      const { error: deleteError } = await supabase.from("business_notes").delete().eq("workspace_id", workspaceId).eq("id", note.id)
      if (deleteError) throw deleteError
      await load(workspaceId)
      setNotice("Note deleted.")
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this note.") }
    finally { setSaving(false) }
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Client delivery</p><h1>Notes</h1><p>Keep private project and client notes in the business workspace, separate from public portfolio content.</p></div><div className={styles.headerActions}>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}{canCreate && <Button variant="primary" onClick={() => beginEdit()}>New note</Button>}</div></header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    <div className={styles.filters}><label className={styles.field}>Show<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All notes</option><option value="clients">Client notes</option><option value="projects">Project notes</option></select></label></div>
    {showForm && <Card padding="standard"><form className={styles.form} onSubmit={saveNote}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{editing ? "Edit note" : "New note"}</p><h2>{editing ? editing.title : "Add a workspace note"}</h2></div><Button onClick={() => setShowForm(false)}>Close</Button></div><div className={styles.formGrid}><label className={styles.field}>Client<select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value })}><option value="">No client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={`${styles.field} ${styles.fullWidth}`}>Title<input required maxLength={240} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Note<textarea rows={7} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} /></label></div><div className={styles.actions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create note"}</Button><Button onClick={() => setShowForm(false)}>Cancel</Button></div></form></Card>}
    {loading ? <p className={styles.empty}>Loading notes…</p> : visibleNotes.length === 0 ? <Card padding="editorial" className={styles.empty}><h2>No notes yet</h2><p>Add a note and link it to a client or project.</p>{canCreate && <Button variant="primary" onClick={() => beginEdit()}>Create note</Button>}</Card> : <ul className={styles.noteList}>{visibleNotes.map((note) => <li key={note.id}><Card padding="standard" className={styles.noteCard}><div className={styles.noteTop}><div><span className={styles.context}>{note.client_id ? clientNames.get(note.client_id) ?? "Client" : ""}{note.client_id && note.project_id ? " · " : ""}{note.project_id ? projectNames.get(note.project_id) ?? "Project" : ""}</span><h2>{note.title}</h2></div><span className={styles.pin}>{note.pinned ? "Pinned" : ""}</span></div><p className={styles.body}>{note.body || "No note text."}</p><footer><time dateTime={note.updated_at}>Updated {new Date(note.updated_at).toLocaleDateString()}</time><div className={styles.actions}>{canUpdate && <Button size="compact" disabled={saving} onClick={() => void setPinned(note)}>{note.pinned ? "Unpin" : "Pin"}</Button>}{canUpdate && <Button size="compact" disabled={saving} onClick={() => beginEdit(note)}>Edit</Button>}{canDelete && <Button size="compact" disabled={saving} onClick={() => void deleteNote(note)}>Delete</Button>}</div></footer></Card></li>)}</ul>}
  </main>
}
