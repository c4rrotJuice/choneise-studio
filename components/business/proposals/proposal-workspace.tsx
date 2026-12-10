"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { RichTextEditor, type JSONContent } from "@/components/business/documents/rich-text-editor"
import { contentToText, downloadDocx, downloadPdf } from "@/components/business/documents/export"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { createPortalToken } from "@/lib/business/portal-token"
import { sendBusinessEmail } from "@/lib/business/email"
import { addMoney, formatMoney, isBusinessCurrency, moneyFromDecimal, moneyToDecimal, multiplyMoneyByQuantity, percentageOfMoney, type BusinessCurrency, type Money } from "@/lib/finance/currency"
import type { Database } from "@/supabase/types/database"
import styles from "./proposal-workspace.module.css"

type Proposal = Database["public"]["Tables"]["business_proposals"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Template = Database["public"]["Tables"]["business_templates"]["Row"]
type Response = Database["public"]["Tables"]["business_proposal_responses"]["Row"]
type ProposalItem = {
  id: string
  proposal_id: string
  description: string
  quantity: string
  unit_price: string
  tax_rate: string
  currency: BusinessCurrency
  line_subtotal: string
  tax_amount: string
  line_total: string
  sort_order: number
}
type LineInput = { description: string; quantity: string; unit_price: string; tax_rate: string }
type ProposalForm = { title: string; client_id: string; project_id: string; currency: BusinessCurrency; valid_until: string }

const emptyContent: JSONContent = { type: "doc", content: [{ type: "paragraph" }] }
const blankForm: ProposalForm = { title: "", client_id: "", project_id: "", currency: "UGX", valid_until: "" }
const blankLine: LineInput = { description: "", quantity: "1", unit_price: "0", tax_rate: "0" }

export function ProposalWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Proposal | null>(null)
  const [items, setItems] = useState<ProposalItem[]>([])
  const [responses, setResponses] = useState<Response[]>([])
  const [form, setForm] = useState<ProposalForm>(blankForm)
  const [lines, setLines] = useState<LineInput[]>([{ ...blankLine }])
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
    const [proposalResult, clientResult, projectResult, templateResult] = await Promise.all([
      supabase.from("business_proposals").select("*").eq("workspace_id", id).order("updated_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).eq("status", "active").order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
      supabase.from("business_templates").select("*").eq("workspace_id", id).eq("kind", "proposal").order("name"),
    ])
    if (proposalResult.error) throw proposalResult.error
    if (clientResult.error) throw clientResult.error
    if (projectResult.error) throw projectResult.error
    if (templateResult.error) throw templateResult.error
    setProposals(proposalResult.data ?? [])
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setTemplates(templateResult.data ?? [])
  }, [supabase])

  const loadDetails = useCallback(async (proposal: Proposal) => {
    const [itemsResult, responseResult] = await Promise.all([
      supabase.from("business_proposal_items")
        .select("id, proposal_id, description, quantity::text, unit_price::text, tax_rate::text, currency, line_subtotal::text, tax_amount::text, line_total::text, sort_order")
        .eq("workspace_id", proposal.workspace_id).eq("proposal_id", proposal.id).order("sort_order"),
      supabase.from("business_proposal_responses").select("*")
        .eq("workspace_id", proposal.workspace_id).eq("proposal_id", proposal.id).order("created_at", { ascending: false }),
    ])
    if (itemsResult.error) throw itemsResult.error
    if (responseResult.error) throw responseResult.error
    const loadedItems = (itemsResult.data ?? []) as unknown as ProposalItem[]
    setItems(loadedItems)
    setResponses(responseResult.data ?? [])
    return loadedItems
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load proposals."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  useEffect(() => {
    if (!selected) { setItems([]); setResponses([]); return }
    void loadDetails(selected).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load proposal details."))
  }, [loadDetails, selected, setError])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const selectableProjects = projects.filter((project) => !form.client_id || project.client_id === form.client_id || !project.client_id)

  function beginCreate() {
    setForm({ ...blankForm, currency: businessCurrency(workspaces.find((w) => w.id === workspaceId)?.default_currency) })
    setLines([{ ...blankLine }])
    setContent(emptyContent)
    setEditorKey((key) => key + 1)
    setEditingId(null)
    setShowForm(true)
    setSelected(null)
    setShareUrl(null)
    setShareToken(null)
    setNotice(null)
    setError(null)
  }

  async function beginEdit(proposal: Proposal) {
    setError(null)
    try {
      const loadedItems = await loadDetails(proposal)
      setSelected(proposal)
      setForm({ title: proposal.title, client_id: proposal.client_id, project_id: proposal.project_id ?? "", currency: businessCurrency(proposal.currency), valid_until: proposal.valid_until ?? "" })
      setContent((proposal.content as unknown as JSONContent) ?? emptyContent)
      setLines(loadedItems.length ? loadedItems.map((item) => ({ description: item.description, quantity: item.quantity, unit_price: item.unit_price, tax_rate: item.tax_rate })) : [{ ...blankLine }])
      setEditorKey((key) => key + 1)
      setEditingId(proposal.id)
      setShowForm(true)
      setNotice(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open this proposal for editing.")
    }
  }

  function setLine(index: number, patch: Partial<LineInput>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line))
  }

  async function saveProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const payload = {
        workspace_id: workspaceId,
        title: form.title.trim(),
        client_id: form.client_id,
        project_id: form.project_id || null,
        currency: form.currency,
        valid_until: form.valid_until || null,
        content: content as unknown as Database["public"]["Tables"]["business_proposals"]["Insert"]["content"],
      }
      let saved: Proposal
      if (editingId) {
        const { data, error: updateError } = await supabase.from("business_proposals")
          .update(payload).eq("workspace_id", workspaceId).eq("id", editingId).select("*").single()
        if (updateError) throw updateError
        saved = data
        const { error: deleteError } = await supabase.from("business_proposal_items").delete()
          .eq("workspace_id", workspaceId).eq("proposal_id", editingId)
        if (deleteError) throw deleteError
      } else {
        const { data, error: insertError } = await supabase.from("business_proposals").insert(payload).select("*").single()
        if (insertError) throw insertError
        saved = data
      }
      const validLines = lines.filter((line) => line.description.trim())
      if (validLines.length) {
        const itemRows = validLines.map((line, index) => {
          const quantity = line.quantity.trim() || "1"
          const unitPrice = moneyToDecimal(moneyFromDecimal(line.unit_price.trim() || "0", form.currency))
          const taxRate = decimalRate(line.tax_rate)
          return {
            workspace_id: workspaceId,
            proposal_id: saved.id,
            description: line.description.trim(),
            quantity: quantity as unknown as number,
            unit_price: unitPrice as unknown as number,
            tax_rate: taxRate as unknown as number,
            currency: form.currency,
            sort_order: index,
          }
        })
        const { error: lineError } = await supabase.from("business_proposal_items").insert(itemRows)
        if (lineError) throw lineError
      }
      await load(workspaceId)
      setSelected(saved)
      setShowForm(false)
      setEditingId(null)
      setNotice(editingId ? "Draft proposal updated." : "Proposal created as a draft.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this proposal.")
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
        kind: "proposal",
        name: templateName.trim(),
        content: content as unknown as Database["public"]["Tables"]["business_templates"]["Insert"]["content"],
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setTemplateName("")
      setNotice("Reusable proposal template saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this template.")
    } finally {
      setSaving(false)
    }
  }

  async function makePortalLink(proposal: Proposal) {
    setSaving(true)
    setError(null)
    setShareUrl(null)
    try {
      const { raw: rawToken, hash: tokenHash } = await createPortalToken()
      const { error: tokenError } = await supabase.from("business_proposal_portal_tokens").insert({
        workspace_id: proposal.workspace_id,
        proposal_id: proposal.id,
        token_hash: tokenHash,
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      })
      if (tokenError) throw tokenError
      let sent = proposal
      if (proposal.status === "draft") {
        const { data, error: updateError } = await supabase.from("business_proposals")
          .update({ status: "sent", sent_at: new Date().toISOString() })
          .eq("workspace_id", proposal.workspace_id).eq("id", proposal.id).select("*").single()
        if (updateError) throw updateError
        sent = data
        setSelected(data)
        setProposals((current) => current.map((item) => item.id === proposal.id ? data : item))
      }
      const url = `${window.location.origin}/portal?proposal=${encodeURIComponent(rawToken)}`
      setShareUrl(url)
      setShareToken(rawToken)
      try { await navigator.clipboard.writeText(url) } catch { /* The link remains available for manual copying. */ }
      setNotice("Secure proposal link created. It expires in 30 days.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create a proposal link.")
    } finally {
      setSaving(false)
    }
  }

  function applyTemplate(templateId: string) {
    const template = templates.find((item) => item.id === templateId)
    if (!template) return
    setContent(template.content as unknown as JSONContent)
    setEditorKey((key) => key + 1)
  }

  const selectedClient = selected ? clientNames.get(selected.client_id) ?? "Client" : ""
  const exactLines = items.map((item) => ({
    description: `${item.description} (${item.quantity} × ${formatMoney(moneyFromDecimal(item.unit_price, item.currency))})`,
    amount: formatMoney(moneyFromDecimal(item.line_total, item.currency)),
  }))
  const total = useMemo(() => safeProposalTotal(lines, form.currency), [form.currency, lines])

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>Client documents</p><h1>Proposals</h1><p>Create priced proposals, reuse templates, and share them for client approval or change requests.</p></div>
        <div className={styles.headerActions}>
          {workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}
          <Button variant="primary" onClick={beginCreate}>New proposal</Button>
        </div>
      </header>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}

      {showForm && (
        <Card padding="standard" className={styles.formCard}>
          <form className={styles.form} onSubmit={saveProposal}>
            <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{editingId ? "Draft editor" : "New document"}</p><h2>{editingId ? "Edit proposal" : "Proposal details"}</h2></div><Button onClick={() => setShowForm(false)}>Close</Button></div>
            <div className={styles.formGrid}>
              <label className={styles.field}>Title<input required maxLength={240} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
              <label className={styles.field}>Client<select required value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value, project_id: "" })}><option value="">Choose a client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label>
              <label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{selectableProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
              <label className={styles.field}>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX — Ugandan Shilling</option><option value="USD">USD — US Dollar</option></select></label>
              <label className={styles.field}>Valid until<input type="date" value={form.valid_until} onChange={(event) => setForm({ ...form, valid_until: event.target.value })} /></label>
              <label className={styles.field}>Start from template<select defaultValue="" onChange={(event) => applyTemplate(event.target.value)}><option value="">No template</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
            </div>
            <div className={styles.sectionHeading}><div><h3>Scope and terms</h3><p>Use formatting, headings, lists and quotes to prepare the client-facing proposal.</p></div></div>
            <RichTextEditor key={editorKey} initialContent={content} onChange={setContent} placeholder="Describe objectives, scope, deliverables and terms…" />
            <div className={styles.sectionHeading}><div><h3>Price breakdown</h3><p>Each proposal retains its own currency; totals use exact UGX or USD arithmetic.</p></div><Button size="compact" onClick={() => setLines((current) => [...current, { ...blankLine }])}>Add line</Button></div>
            <div className={styles.lineEditor}>
              {lines.map((line, index) => <div className={styles.lineRow} key={index}>
                <label className={`${styles.field} ${styles.descriptionField}`}>Description<input value={line.description} onChange={(event) => setLine(index, { description: event.target.value })} /></label>
                <label className={styles.field}>Quantity<input inputMode="decimal" value={line.quantity} onChange={(event) => setLine(index, { quantity: event.target.value })} /></label>
                <label className={styles.field}>Unit price<input inputMode="decimal" value={line.unit_price} onChange={(event) => setLine(index, { unit_price: event.target.value })} /></label>
                <label className={styles.field}>Tax %<input inputMode="decimal" value={line.tax_rate} onChange={(event) => setLine(index, { tax_rate: event.target.value })} /></label>
                <span className={styles.lineTotal}>{safeLineTotal(line, form.currency)}</span>
                <Button size="compact" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button>
              </div>)}
              <p className={styles.total}>Proposal total <strong>{total}</strong></p>
            </div>
            {templates.length > 0 && <label className={styles.field}>Save current content as template<input maxLength={160} placeholder="Template name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} /><Button size="compact" disabled={!templateName.trim() || saving} onClick={() => void saveTemplate()}>Save template</Button></label>}
            {templates.length === 0 && <label className={styles.field}>Save current content as template<input maxLength={160} placeholder="Template name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} /><Button size="compact" disabled={!templateName.trim() || saving} onClick={() => void saveTemplate()}>Save template</Button></label>}
            <div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save draft" : "Create proposal"}</Button><Button onClick={() => setShowForm(false)}>Cancel</Button></div>
          </form>
        </Card>
      )}

      <div className={styles.layout}>
        <section className={styles.listColumn} aria-label="Proposal list">
          <div className={styles.sectionHeading}><div><h2>All proposals</h2><p>{proposals.length} document{proposals.length === 1 ? "" : "s"}</p></div></div>
          {loading ? <p className={styles.empty}>Loading proposals…</p> : proposals.length === 0 ? <Card padding="standard" className={styles.empty}><p>No proposals yet. Create one to start a client review.</p></Card> : <ul className={styles.proposalList}>{proposals.map((proposal) => <li key={proposal.id}><button type="button" className={`${styles.proposalButton} ${selected?.id === proposal.id ? styles.selectedProposal : ""}`} onClick={() => { setSelected(proposal); setShowForm(false); setShareUrl(null); setNotice(null) }}><span><strong>{proposal.title}</strong><small>{clientNames.get(proposal.client_id) ?? "Client"} · {new Date(proposal.updated_at).toLocaleDateString()}</small></span><span className={`${styles.status} ${styles[`status_${proposal.status}`]}`}>{label(proposal.status)}</span></button></li>)}</ul>}
        </section>

        <section className={styles.detailColumn} aria-label="Selected proposal">
          {!selected ? <Card padding="editorial" className={styles.emptyDetail}><h2>Select a proposal</h2><p>Proposal content, itemized pricing and client responses appear here.</p></Card> : <Card padding="standard" className={styles.detailCard}>
            <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{selectedClient} · {selected.currency}</p><h2>{selected.title}</h2><p>{selected.valid_until ? `Valid through ${selected.valid_until}` : "No expiration date"}{selected.project_id ? ` · ${projectNames.get(selected.project_id) ?? "Project"}` : ""}</p></div><span className={`${styles.status} ${styles[`status_${selected.status}`]}`}>{label(selected.status)}</span></div>
            <div className={styles.documentPreview}>{contentToText(selected.content as unknown as JSONContent) || "No proposal content."}</div>
            <h3>Price breakdown</h3>
            {items.length === 0 ? <p className={styles.muted}>No pricing lines.</p> : <ul className={styles.itemList}>{items.map((item) => <li key={item.id}><div><strong>{item.description}</strong><span>{item.quantity} × {formatMoney(moneyFromDecimal(item.unit_price, item.currency))} · tax {item.tax_rate}%</span></div><strong>{formatMoney(moneyFromDecimal(item.line_total, item.currency))}</strong></li>)}</ul>}
            {items.length > 0 && <p className={styles.total}>Total <strong>{formatMoney(sumProposalItems(items, businessCurrency(selected.currency)))}</strong></p>}
            <div className={styles.actionRow}>
              {selected.status === "draft" && <Button variant="primary" disabled={saving} onClick={() => void makePortalLink(selected)}>Send approval link</Button>}
              {selected.status === "sent" && <Button variant="primary" disabled={saving} onClick={() => void makePortalLink(selected)}>Create new review link</Button>}
              {selected.status === "draft" && <Button onClick={() => void beginEdit(selected)}>Edit draft</Button>}
              <Button onClick={() => downloadPdf(selected.title, selected.content as unknown as JSONContent, exactLines)}>Export PDF</Button>
              <Button onClick={() => void downloadDocx(selected.title, selected.content as unknown as JSONContent, exactLines)}>Export DOCX</Button>
            </div>
            {shareUrl && <><label className={styles.field}>Client link<input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} /></label><Button disabled={saving} onClick={() => void sendBusinessEmail("proposal", selected.id, shareToken!).then((recipient) => setNotice(`Proposal link emailed to ${recipient}.`)).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not email the proposal link."))}>Email client</Button></>}
            <h3>Client responses</h3>
            {responses.length === 0 ? <p className={styles.muted}>No comments or decisions yet.</p> : <ul className={styles.responses}>{responses.map((response) => <li key={response.id}><div><strong>{response.author_name} · {label(response.response_type)}</strong><time>{new Date(response.created_at).toLocaleString()}</time></div><p>{response.message || "Decision recorded."}</p></li>)}</ul>}
          </Card>}
        </section>
      </div>
    </main>
  )
}

function businessCurrency(value: string | undefined): BusinessCurrency {
  return value && isBusinessCurrency(value) ? value : "UGX"
}

function decimalRate(value: string) {
  const normalized = value.trim() || "0"
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized) || Number(normalized) > 100) throw new RangeError("Tax rate must be between 0 and 100, with up to four decimal places.")
  return normalized
}

function safeLineTotal(line: LineInput, currency: BusinessCurrency) {
  try {
    const base = multiplyMoneyByQuantity(moneyFromDecimal(line.unit_price || "0", currency), line.quantity || "1")
    const tax = percentageOfMoney(base, decimalRate(line.tax_rate))
    return formatMoney(addMoney(base, tax))
  } catch { return "Check amount" }
}

function safeProposalTotal(lines: LineInput[], currency: BusinessCurrency) {
  try {
    let total: Money = moneyFromDecimal("0", currency)
    for (const line of lines) {
      const base = multiplyMoneyByQuantity(moneyFromDecimal(line.unit_price || "0", currency), line.quantity || "1")
      total = addMoney(total, addMoney(base, percentageOfMoney(base, decimalRate(line.tax_rate))))
    }
    return formatMoney(total)
  } catch { return "Check line amounts" }
}

function sumProposalItems(items: ProposalItem[], currency: BusinessCurrency) {
  return items.reduce((sum, item) => addMoney(sum, moneyFromDecimal(item.line_total, currency)), moneyFromDecimal("0", currency))
}

function label(value: string) { return value.replaceAll("_", " ") }
