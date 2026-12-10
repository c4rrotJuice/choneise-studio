"use client"

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import type { Database } from "@/supabase/types/database"
import styles from "./document-workspace.module.css"

type Document = Database["public"]["Tables"]["business_documents"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]

const bucket = "business-client-documents"
const maxBytes = 25 * 1024 * 1024
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"])
const blankForm = { title: "", description: "", client_id: "", project_id: "" }

export function DocumentWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [documents, setDocuments] = useState<Document[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [canCreate, setCanCreate] = useState(false)
  const [canDelete, setCanDelete] = useState(false)
  const [form, setForm] = useState(blankForm)
  const [file, setFile] = useState<File | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [signedLinks, setSignedLinks] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [createPermission, deletePermission, documentResult, clientResult, projectResult] = await Promise.all([
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "documents", _action: "create" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "documents", _action: "delete" }),
      supabase.from("business_documents").select("*").eq("workspace_id", id).order("created_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
    ])
    for (const result of [createPermission, deletePermission, documentResult, clientResult, projectResult]) if (result.error) throw result.error
    setCanCreate(Boolean(createPermission.data))
    setCanDelete(Boolean(deletePermission.data))
    setDocuments(documentResult.data ?? [])
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setSignedLinks({})
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load client documents."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const filteredProjects = (clientId: string) => projects.filter((project) => !clientId || !project.client_id || project.client_id === clientId)

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    setFile(selected)
    if (selected && (!allowedTypes.has(selected.type) || selected.size > maxBytes)) {
      setError("Files must be PDF, an image, plain text, or a Word document up to 25 MB.")
    } else setError(null)
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId || !file) { setError("Choose a document to upload."); return }
    if (!form.client_id && !form.project_id) { setError("Link this document to a client or project."); return }
    if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxBytes) { setError("This file type or size is not allowed."); return }
    setSaving(true)
    setError(null)
    setNotice(null)
    const id = crypto.randomUUID()
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-180) || "document"
    const path = `${workspaceId}/${id}/${safeName}`
    try {
      const { error: insertError } = await supabase.from("business_documents").insert({
        id,
        workspace_id: workspaceId,
        client_id: form.client_id || null,
        project_id: form.project_id || null,
        title: form.title.trim() || file.name.slice(0, 240),
        description: form.description.trim(),
        storage_path: path,
        file_name: file.name.slice(0, 255),
        mime_type: file.type,
        byte_size: file.size,
        upload_status: "pending",
      })
      if (insertError) throw insertError
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })
      if (uploadError) {
        const { error: discardError } = await supabase.rpc("business_discard_document_upload", { _document_id: id })
        if (discardError) throw new Error(`Upload failed (${uploadError.message}); pending record cleanup also failed (${discardError.message}).`)
        throw uploadError
      }
      const { error: finalizeError } = await supabase.rpc("business_finalize_document_upload", { _document_id: id, _storage_path: path })
      if (finalizeError) throw new Error(`The file uploaded but could not be finalized: ${finalizeError.message}. Use “Finish upload” in the document list.`)
      await load(workspaceId)
      setForm(blankForm)
      setFile(null)
      setShowForm(false)
      setNotice("Private document uploaded and linked to its client or project.")
    } catch (cause) {
      if (workspaceId) await load(workspaceId).catch(() => undefined)
      setError(cause instanceof Error ? cause.message : "Could not upload this document.")
    } finally { setSaving(false) }
  }

  async function finalizePending(document: Document) {
    setSaving(true)
    setError(null)
    try {
      const { error: finalizeError } = await supabase.rpc("business_finalize_document_upload", { _document_id: document.id, _storage_path: document.storage_path })
      if (finalizeError) throw finalizeError
      if (workspaceId) await load(workspaceId)
      setNotice("Document upload finalized.")
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not finalize this upload.") }
    finally { setSaving(false) }
  }

  async function createLink(document: Document) {
    setError(null)
    const { data, error: linkError } = await supabase.storage.from(bucket).createSignedUrl(document.storage_path, 60)
    if (linkError) { setError(linkError.message); return }
    setSignedLinks((current) => ({ ...current, [document.id]: data.signedUrl }))
  }

  async function deleteDocument(document: Document) {
    if (!workspaceId || !window.confirm(`Delete “${document.title}” and its private file?`)) return
    setSaving(true)
    setError(null)
    try {
      if (document.upload_status === "ready") {
        const { error: storageError } = await supabase.storage.from(bucket).remove([document.storage_path])
        if (storageError) throw storageError
      }
      const { error: deleteError } = await supabase.from("business_documents").delete().eq("workspace_id", workspaceId).eq("id", document.id)
      if (deleteError) throw deleteError
      await load(workspaceId)
      setNotice("Document deleted.")
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this document.") }
    finally { setSaving(false) }
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Client delivery</p><h1>Documents</h1><p>Store project and client files in private workspace storage. Secure links expire after one minute.</p></div><div className={styles.headerActions}>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}{canCreate && <Button variant="primary" onClick={() => setShowForm((value) => !value)}>{showForm ? "Close" : "Upload document"}</Button>}</div></header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    {showForm && <Card padding="standard"><form className={styles.form} onSubmit={uploadDocument}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Private file</p><h2>Upload document</h2></div></div><div className={styles.formGrid}><label className={styles.field}>Client<select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value, project_id: "" })}><option value="">No client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{filteredProjects(form.client_id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={styles.field}>Title<input maxLength={240} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Defaults to the file name" /></label><label className={styles.field}>File<input required type="file" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain,.doc,.docx" onChange={handleFile} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Description<textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label></div><div className={styles.actions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Uploading…" : "Upload private document"}</Button><Button onClick={() => setShowForm(false)}>Cancel</Button></div></form></Card>}
    <section className={styles.documents}><div className={styles.sectionHeading}><div><h2>Client documents</h2><p>{documents.filter((document) => document.upload_status === "ready").length} ready file{documents.filter((document) => document.upload_status === "ready").length === 1 ? "" : "s"}</p></div></div>{loading ? <p className={styles.empty}>Loading documents…</p> : documents.length === 0 ? <Card padding="standard" className={styles.empty}><p>No client documents stored.</p></Card> : <ul className={styles.documentList}>{documents.map((document) => <li key={document.id}><div><strong>{document.title}</strong><span>{document.client_id ? clientNames.get(document.client_id) ?? "Client" : ""}{document.client_id && document.project_id ? " · " : ""}{document.project_id ? projectNames.get(document.project_id) ?? "Project" : ""}</span><small>{document.file_name} · {formatBytes(document.byte_size)} · {new Date(document.created_at).toLocaleDateString()}</small>{document.description && <p>{document.description}</p>}</div><div className={styles.actions}>{document.upload_status === "pending" ? <><span className={styles.pending}>Upload pending</span><Button size="compact" disabled={saving} onClick={() => void finalizePending(document)}>Finish upload</Button></> : signedLinks[document.id] ? <a href={signedLinks[document.id]} target="_blank" rel="noreferrer">Open secure link</a> : <Button size="compact" onClick={() => void createLink(document)}>Create secure link</Button>}{canDelete && <Button size="compact" disabled={saving} onClick={() => void deleteDocument(document)}>Delete</Button>}</div></li>)}</ul>}</section>
  </main>
}

function formatBytes(value: number) { return value < 1024 * 1024 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB` }
