"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { RichTextEditor, type JSONContent } from "@/components/business/documents/rich-text-editor"
import { contentToText, downloadDocx, downloadPdf } from "@/components/business/documents/export"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { createPortalToken } from "@/lib/business/portal-token"
import { sendBusinessEmail } from "@/lib/business/email"
import { isBusinessCurrency, type BusinessCurrency } from "@/lib/finance/currency"
import type { Database } from "@/supabase/types/database"
import styles from "./contract-workspace.module.css"

type Contract = Database["public"]["Tables"]["business_contracts"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Template = Database["public"]["Tables"]["business_templates"]["Row"]
type Signature = Database["public"]["Tables"]["business_contract_signatures"]["Row"]
type ContractForm = {
  title: string
  client_id: string
  project_id: string
  contract_type: Contract["contract_type"]
  currency: BusinessCurrency
  start_date: string
  end_date: string
  renewal_frequency: "" | "monthly" | "quarterly" | "yearly"
}

const emptyContent: JSONContent = { type: "doc", content: [{ type: "paragraph" }] }
const contractStatuses = ["draft", "sent", "signed", "active", "pending_renewal", "ended", "expired", "cancelled"] as const

export function ContractWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Contract | null>(null)
  const [signature, setSignature] = useState<Signature | null>(null)
  const [form, setForm] = useState<ContractForm>(blankForm())
  const [content, setContent] = useState<JSONContent>(emptyContent)
  const [templateName, setTemplateName] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editorKey, setEditorKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareToken, setShareToken] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [contractResult, clientResult, projectResult, templateResult] = await Promise.all([
      supabase.from("business_contracts").select("*").eq("workspace_id", id).order("updated_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).eq("status", "active").order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
      supabase.from("business_templates").select("*").eq("workspace_id", id).eq("kind", "contract").order("name"),
    ])
    if (contractResult.error) throw contractResult.error
    if (clientResult.error) throw clientResult.error
    if (projectResult.error) throw projectResult.error
    if (templateResult.error) throw templateResult.error
    setContracts(contractResult.data ?? [])
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setTemplates(templateResult.data ?? [])
  }, [supabase])

  const loadSignature = useCallback(async (contract: Contract) => {
    const { data, error: signatureError } = await supabase.from("business_contract_signatures").select("*")
      .eq("workspace_id", contract.workspace_id).eq("contract_id", contract.id).maybeSingle()
    if (signatureError) throw signatureError
    setSignature(data)
    return data
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load contracts."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  useEffect(() => {
    if (!selected) { setSignature(null); return }
    void loadSignature(selected).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load the signature."))
  }, [loadSignature, selected, setError])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const selectableProjects = projects.filter((project) => !form.client_id || project.client_id === form.client_id || !project.client_id)

  function beginCreate() {
    const defaultCurrency = workspaces.find((item) => item.id === workspaceId)?.default_currency
    setForm({ ...blankForm(), currency: isBusinessCurrency(defaultCurrency ?? "UGX") ? defaultCurrency as BusinessCurrency : "UGX" })
    setContent(emptyContent)
    setEditorKey((key) => key + 1)
    setEditingId(null)
    setSelected(null)
    setShowForm(true)
    setShareUrl(null)
    setShareToken(null)
    setNotice(null)
    setError(null)
  }

  async function beginEdit(contract: Contract) {
    setError(null)
    try {
      await loadSignature(contract)
      setSelected(contract)
      setForm({
        title: contract.title,
        client_id: contract.client_id,
        project_id: contract.project_id ?? "",
        contract_type: contract.contract_type,
        currency: isBusinessCurrency(contract.currency) ? contract.currency : "UGX",
        start_date: contract.start_date ?? "",
        end_date: contract.end_date ?? "",
        renewal_frequency: (contract.renewal_frequency ?? "") as ContractForm["renewal_frequency"],
      })
      setContent((contract.content as unknown as JSONContent) ?? emptyContent)
      setEditorKey((key) => key + 1)
      setEditingId(contract.id)
      setShowForm(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open this contract.")
    }
  }

  async function saveContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const payload = {
        workspace_id: workspaceId,
        title: form.title.trim(),
        client_id: form.client_id,
        project_id: form.project_id || null,
        contract_type: form.contract_type,
        currency: form.currency,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        renewal_frequency: form.renewal_frequency || null,
        content: content as unknown as Database["public"]["Tables"]["business_contracts"]["Insert"]["content"],
      }
      let saved: Contract
      if (editingId) {
        const { data, error: updateError } = await supabase.from("business_contracts").update(payload)
          .eq("workspace_id", workspaceId).eq("id", editingId).select("*").single()
        if (updateError) throw updateError
        saved = data
      } else {
        const { data, error: insertError } = await supabase.from("business_contracts").insert(payload).select("*").single()
        if (insertError) throw insertError
        saved = data
      }
      await load(workspaceId)
      setSelected(saved)
      setShowForm(false)
      setEditingId(null)
      setNotice(editingId ? "Draft contract updated." : "Contract created as a draft.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this contract.")
    } finally {
      setSaving(false)
    }
  }

  async function saveTemplate() {
    if (!workspaceId || !templateName.trim()) return
    setSaving(true)
    setError(null)
    try {
      const { error: insertError } = await supabase.from("business_templates").insert({
        workspace_id: workspaceId,
        kind: "contract",
        name: templateName.trim(),
        content: content as unknown as Database["public"]["Tables"]["business_templates"]["Insert"]["content"],
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setTemplateName("")
      setNotice("Reusable contract template saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this template.")
    } finally {
      setSaving(false)
    }
  }

  async function makePortalLink(contract: Contract) {
    setSaving(true)
    setError(null)
    setShareUrl(null)
    try {
      const { raw, hash } = await createPortalToken()
      const { error: tokenError } = await supabase.from("business_contract_portal_tokens").insert({
        workspace_id: contract.workspace_id,
        contract_id: contract.id,
        token_hash: hash,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      })
      if (tokenError) throw tokenError
      let sent = contract
      if (contract.status === "draft") {
        const { data, error: updateError } = await supabase.from("business_contracts").update({ status: "sent", sent_at: new Date().toISOString() })
          .eq("workspace_id", contract.workspace_id).eq("id", contract.id).select("*").single()
        if (updateError) throw updateError
        sent = data
        setSelected(data)
        setContracts((current) => current.map((item) => item.id === contract.id ? data : item))
      }
      const url = `${window.location.origin}/portal?contract=${encodeURIComponent(raw)}`
      setShareUrl(url)
      setShareToken(raw)
      try { await navigator.clipboard.writeText(url) } catch { /* Link stays available for manual copying. */ }
      setNotice("Secure signing link created. It expires in 90 days.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the signing link.")
    } finally {
      setSaving(false)
    }
  }

  function applyTemplate(id: string) {
    const template = templates.find((item) => item.id === id)
    if (!template) return
    setContent(template.content as unknown as JSONContent)
    setEditorKey((key) => key + 1)
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>Client documents</p><h1>Contracts</h1><p>Draft contract terms, set renewal dates, and capture a client signature with a private signing link.</p></div>
        <div className={styles.headerActions}>
          {workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}
          <Button variant="primary" onClick={beginCreate}>New contract</Button>
        </div>
      </header>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}

      {showForm && <Card padding="standard" className={styles.formCard}><form className={styles.form} onSubmit={saveContract}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{editingId ? "Draft editor" : "New document"}</p><h2>{editingId ? "Edit contract" : "Contract details"}</h2></div><Button onClick={() => setShowForm(false)}>Close</Button></div>
        <div className={styles.formGrid}>
          <label className={styles.field}>Contract title<input required maxLength={240} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label className={styles.field}>Client<select required value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value, project_id: "" })}><option value="">Choose a client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label>
          <label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{selectableProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className={styles.field}>Contract type<select value={form.contract_type} onChange={(event) => setForm({ ...form, contract_type: event.target.value as Contract["contract_type"] })}><option value="fixed">Fixed fee</option><option value="retainer">Retainer</option><option value="hourly">Hourly</option><option value="amc">Annual maintenance</option><option value="other">Other</option></select></label>
          <label className={styles.field}>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX — Ugandan Shilling</option><option value="USD">USD — US Dollar</option></select></label>
          <label className={styles.field}>Start date<input type="date" value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} /></label>
          <label className={styles.field}>End date<input type="date" value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} /></label>
          <label className={styles.field}>Renewal frequency<select value={form.renewal_frequency} onChange={(event) => setForm({ ...form, renewal_frequency: event.target.value as ContractForm["renewal_frequency"] })}><option value="">No automatic renewal</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
          <label className={styles.field}>Start from template<select defaultValue="" onChange={(event) => applyTemplate(event.target.value)}><option value="">No template</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
        </div>
        <div className={styles.sectionHeading}><div><h3>Contract terms</h3><p>Set out the service, obligations, payment, confidentiality and termination terms.</p></div></div>
        <RichTextEditor key={editorKey} initialContent={content} onChange={setContent} placeholder="Write the agreement terms…" />
        <label className={styles.field}>Save current terms as template<input maxLength={160} placeholder="Template name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} /><Button size="compact" disabled={!templateName.trim() || saving} onClick={() => void saveTemplate()}>Save template</Button></label>
        <div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save draft" : "Create contract"}</Button><Button onClick={() => setShowForm(false)}>Cancel</Button></div>
      </form></Card>}

      <div className={styles.layout}>
        <section className={styles.listColumn} aria-label="Contract list"><div className={styles.sectionHeading}><div><h2>All contracts</h2><p>{contracts.length} record{contracts.length === 1 ? "" : "s"}</p></div></div>
          {loading ? <p className={styles.empty}>Loading contracts…</p> : contracts.length === 0 ? <Card padding="standard" className={styles.empty}><p>No contracts yet. Start with a reusable template or draft a new agreement.</p></Card> : <ul className={styles.contractList}>{contracts.map((contract) => <li key={contract.id}><button type="button" className={`${styles.contractButton} ${selected?.id === contract.id ? styles.selectedContract : ""}`} onClick={() => { setSelected(contract); setShowForm(false); setShareUrl(null); setNotice(null) }}><span><strong>{contract.title}</strong><small>{clientNames.get(contract.client_id) ?? "Client"} · {contract.end_date ? `ends ${contract.end_date}` : "no end date"}</small></span><span className={`${styles.status} ${styles[`status_${contract.status}`]}`}>{label(contract.status)}</span></button></li>)}</ul>}
        </section>
        <section className={styles.detailColumn} aria-label="Selected contract">{!selected ? <Card padding="editorial" className={styles.emptyDetail}><h2>Select a contract</h2><p>Terms, renewal details and signing status will appear here.</p></Card> : <Card padding="standard" className={styles.detailCard}>
          <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{clientNames.get(selected.client_id) ?? "Client"} · {selected.currency} · {label(selected.contract_type)}</p><h2>{selected.title}</h2><p>{selected.project_id ? `${projectNames.get(selected.project_id) ?? "Project"} · ` : ""}{selected.start_date ?? "No start date"} → {selected.end_date ?? "No end date"}{selected.renewal_frequency ? ` · renews ${selected.renewal_frequency}` : ""}</p></div><span className={`${styles.status} ${styles[`status_${selected.status}`]}`}>{label(selected.status)}</span></div>
          <div className={styles.documentPreview}>{contentToText(selected.content as unknown as JSONContent) || "No contract terms."}</div>
          <div className={styles.actionRow}>{selected.status === "draft" && <Button variant="primary" disabled={saving} onClick={() => void makePortalLink(selected)}>Send for signature</Button>}{selected.status === "sent" && <Button variant="primary" disabled={saving} onClick={() => void makePortalLink(selected)}>Create new signing link</Button>}{selected.status === "draft" && <Button onClick={() => void beginEdit(selected)}>Edit draft</Button>}<Button onClick={() => downloadPdf(selected.title, selected.content as unknown as JSONContent)}>Export PDF</Button><Button onClick={() => void downloadDocx(selected.title, selected.content as unknown as JSONContent)}>Export DOCX</Button>
            {selected.status === "signed" && <label className={styles.field}>Contract status<select value={selected.status} disabled={saving} onChange={(event) => void updateContractStatus(selected, event.target.value as Contract["status"])}>{contractStatuses.filter((status) => ["signed", "active", "pending_renewal", "ended", "expired", "cancelled"].includes(status)).map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>}
          </div>
          {shareUrl && <><label className={styles.field}>Client signing link<input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} /></label><Button disabled={saving} onClick={() => void sendBusinessEmail("contract", selected.id, shareToken!).then((recipient) => setNotice(`Contract link emailed to ${recipient}.`)).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not email the contract link."))}>Email client</Button></>}
          {signature && <section className={styles.signature}><div><h3>Signed electronically</h3><p>{signature.signer_name} · {signature.signer_email}</p><time>{new Date(signature.signed_at).toLocaleString()}</time></div><img alt={`Signature of ${signature.signer_name}`} src={signature.signature_data} /></section>}
          {!signature && selected.status === "sent" && <p className={styles.muted}>Waiting for the client to sign the agreement.</p>}
        </Card>}</section>
      </div>
    </main>
  )

  async function updateContractStatus(contract: Contract, status: Contract["status"]) {
    setSaving(true)
    setError(null)
    try {
      const { data, error: updateError } = await supabase.from("business_contracts").update({ status })
        .eq("workspace_id", contract.workspace_id).eq("id", contract.id).select("*").single()
      if (updateError) throw updateError
      setSelected(data)
      setContracts((current) => current.map((item) => item.id === contract.id ? data : item))
      setNotice("Contract status updated.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this contract.")
    } finally {
      setSaving(false)
    }
  }
}

function blankForm(): ContractForm {
  return { title: "", client_id: "", project_id: "", contract_type: "fixed", currency: "UGX", start_date: "", end_date: "", renewal_frequency: "" }
}

function label(value: string) { return value.replaceAll("_", " ") }
