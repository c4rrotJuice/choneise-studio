"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import type { Dispatch, SetStateAction } from "react"
import type { JSONContent } from "@tiptap/core"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { downloadDocx, downloadPdf, type ExportLine } from "@/components/business/documents/export"
import { createPortalToken } from "@/lib/business/portal-token"
import { sendBusinessEmail } from "@/lib/business/email"
import { addMoney, formatMoney, isBusinessCurrency, moneyFromDecimal, moneyToDecimal, multiplyMoneyByQuantity, percentageOfMoney, type BusinessCurrency, type Money } from "@/lib/finance/currency"
import type { Database, Json } from "@/supabase/types/database"
import styles from "./invoice-workspace.module.css"

type Invoice = Database["public"]["Tables"]["business_invoices"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Contract = Database["public"]["Tables"]["business_contracts"]["Row"]
type RecurringInvoice = Database["public"]["Tables"]["business_recurring_invoices"]["Row"]
type InvoiceLine = { description: string; quantity: string; unit_price: string; tax_rate: string }
type InvoiceTotal = { workspace_id: string; invoice_id: string; currency: BusinessCurrency; subtotal: string; tax_total: string; total_amount: string; amount_paid: string; balance: string }
type InvoiceItem = { id: string; description: string; quantity: string; unit_price: string; tax_rate: string; line_total: string; sort_order: number; currency: BusinessCurrency }
type Payment = { id: string; amount: string; tax_deducted_amount: string; bank_charges: string; payment_date: string; payment_method: string; reference_number: string | null; notes: string }

const blankLine: InvoiceLine = { description: "", quantity: "1", unit_price: "0", tax_rate: "0" }
const blankInvoice = { client_id: "", project_id: "", contract_id: "", currency: "UGX" as BusinessCurrency, issued_date: new Date().toISOString().slice(0, 10), due_date: "", payment_terms: "30 days", notes: "" }
const blankRecurring = { client_id: "", project_id: "", frequency: "monthly", day_of_month: "1", start_date: new Date().toISOString().slice(0, 10), next_run_date: new Date().toISOString().slice(0, 10), end_date: "", currency: "UGX" as BusinessCurrency, payment_terms: "30 days", notes: "" }

export function InvoiceWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [recurring, setRecurring] = useState<RecurringInvoice[]>([])
  const [totals, setTotals] = useState<InvoiceTotal[]>([])
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [items, setItems] = useState<InvoiceItem[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [form, setForm] = useState(blankInvoice)
  const [lines, setLines] = useState<InvoiceLine[]>([{ ...blankLine }])
  const [recurringForm, setRecurringForm] = useState(blankRecurring)
  const [recurringLines, setRecurringLines] = useState<InvoiceLine[]>([{ ...blankLine }])
  const [settings, setSettings] = useState({ invoice_prefix: "INV-", number_padding: 4, default_payment_terms: "30 days", payment_instructions: "", terms_and_conditions: "" })
  const [financialAccess, setFinancialAccess] = useState(false)
  const [activeTab, setActiveTab] = useState<"invoices" | "recurring" | "settings">("invoices")
  const [showCreate, setShowCreate] = useState(false)
  const [showRecurringCreate, setShowRecurringCreate] = useState(false)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [paymentForm, setPaymentForm] = useState({ amount: "", payment_date: new Date().toISOString().slice(0, 10), payment_method: "bank_transfer", tax_deducted_amount: "0", bank_charges: "0", reference_number: "", notes: "" })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareToken, setShareToken] = useState<string | null>(null)

  const load = useCallback(async (id: string): Promise<Invoice[]> => {
    const [financialResult, invoiceResult, clientResult, projectResult, contractResult, recurringResult, totalResult, settingResult] = await Promise.all([
      supabase.rpc("business_can_view_financials", { _workspace_id: id }),
      supabase.from("business_invoices").select("*").eq("workspace_id", id).order("issued_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).eq("status", "active").order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
      supabase.from("business_contracts").select("*").eq("workspace_id", id).order("title"),
      supabase.from("business_recurring_invoices").select("*").eq("workspace_id", id).order("next_run_date"),
      supabase.from("business_invoice_totals").select("workspace_id, invoice_id, currency, subtotal::text, tax_total::text, total_amount::text, amount_paid::text, balance::text").eq("workspace_id", id),
      supabase.from("business_invoice_settings").select("*").eq("workspace_id", id).maybeSingle(),
    ])
    if (financialResult.error) throw financialResult.error
    if (invoiceResult.error) throw invoiceResult.error
    if (clientResult.error) throw clientResult.error
    if (projectResult.error) throw projectResult.error
    if (contractResult.error) throw contractResult.error
    if (recurringResult.error) throw recurringResult.error
    setFinancialAccess(Boolean(financialResult.data))
    const loadedInvoices = invoiceResult.data ?? []
    setInvoices(loadedInvoices)
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setContracts(contractResult.data ?? [])
    setRecurring(recurringResult.data ?? [])
    setTotals((totalResult.data ?? []) as unknown as InvoiceTotal[])
    if (settingResult.error && settingResult.error.code !== "PGRST116") throw settingResult.error
    if (settingResult.data) setSettings({
      invoice_prefix: settingResult.data.invoice_prefix,
      number_padding: settingResult.data.number_padding,
      default_payment_terms: settingResult.data.default_payment_terms,
      payment_instructions: settingResult.data.payment_instructions,
      terms_and_conditions: settingResult.data.terms_and_conditions,
    })
    return loadedInvoices
  }, [supabase])

  const loadDetails = useCallback(async (invoice: Invoice) => {
    const [itemResult, paymentResult] = await Promise.all([
      supabase.from("business_invoice_items").select("id, description, quantity::text, unit_price::text, tax_rate::text, line_total::text, sort_order, currency")
        .eq("workspace_id", invoice.workspace_id).eq("invoice_id", invoice.id).order("sort_order"),
      supabase.from("business_invoice_payments").select("id, amount::text, tax_deducted_amount::text, bank_charges::text, payment_date, payment_method, reference_number, notes")
        .eq("workspace_id", invoice.workspace_id).eq("invoice_id", invoice.id).order("payment_date", { ascending: false }),
    ])
    if (itemResult.error) throw itemResult.error
    if (paymentResult.error) throw paymentResult.error
    setItems((itemResult.data ?? []) as unknown as InvoiceItem[])
    setPayments((paymentResult.data ?? []) as unknown as Payment[])
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load invoices."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  useEffect(() => {
    if (!selected) { setItems([]); setPayments([]); return }
    void loadDetails(selected).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load invoice details."))
  }, [loadDetails, selected, setError])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const totalsById = useMemo(() => new Map(totals.map((total) => [total.invoice_id, total])), [totals])
  const validProjects = (clientId: string) => projects.filter((project) => !clientId || !project.client_id || project.client_id === clientId)
  const validContracts = (clientId: string) => contracts.filter((contract) => !clientId || contract.client_id === clientId)

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const invoiceItems = lines.filter((line) => line.description.trim()).map((line, index) => ({
        description: line.description.trim(),
        quantity: line.quantity.trim() || "1",
        unit_price: moneyToDecimal(moneyFromDecimal(line.unit_price.trim() || "0", form.currency)),
        tax_rate: taxRate(line.tax_rate),
        sort_order: index,
      }))
      if (!invoiceItems.length) throw new Error("Add at least one invoice line.")
      const { data: invoiceId, error: createError } = await supabase.rpc("business_create_invoice", {
        _workspace_id: workspaceId,
        _client_id: form.client_id,
        _currency: form.currency,
        _items: invoiceItems as unknown as Json,
        _project_id: form.project_id || undefined,
        _contract_id: form.contract_id || undefined,
        _issued_date: form.issued_date,
        _due_date: form.due_date || undefined,
        _payment_terms: form.payment_terms,
        _notes: form.notes,
      })
      if (createError) throw createError
      const refreshedInvoices = await load(workspaceId)
      const created = refreshedInvoices.find((invoice) => invoice.id === invoiceId)
      if (created) setSelected(created)
      setShowCreate(false)
      setForm({ ...blankInvoice, payment_terms: settings.default_payment_terms, currency: businessCurrency(workspaces.find((item) => item.id === workspaceId)?.default_currency) })
      setLines([{ ...blankLine }])
      setNotice("Draft invoice created with an atomic invoice number and calculated totals.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this invoice.")
    } finally {
      setSaving(false)
    }
  }

  async function saveRecurringInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { data: schedule, error: insertError } = await supabase.from("business_recurring_invoices").insert({
        workspace_id: workspaceId,
        client_id: recurringForm.client_id,
        project_id: recurringForm.project_id || null,
        frequency: recurringForm.frequency,
        day_of_month: Number(recurringForm.day_of_month),
        start_date: recurringForm.start_date,
        next_run_date: recurringForm.next_run_date,
        end_date: recurringForm.end_date || null,
        currency: recurringForm.currency,
        payment_terms: recurringForm.payment_terms,
        notes: recurringForm.notes,
      }).select("*").single()
      if (insertError) throw insertError
      const scheduleLines = recurringLines.filter((line) => line.description.trim()).map((line, index) => ({
        workspace_id: workspaceId,
        recurring_invoice_id: schedule.id,
        description: line.description.trim(),
        quantity: (line.quantity.trim() || "1") as unknown as number,
        unit_price: moneyToDecimal(moneyFromDecimal(line.unit_price.trim() || "0", recurringForm.currency)) as unknown as number,
        tax_rate: taxRate(line.tax_rate) as unknown as number,
        currency: recurringForm.currency,
        sort_order: index,
      }))
      if (!scheduleLines.length) throw new Error("Add at least one recurring invoice line.")
      const { error: lineError } = await supabase.from("business_recurring_invoice_items").insert(scheduleLines)
      if (lineError) {
        await supabase.from("business_recurring_invoices").delete().eq("workspace_id", workspaceId).eq("id", schedule.id)
        throw lineError
      }
      await load(workspaceId)
      setShowRecurringCreate(false)
      setRecurringForm({ ...blankRecurring, currency: businessCurrency(workspaces.find((item) => item.id === workspaceId)?.default_currency) })
      setRecurringLines([{ ...blankLine }])
      setNotice("Recurring invoice schedule saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the recurring schedule.")
    } finally {
      setSaving(false)
    }
  }

  async function generateRecurring(schedule: RecurringInvoice) {
    setSaving(true)
    setError(null)
    try {
      const { data, error: generateError } = await supabase.rpc("business_generate_recurring_invoice", { _schedule_id: schedule.id })
      if (generateError) throw generateError
      const refreshedInvoices = await load(workspaceId!)
      const created = refreshedInvoices.find((invoice) => invoice.id === data)
      if (created) setSelected(created)
      setNotice(data ? "Invoice generated from the recurring schedule." : "The schedule has ended.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate a recurring invoice.")
    } finally {
      setSaving(false)
    }
  }

  async function setInvoiceStatus(invoice: Invoice, status: Invoice["status"]) {
    setSaving(true)
    setError(null)
    try {
      const { data, error: updateError } = await supabase.from("business_invoices").update({ status, sent_at: status === "sent" ? new Date().toISOString() : invoice.sent_at })
        .eq("workspace_id", invoice.workspace_id).eq("id", invoice.id).select("*").single()
      if (updateError) throw updateError
      setSelected(data)
      setInvoices((current) => current.map((item) => item.id === invoice.id ? data : item))
      setNotice(status === "sent" ? "Invoice marked as sent." : `Invoice ${status}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the invoice.")
    } finally {
      setSaving(false)
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    setError(null)
    try {
      const { error: paymentError } = await supabase.rpc("business_record_invoice_payment", {
        _invoice_id: selected.id,
        _amount: moneyToDecimal(moneyFromDecimal(paymentForm.amount, businessCurrency(selected.currency))) as unknown as number,
        _currency: selected.currency,
        _payment_date: paymentForm.payment_date,
        _payment_method: paymentForm.payment_method,
        _tax_deducted_amount: moneyToDecimal(moneyFromDecimal(paymentForm.tax_deducted_amount || "0", businessCurrency(selected.currency))) as unknown as number,
        _bank_charges: moneyToDecimal(moneyFromDecimal(paymentForm.bank_charges || "0", businessCurrency(selected.currency))) as unknown as number,
        _reference_number: paymentForm.reference_number.trim() || undefined,
        _notes: paymentForm.notes,
      })
      if (paymentError) throw paymentError
      const refreshedInvoices = await load(workspaceId!)
      const refreshedInvoice = refreshedInvoices.find((invoice) => invoice.id === selected.id) ?? selected
      setSelected(refreshedInvoice)
      await loadDetails(refreshedInvoice)
      setNotice("Payment recorded to this invoice.")
      setPaymentForm({ amount: "", payment_date: new Date().toISOString().slice(0, 10), payment_method: "bank_transfer", tax_deducted_amount: "0", bank_charges: "0", reference_number: "", notes: "" })
      setShowPaymentForm(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record this payment.")
    } finally {
      setSaving(false)
    }
  }

  async function makeInvoicePortalLink(invoice: Invoice) {
    setSaving(true)
    setError(null)
    setShareUrl(null)
    setShareToken(null)
    try {
      const { raw, hash } = await createPortalToken()
      const { error: tokenError } = await supabase.from("business_invoice_portal_tokens").insert({
        workspace_id: invoice.workspace_id,
        invoice_id: invoice.id,
        token_hash: hash,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      })
      if (tokenError) throw tokenError
      const url = `${window.location.origin}/portal?invoice=${encodeURIComponent(raw)}`
      setShareUrl(url)
      setShareToken(raw)
      try { await navigator.clipboard.writeText(url) } catch { /* Keep the link available for copying. */ }
      setNotice("Secure invoice link created. It expires in 90 days.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create an invoice link.")
    } finally {
      setSaving(false)
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: saveError } = await supabase.from("business_invoice_settings").upsert({ workspace_id: workspaceId, ...settings })
      if (saveError) throw saveError
      setNotice("Invoice settings saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save invoice settings.")
    } finally {
      setSaving(false)
    }
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>
  const selectedTotal = selected ? totalsById.get(selected.id) : undefined
  const exportLines: ExportLine[] = items.map((item) => ({ description: `${item.description} (${item.quantity} × ${formatMoney(moneyFromDecimal(item.unit_price, item.currency))})`, amount: formatMoney(moneyFromDecimal(item.line_total, item.currency)) }))
  const clientFilteredProjects = validProjects(form.client_id)
  const clientFilteredContracts = validContracts(form.client_id)

  return <main className={styles.page}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>Accounts</p><h1>Invoices</h1><p>Create invoices, track payments and set up recurring billing. Currency totals remain separate for UGX and USD.</p></div>
      <div className={styles.headerActions}>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}{financialAccess && <Button variant="primary" onClick={() => { setShowCreate(true); setActiveTab("invoices"); setForm({ ...blankInvoice, payment_terms: settings.default_payment_terms, currency: businessCurrency(workspaces.find((item) => item.id === workspaceId)?.default_currency) }) }}>New invoice</Button>}</div>
    </header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!financialAccess && <p className={styles.error}>This workspace requires financial visibility for invoice amounts and payment actions.</p>}
    <nav className={styles.tabs} aria-label="Invoice workspace sections"><button type="button" aria-current={activeTab === "invoices" ? "page" : undefined} onClick={() => { setActiveTab("invoices"); setShowRecurringCreate(false) }}>Invoices</button><button type="button" aria-current={activeTab === "recurring" ? "page" : undefined} onClick={() => { setActiveTab("recurring"); setShowCreate(false) }}>Recurring schedules</button><button type="button" aria-current={activeTab === "settings" ? "page" : undefined} onClick={() => { setActiveTab("settings"); setShowCreate(false) }}>Invoice settings</button></nav>

    {activeTab === "invoices" && <>
      {showCreate && <Card padding="standard" className={styles.formCard}><form className={styles.form} onSubmit={createInvoice}>
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>New document</p><h2>Create invoice</h2></div><Button onClick={() => setShowCreate(false)}>Close</Button></div>
        <div className={styles.formGrid}>
          <label className={styles.field}>Client<select required value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value, project_id: "", contract_id: "" })}><option value="">Choose client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label>
          <label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{clientFilteredProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className={styles.field}>Contract<select value={form.contract_id} onChange={(event) => setForm({ ...form, contract_id: event.target.value })}><option value="">No contract</option>{clientFilteredContracts.map((contract) => <option key={contract.id} value={contract.id}>{contract.title}</option>)}</select></label>
          <label className={styles.field}>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX — Ugandan Shilling</option><option value="USD">USD — US Dollar</option></select></label>
          <label className={styles.field}>Issue date<input required type="date" value={form.issued_date} onChange={(event) => setForm({ ...form, issued_date: event.target.value })} /></label>
          <label className={styles.field}>Due date<input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} /></label>
          <label className={styles.field}>Payment terms<input value={form.payment_terms} onChange={(event) => setForm({ ...form, payment_terms: event.target.value })} /></label>
          <label className={`${styles.field} ${styles.fullWidth}`}>Notes<textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
        </div>
        <div className={styles.sectionHeading}><div><h3>Items</h3><p>UGX accepts whole shillings; USD accepts two decimal places.</p></div><Button size="compact" onClick={() => setLines((current) => [...current, { ...blankLine }])}>Add line</Button></div>
        <div className={styles.lineEditor}>{lines.map((line, index) => <div className={styles.lineRow} key={index}><label className={`${styles.field} ${styles.descriptionField}`}>Description<input value={line.description} onChange={(event) => changeLine(setLines, index, { description: event.target.value })} /></label><label className={styles.field}>Qty<input inputMode="decimal" value={line.quantity} onChange={(event) => changeLine(setLines, index, { quantity: event.target.value })} /></label><label className={styles.field}>Unit price<input inputMode="decimal" value={line.unit_price} onChange={(event) => changeLine(setLines, index, { unit_price: event.target.value })} /></label><label className={styles.field}>Tax %<input inputMode="decimal" value={line.tax_rate} onChange={(event) => changeLine(setLines, index, { tax_rate: event.target.value })} /></label><span className={styles.lineTotal}>{safeLineTotal(line, form.currency)}</span><Button size="compact" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, lineIndex) => index !== lineIndex))}>Remove</Button></div>)}<p className={styles.total}>Invoice total <strong>{safeTotal(lines, form.currency)}</strong></p></div>
        <div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Create draft invoice"}</Button><Button onClick={() => setShowCreate(false)}>Cancel</Button></div>
      </form></Card>}
      <div className={styles.invoiceLayout}>
        <section className={styles.listColumn} aria-label="Invoice list"><div className={styles.sectionHeading}><div><h2>Invoices</h2><p>{invoices.length} record{invoices.length === 1 ? "" : "s"}</p></div></div>{loading ? <p className={styles.empty}>Loading invoices…</p> : invoices.length === 0 ? <Card padding="standard" className={styles.empty}><p>No invoices yet.</p></Card> : <ul className={styles.invoiceList}>{invoices.map((invoice) => { const total = totalsById.get(invoice.id); return <li key={invoice.id}><button type="button" className={`${styles.invoiceButton} ${selected?.id === invoice.id ? styles.selectedInvoice : ""}`} onClick={() => { setSelected(invoice); setShareUrl(null); setShowPaymentForm(false) }}><span><strong>{invoice.invoice_number}</strong><small>{clientNames.get(invoice.client_id) ?? "Client"} · {invoice.issued_date}</small></span><span className={styles.invoiceAmount}>{total ? formatMoney(moneyFromDecimal(total.total_amount, total.currency)) : invoice.currency}</span><span className={`${styles.status} ${styles[`status_${invoice.status}`]}`}>{label(invoice.status)}</span></button></li> })}</ul>}</section>
        <section className={styles.detailColumn} aria-label="Invoice detail">{!selected ? <Card padding="editorial" className={styles.emptyDetail}><h2>Select an invoice</h2><p>Payment history and balance details will appear here.</p></Card> : <Card padding="standard" className={styles.detailCard}>
          <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{clientNames.get(selected.client_id) ?? "Client"} · {selected.currency}</p><h2>{selected.invoice_number}</h2><p>{selected.project_id ? `${projectNames.get(selected.project_id) ?? "Project"} · ` : ""}Issued {selected.issued_date}{selected.due_date ? ` · Due ${selected.due_date}` : ""}</p></div><span className={`${styles.status} ${styles[`status_${selected.status}`]}`}>{label(selected.status)}</span></div>
          {selected.notes && <p className={styles.notes}>{selected.notes}</p>}
          <h3>Items</h3><ul className={styles.itemList}>{items.map((item) => <li key={item.id}><div><strong>{item.description}</strong><span>{item.quantity} × {formatMoney(moneyFromDecimal(item.unit_price, item.currency))} · tax {item.tax_rate}%</span></div><strong>{formatMoney(moneyFromDecimal(item.line_total, item.currency))}</strong></li>)}</ul>
          {selectedTotal && <dl className={styles.totals}><div><dt>Subtotal</dt><dd>{formatMoney(moneyFromDecimal(selectedTotal.subtotal, selectedTotal.currency))}</dd></div><div><dt>Tax</dt><dd>{formatMoney(moneyFromDecimal(selectedTotal.tax_total, selectedTotal.currency))}</dd></div><div><dt>Total</dt><dd>{formatMoney(moneyFromDecimal(selectedTotal.total_amount, selectedTotal.currency))}</dd></div><div><dt>Paid</dt><dd>{formatMoney(moneyFromDecimal(selectedTotal.amount_paid, selectedTotal.currency))}</dd></div><div className={styles.balance}><dt>Balance</dt><dd>{formatMoney(moneyFromDecimal(selectedTotal.balance, selectedTotal.currency))}</dd></div></dl>}
          <div className={styles.actions}>{selected.status === "draft" && <Button variant="primary" disabled={saving || items.length === 0} onClick={() => void setInvoiceStatus(selected, "sent")}>Mark as sent</Button>}{selected.status === "sent" && <Button variant="primary" disabled={saving} onClick={() => setShowPaymentForm((value) => !value)}>Record payment</Button>}{selected.status !== "draft" && selected.status !== "void" && <Button disabled={saving} onClick={() => void makeInvoicePortalLink(selected)}>Create client link</Button>}<Button onClick={() => downloadPdf(`Invoice ${selected.invoice_number}`, invoiceContent(selected, items, selectedTotal), exportLines)}>Export PDF</Button><Button onClick={() => void downloadDocx(`Invoice ${selected.invoice_number}`, invoiceContent(selected, items, selectedTotal), exportLines)}>Export DOCX</Button></div>
          {shareUrl && <><label className={styles.field}>Client invoice link<input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} /></label><Button disabled={saving} onClick={() => void sendBusinessEmail("invoice", selected.id, shareToken!).then((recipient) => setNotice(`Invoice link emailed to ${recipient}.`)).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not email the invoice link."))}>Email client</Button></>}
          {showPaymentForm && <form className={styles.paymentForm} onSubmit={recordPayment}><h3>Record payment</h3><div className={styles.formGrid}><label className={styles.field}>Amount<input required inputMode="decimal" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} /></label><label className={styles.field}>Date<input type="date" value={paymentForm.payment_date} onChange={(event) => setPaymentForm({ ...paymentForm, payment_date: event.target.value })} /></label><label className={styles.field}>Method<select value={paymentForm.payment_method} onChange={(event) => setPaymentForm({ ...paymentForm, payment_method: event.target.value })}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="mobile_money">Mobile money</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label><label className={styles.field}>Tax deducted<input inputMode="decimal" value={paymentForm.tax_deducted_amount} onChange={(event) => setPaymentForm({ ...paymentForm, tax_deducted_amount: event.target.value })} /></label><label className={styles.field}>Bank charges<input inputMode="decimal" value={paymentForm.bank_charges} onChange={(event) => setPaymentForm({ ...paymentForm, bank_charges: event.target.value })} /></label><label className={styles.field}>Reference<input value={paymentForm.reference_number} onChange={(event) => setPaymentForm({ ...paymentForm, reference_number: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Notes<textarea rows={2} value={paymentForm.notes} onChange={(event) => setPaymentForm({ ...paymentForm, notes: event.target.value })} /></label></div><div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Record payment"}</Button><Button onClick={() => setShowPaymentForm(false)}>Cancel</Button></div></form>}
          <h3>Payment history</h3>{payments.length ? <ul className={styles.itemList}>{payments.map((payment) => <li key={payment.id}><div><strong>{payment.payment_date} · {label(payment.payment_method)}</strong><span>{payment.reference_number || payment.notes || "Payment recorded"}</span></div><strong>{formatMoney(moneyFromDecimal(payment.amount, businessCurrency(selected.currency)))}</strong></li>)}</ul> : <p className={styles.muted}>No payments recorded.</p>}
        </Card>}</section>
      </div>
    </>}

    {activeTab === "recurring" && <section className={styles.recurringSection}>
      <div className={styles.sectionHeading}><div><h2>Recurring invoice schedules</h2><p>Generate each due invoice from its saved schedule and line items.</p></div><Button variant="primary" onClick={() => setShowRecurringCreate((value) => !value)}>{showRecurringCreate ? "Close" : "New schedule"}</Button></div>
      {showRecurringCreate && <Card padding="standard"><form className={styles.form} onSubmit={saveRecurringInvoice}><div className={styles.formGrid}><label className={styles.field}>Client<select required value={recurringForm.client_id} onChange={(event) => setRecurringForm({ ...recurringForm, client_id: event.target.value, project_id: "" })}><option value="">Choose client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Project<select value={recurringForm.project_id} onChange={(event) => setRecurringForm({ ...recurringForm, project_id: event.target.value })}><option value="">No project</option>{validProjects(recurringForm.client_id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={styles.field}>Currency<select value={recurringForm.currency} onChange={(event) => setRecurringForm({ ...recurringForm, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX</option><option value="USD">USD</option></select></label><label className={styles.field}>Frequency<select value={recurringForm.frequency} onChange={(event) => setRecurringForm({ ...recurringForm, frequency: event.target.value })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label><label className={styles.field}>Day of month<input type="number" min="1" max="31" value={recurringForm.day_of_month} onChange={(event) => setRecurringForm({ ...recurringForm, day_of_month: event.target.value })} /></label><label className={styles.field}>Start date<input type="date" required value={recurringForm.start_date} onChange={(event) => setRecurringForm({ ...recurringForm, start_date: event.target.value })} /></label><label className={styles.field}>Next run<input type="date" required value={recurringForm.next_run_date} onChange={(event) => setRecurringForm({ ...recurringForm, next_run_date: event.target.value })} /></label><label className={styles.field}>End date<input type="date" value={recurringForm.end_date} onChange={(event) => setRecurringForm({ ...recurringForm, end_date: event.target.value })} /></label><label className={styles.field}>Payment terms<input value={recurringForm.payment_terms} onChange={(event) => setRecurringForm({ ...recurringForm, payment_terms: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Notes<textarea rows={2} value={recurringForm.notes} onChange={(event) => setRecurringForm({ ...recurringForm, notes: event.target.value })} /></label></div><div className={styles.sectionHeading}><h3>Recurring lines</h3><Button size="compact" onClick={() => setRecurringLines((current) => [...current, { ...blankLine }])}>Add line</Button></div>{recurringLines.map((line, index) => <div className={styles.lineRow} key={index}><label className={`${styles.field} ${styles.descriptionField}`}>Description<input value={line.description} onChange={(event) => changeLine(setRecurringLines, index, { description: event.target.value })} /></label><label className={styles.field}>Qty<input inputMode="decimal" value={line.quantity} onChange={(event) => changeLine(setRecurringLines, index, { quantity: event.target.value })} /></label><label className={styles.field}>Unit price<input inputMode="decimal" value={line.unit_price} onChange={(event) => changeLine(setRecurringLines, index, { unit_price: event.target.value })} /></label><label className={styles.field}>Tax %<input inputMode="decimal" value={line.tax_rate} onChange={(event) => changeLine(setRecurringLines, index, { tax_rate: event.target.value })} /></label><Button size="compact" disabled={recurringLines.length === 1} onClick={() => setRecurringLines((current) => current.filter((_, lineIndex) => index !== lineIndex))}>Remove</Button></div>)}<Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save schedule"}</Button></form></Card>}
      {recurring.length === 0 ? <Card padding="standard" className={styles.empty}><p>No recurring invoices configured.</p></Card> : <ul className={styles.scheduleList}>{recurring.map((schedule) => <li key={schedule.id}><div><strong>{clientNames.get(schedule.client_id) ?? "Client"} · {label(schedule.frequency)}</strong><span>{schedule.currency} · Next run {schedule.next_run_date}{schedule.end_date ? ` · Ends ${schedule.end_date}` : ""}</span></div><span className={schedule.is_active ? styles.activeTag : styles.inactiveTag}>{schedule.is_active ? "Active" : "Paused"}</span><Button size="compact" disabled={saving || !schedule.is_active || schedule.next_run_date > new Date().toISOString().slice(0, 10)} onClick={() => void generateRecurring(schedule)}>Generate due invoice</Button><Button size="compact" disabled={saving} onClick={async () => { const { error } = await supabase.from("business_recurring_invoices").update({ is_active: !schedule.is_active }).eq("workspace_id", schedule.workspace_id).eq("id", schedule.id); if (error) setError(error.message); else if (workspaceId) await load(workspaceId) }}>{schedule.is_active ? "Pause" : "Resume"}</Button></li>)}</ul>}
    </section>}

    {activeTab === "settings" && <Card padding="standard" className={styles.settingsCard}><form className={styles.form} onSubmit={saveSettings}><div><p className={styles.eyebrow}>Billing setup</p><h2>Invoice settings</h2><p>Control invoice numbering, payment terms and the instructions shown in client invoice links.</p></div><div className={styles.formGrid}><label className={styles.field}>Invoice prefix<input maxLength={24} value={settings.invoice_prefix} onChange={(event) => setSettings({ ...settings, invoice_prefix: event.target.value })} /></label><label className={styles.field}>Next number padding<input type="number" min="1" max="12" value={settings.number_padding} onChange={(event) => setSettings({ ...settings, number_padding: Number(event.target.value) })} /></label><label className={styles.field}>Default payment terms<input value={settings.default_payment_terms} onChange={(event) => setSettings({ ...settings, default_payment_terms: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Payment instructions<textarea rows={4} value={settings.payment_instructions} onChange={(event) => setSettings({ ...settings, payment_instructions: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Terms and conditions<textarea rows={4} value={settings.terms_and_conditions} onChange={(event) => setSettings({ ...settings, terms_and_conditions: event.target.value })} /></label></div><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button></form></Card>}
  </main>
}

function businessCurrency(value: string | undefined): BusinessCurrency { return value && isBusinessCurrency(value) ? value : "UGX" }
function taxRate(value: string) { const v = value.trim() || "0"; if (!/^\d+(?:\.\d{1,4})?$/.test(v) || Number(v) > 100) throw new RangeError("Tax rate must be between 0 and 100."); return v }
function safeLineTotal(line: InvoiceLine, currency: BusinessCurrency) { try { const subtotal = multiplyMoneyByQuantity(moneyFromDecimal(line.unit_price || "0", currency), line.quantity || "1"); return formatMoney(addMoney(subtotal, percentageOfMoney(subtotal, taxRate(line.tax_rate)))) } catch { return "Check amount" } }
function safeTotal(lines: InvoiceLine[], currency: BusinessCurrency) { try { return formatMoney(lines.reduce<Money>((sum, line) => { const subtotal = multiplyMoneyByQuantity(moneyFromDecimal(line.unit_price || "0", currency), line.quantity || "1"); return addMoney(sum, addMoney(subtotal, percentageOfMoney(subtotal, taxRate(line.tax_rate)))) }, moneyFromDecimal("0", currency))) } catch { return "Check line amounts" } }
function changeLine(setter: Dispatch<SetStateAction<InvoiceLine[]>>, index: number, patch: Partial<InvoiceLine>) { setter((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line)) }
function invoiceContent(invoice: Invoice, items: InvoiceItem[], total?: InvoiceTotal): JSONContent { return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `Client invoice ${invoice.invoice_number} · issued ${invoice.issued_date}${invoice.due_date ? ` · due ${invoice.due_date}` : ""}` }] }, ...items.map((item) => ({ type: "paragraph", content: [{ type: "text", text: `${item.description}: ${item.quantity} × ${formatMoney(moneyFromDecimal(item.unit_price, item.currency))} = ${formatMoney(moneyFromDecimal(item.line_total, item.currency))}` }] })), ...(total ? [{ type: "paragraph", content: [{ type: "text", text: `Subtotal ${formatMoney(moneyFromDecimal(total.subtotal, total.currency))}; tax ${formatMoney(moneyFromDecimal(total.tax_total, total.currency))}; total ${formatMoney(moneyFromDecimal(total.total_amount, total.currency))}` }] }] : [])] } }
function label(value: string) { return value.replaceAll("_", " ") }
