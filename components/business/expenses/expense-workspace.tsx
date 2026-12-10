"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { addMoney, formatMoney, isBusinessCurrency, moneyFromDecimal, moneyToDecimal, sumMoney, type BusinessCurrency } from "@/lib/finance/currency"
import type { Database } from "@/supabase/types/database"
import styles from "./expense-workspace.module.css"

type Expense = Database["public"]["Tables"]["business_expenses"]["Row"]
type RecurringExpense = Database["public"]["Tables"]["business_recurring_expenses"]["Row"]
type Receipt = Database["public"]["Tables"]["business_expense_receipts"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]

const categories = ["software", "equipment", "travel", "contractor", "marketing", "office", "tax", "other"] as const
const frequencies = ["weekly", "monthly", "quarterly", "yearly"] as const
const receiptTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"])
const bucket = "business-expense-receipts"

const blankExpense = {
  expense_date: new Date().toISOString().slice(0, 10),
  category: "other",
  vendor: "",
  description: "",
  notes: "",
  amount: "",
  currency: "UGX" as BusinessCurrency,
  client_id: "",
  project_id: "",
}

const blankSchedule = {
  name: "",
  category: "other",
  vendor: "",
  description: "",
  amount: "",
  currency: "UGX" as BusinessCurrency,
  frequency: "monthly",
  start_date: new Date().toISOString().slice(0, 10),
  next_run_date: new Date().toISOString().slice(0, 10),
  end_date: "",
  client_id: "",
  project_id: "",
}

export function ExpenseWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [schedules, setSchedules] = useState<RecurringExpense[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [financialAccess, setFinancialAccess] = useState(false)
  const [canCreate, setCanCreate] = useState(false)
  const [canUpdate, setCanUpdate] = useState(false)
  const [form, setForm] = useState(blankExpense)
  const [scheduleForm, setScheduleForm] = useState(blankSchedule)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptLinks, setReceiptLinks] = useState<Record<string, string>>({})
  const [activeTab, setActiveTab] = useState<"expenses" | "recurring">("expenses")
  const [showExpenseForm, setShowExpenseForm] = useState(false)
  const [showScheduleForm, setShowScheduleForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [financial, createPermission, updatePermission, expenseResult, scheduleResult, receiptResult, clientResult, projectResult] = await Promise.all([
      supabase.rpc("business_can_view_financials", { _workspace_id: id }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "expenses", _action: "create" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "expenses", _action: "update" }),
      supabase.from("business_expenses").select("*").eq("workspace_id", id).order("expense_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("business_recurring_expenses").select("*").eq("workspace_id", id).order("next_run_date"),
      supabase.from("business_expense_receipts").select("*").eq("workspace_id", id),
      supabase.from("business_clients").select("*").eq("workspace_id", id).eq("status", "active").order("client_name"),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
    ])
    for (const result of [financial, createPermission, updatePermission, expenseResult, scheduleResult, receiptResult, clientResult, projectResult]) {
      if (result.error) throw result.error
    }
    setFinancialAccess(Boolean(financial.data))
    setCanCreate(Boolean(createPermission.data))
    setCanUpdate(Boolean(updatePermission.data))
    setExpenses(expenseResult.data ?? [])
    setSchedules(scheduleResult.data ?? [])
    setReceipts(receiptResult.data ?? [])
    setClients(clientResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setReceiptLinks({})
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load expenses."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.client_name])), [clients])
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const receiptByExpense = useMemo(() => new Map(receipts.map((receipt) => [receipt.expense_id, receipt])), [receipts])
  const totals = useMemo(() => ({
    UGX: sumMoney(expenses.filter((item) => item.currency === "UGX").map((item) => moneyFromDecimal(String(item.amount), "UGX")), "UGX"),
    USD: sumMoney(expenses.filter((item) => item.currency === "USD").map((item) => moneyFromDecimal(String(item.amount), "USD")), "USD"),
  }), [expenses])
  const filteredProjects = (clientId: string) => projects.filter((project) => !clientId || !project.client_id || project.client_id === clientId)
  const defaultCurrency = currencyFor(workspaces.find((workspace) => workspace.id === workspaceId)?.default_currency)

  async function createExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const amount = moneyFromDecimal(form.amount, form.currency)
      if (amount.minorUnits < BigInt(0)) throw new RangeError("Expense amounts cannot be negative.")
      if (receiptFile && (!receiptTypes.has(receiptFile.type) || receiptFile.size > 10 * 1024 * 1024)) {
        throw new Error("Receipts must be PDF, JPEG, PNG or WebP files smaller than 10 MB.")
      }
      const expenseId = crypto.randomUUID()
      const { error: insertError } = await supabase.from("business_expenses").insert({
        id: expenseId,
        workspace_id: workspaceId,
        expense_date: form.expense_date,
        category: form.category,
        vendor: form.vendor.trim() || null,
        description: form.description.trim(),
        notes: form.notes.trim(),
        amount: moneyToDecimal(amount) as unknown as number,
        currency: form.currency,
        client_id: form.client_id || null,
        project_id: form.project_id || null,
      })
      if (insertError) throw insertError

      let receiptNotice = ""
      if (receiptFile) {
        const safeName = receiptFile.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-180) || "receipt"
        const path = `${workspaceId}/${expenseId}/${crypto.randomUUID()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from(bucket).upload(path, receiptFile, { contentType: receiptFile.type, upsert: false })
        if (uploadError) {
          receiptNotice = ` The expense was saved, but its receipt upload failed: ${uploadError.message}`
        } else {
          const { error: metadataError } = await supabase.from("business_expense_receipts").insert({
            workspace_id: workspaceId,
            expense_id: expenseId,
            storage_path: path,
            file_name: receiptFile.name.slice(0, 255),
            mime_type: receiptFile.type,
            byte_size: receiptFile.size,
          })
          if (metadataError) {
            await supabase.storage.from(bucket).remove([path])
            receiptNotice = ` The expense was saved, but its receipt metadata could not be saved: ${metadataError.message}`
          }
        }
      }
      await load(workspaceId)
      setForm({ ...blankExpense, currency: defaultCurrency })
      setReceiptFile(null)
      setShowExpenseForm(false)
      setNotice(`Expense saved.${receiptNotice}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this expense.")
    } finally {
      setSaving(false)
    }
  }

  async function createSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const amount = moneyFromDecimal(scheduleForm.amount, scheduleForm.currency)
      if (amount.minorUnits < BigInt(0)) throw new RangeError("Recurring amounts cannot be negative.")
      const { error: insertError } = await supabase.from("business_recurring_expenses").insert({
        workspace_id: workspaceId,
        name: scheduleForm.name.trim(),
        category: scheduleForm.category,
        vendor: scheduleForm.vendor.trim() || null,
        description: scheduleForm.description.trim(),
        amount: moneyToDecimal(amount) as unknown as number,
        currency: scheduleForm.currency,
        frequency: scheduleForm.frequency,
        start_date: scheduleForm.start_date,
        next_run_date: scheduleForm.next_run_date,
        end_date: scheduleForm.end_date || null,
        client_id: scheduleForm.client_id || null,
        project_id: scheduleForm.project_id || null,
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setScheduleForm({ ...blankSchedule, currency: defaultCurrency })
      setShowScheduleForm(false)
      setNotice("Recurring expense schedule saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the recurring schedule.")
    } finally {
      setSaving(false)
    }
  }

  async function generateExpense(schedule: RecurringExpense) {
    setSaving(true)
    setError(null)
    try {
      const { data, error: generateError } = await supabase.rpc("business_generate_recurring_expense", { _schedule_id: schedule.id })
      if (generateError) throw generateError
      if (workspaceId) await load(workspaceId)
      setNotice(data ? "Expense generated from the recurring schedule." : "This schedule has ended and was paused.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate the recurring expense.")
    } finally {
      setSaving(false)
    }
  }

  async function toggleSchedule(schedule: RecurringExpense) {
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_recurring_expenses")
        .update({ is_active: !schedule.is_active }).eq("workspace_id", schedule.workspace_id).eq("id", schedule.id)
      if (updateError) throw updateError
      if (workspaceId) await load(workspaceId)
      setNotice(schedule.is_active ? "Recurring expense paused." : "Recurring expense resumed.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the recurring schedule.")
    } finally {
      setSaving(false)
    }
  }

  async function getReceiptLink(receipt: Receipt) {
    setError(null)
    const { data, error: linkError } = await supabase.storage.from(bucket).createSignedUrl(receipt.storage_path, 60)
    if (linkError) { setError(linkError.message); return }
    setReceiptLinks((current) => ({ ...current, [receipt.id]: data.signedUrl }))
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>Accounts</p><h1>Expenses</h1><p>Track business costs, attach private receipts and schedule recurring expenses. UGX and USD totals stay separate.</p></div>
      <div className={styles.headerActions}>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}{activeTab === "expenses" && canCreate && <Button variant="primary" onClick={() => { setForm({ ...blankExpense, currency: defaultCurrency }); setShowExpenseForm(true) }}>New expense</Button>}</div>
    </header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!financialAccess && <p className={styles.error}>This workspace requires financial visibility to view expenses and receipts.</p>}
    <nav className={styles.tabs} aria-label="Expense sections"><button type="button" aria-current={activeTab === "expenses" ? "page" : undefined} onClick={() => { setActiveTab("expenses"); setShowScheduleForm(false) }}>Expense ledger</button><button type="button" aria-current={activeTab === "recurring" ? "page" : undefined} onClick={() => { setActiveTab("recurring"); setShowExpenseForm(false) }}>Recurring expenses</button></nav>

    {activeTab === "expenses" && <>
      <div className={styles.summary} aria-label="Expense totals by currency"><Card padding="compact"><span>UGX total</span><strong>{formatMoney(totals.UGX)}</strong></Card><Card padding="compact"><span>USD total</span><strong>{formatMoney(totals.USD)}</strong></Card></div>
      {showExpenseForm && <Card padding="standard"><form className={styles.form} onSubmit={createExpense}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>New record</p><h2>Add expense</h2></div><Button onClick={() => setShowExpenseForm(false)}>Close</Button></div>
        <div className={styles.formGrid}><label className={styles.field}>Date<input required type="date" value={form.expense_date} onChange={(event) => setForm({ ...form, expense_date: event.target.value })} /></label><label className={styles.field}>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{categories.map((category) => <option key={category} value={category}>{label(category)}</option>)}</select></label><label className={styles.field}>Currency<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX — Ugandan Shilling</option><option value="USD">USD — US Dollar</option></select></label><label className={styles.field}>Amount<input required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label><label className={styles.field}>Vendor<input maxLength={200} value={form.vendor} onChange={(event) => setForm({ ...form, vendor: event.target.value })} /></label><label className={styles.field}>Client<select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value, project_id: "" })}><option value="">No client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Project<select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value })}><option value="">No project</option>{filteredProjects(form.client_id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={`${styles.field} ${styles.fullWidth}`}>Description<input maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Notes<textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label><label className={`${styles.field} ${styles.fullWidth}`}>Receipt (PDF, JPG, PNG or WebP; up to 10 MB)<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setReceiptFile(event.target.files?.[0] ?? null)} /></label></div>
        <div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save expense"}</Button><Button onClick={() => setShowExpenseForm(false)}>Cancel</Button></div>
      </form></Card>}
      <section className={styles.ledger}><div className={styles.sectionHeading}><div><h2>Expense ledger</h2><p>{expenses.length} record{expenses.length === 1 ? "" : "s"}</p></div></div>{loading ? <p className={styles.empty}>Loading expenses…</p> : expenses.length === 0 ? <Card padding="standard" className={styles.empty}><p>No expenses recorded.</p></Card> : <div className={styles.tableWrap}><table><thead><tr><th>Date</th><th>Expense</th><th>Client / project</th><th>Category</th><th>Amount</th><th>Receipt</th></tr></thead><tbody>{expenses.map((expense) => { const receipt = receiptByExpense.get(expense.id); return <tr key={expense.id}><td>{expense.expense_date}</td><td><strong>{expense.vendor || expense.description || label(expense.category)}</strong>{expense.notes && <small>{expense.notes}</small>}</td><td>{expense.client_id ? clientNames.get(expense.client_id) ?? "Client" : "—"}{expense.project_id && <small>{projectNames.get(expense.project_id) ?? "Project"}</small>}</td><td>{label(expense.category)}</td><td>{formatMoney(moneyFromDecimal(String(expense.amount), currencyFor(expense.currency)))}</td><td>{receipt ? receiptLinks[receipt.id] ? <a href={receiptLinks[receipt.id]} target="_blank" rel="noreferrer">Open receipt</a> : <Button size="compact" onClick={() => void getReceiptLink(receipt)}>Secure link</Button> : "—"}</td></tr> })}</tbody></table></div>}</section>
    </>}

    {activeTab === "recurring" && <section className={styles.recurring}><div className={styles.sectionHeading}><div><h2>Recurring expense schedules</h2><p>Generate due expenses on demand; schedules beyond their end date pause automatically.</p></div>{canCreate && <Button variant="primary" onClick={() => { setScheduleForm({ ...blankSchedule, currency: defaultCurrency }); setShowScheduleForm((value) => !value) }}>{showScheduleForm ? "Close" : "New schedule"}</Button>}</div>
      {showScheduleForm && <Card padding="standard"><form className={styles.form} onSubmit={createSchedule}><div className={styles.formGrid}><label className={styles.field}>Schedule name<input required maxLength={200} value={scheduleForm.name} onChange={(event) => setScheduleForm({ ...scheduleForm, name: event.target.value })} /></label><label className={styles.field}>Category<select value={scheduleForm.category} onChange={(event) => setScheduleForm({ ...scheduleForm, category: event.target.value })}>{categories.map((category) => <option key={category} value={category}>{label(category)}</option>)}</select></label><label className={styles.field}>Currency<select value={scheduleForm.currency} onChange={(event) => setScheduleForm({ ...scheduleForm, currency: event.target.value as BusinessCurrency })}><option value="UGX">UGX</option><option value="USD">USD</option></select></label><label className={styles.field}>Amount<input required inputMode="decimal" value={scheduleForm.amount} onChange={(event) => setScheduleForm({ ...scheduleForm, amount: event.target.value })} /></label><label className={styles.field}>Vendor<input value={scheduleForm.vendor} onChange={(event) => setScheduleForm({ ...scheduleForm, vendor: event.target.value })} /></label><label className={styles.field}>Frequency<select value={scheduleForm.frequency} onChange={(event) => setScheduleForm({ ...scheduleForm, frequency: event.target.value })}>{frequencies.map((frequency) => <option key={frequency} value={frequency}>{label(frequency)}</option>)}</select></label><label className={styles.field}>Start date<input required type="date" value={scheduleForm.start_date} onChange={(event) => setScheduleForm({ ...scheduleForm, start_date: event.target.value })} /></label><label className={styles.field}>Next run<input required type="date" value={scheduleForm.next_run_date} onChange={(event) => setScheduleForm({ ...scheduleForm, next_run_date: event.target.value })} /></label><label className={styles.field}>End date<input type="date" value={scheduleForm.end_date} onChange={(event) => setScheduleForm({ ...scheduleForm, end_date: event.target.value })} /></label><label className={styles.field}>Client<select value={scheduleForm.client_id} onChange={(event) => setScheduleForm({ ...scheduleForm, client_id: event.target.value, project_id: "" })}><option value="">No client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Project<select value={scheduleForm.project_id} onChange={(event) => setScheduleForm({ ...scheduleForm, project_id: event.target.value })}><option value="">No project</option>{filteredProjects(scheduleForm.client_id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={`${styles.field} ${styles.fullWidth}`}>Description<input value={scheduleForm.description} onChange={(event) => setScheduleForm({ ...scheduleForm, description: event.target.value })} /></label></div><div className={styles.formActions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save schedule"}</Button><Button onClick={() => setShowScheduleForm(false)}>Cancel</Button></div></form></Card>}
      {loading ? <p className={styles.empty}>Loading schedules…</p> : schedules.length === 0 ? <Card padding="standard" className={styles.empty}><p>No recurring expenses configured.</p></Card> : <ul className={styles.scheduleList}>{schedules.map((schedule) => <li key={schedule.id}><div><strong>{schedule.name}</strong><span>{schedule.currency} · {formatMoney(moneyFromDecimal(String(schedule.amount), currencyFor(schedule.currency)))} · {label(schedule.frequency)}</span><small>Next run {schedule.next_run_date}{schedule.end_date ? ` · Ends ${schedule.end_date}` : ""}</small></div><span className={schedule.is_active ? styles.active : styles.paused}>{schedule.is_active ? "Active" : "Paused"}</span><Button size="compact" disabled={saving || !schedule.is_active || schedule.next_run_date > new Date().toISOString().slice(0, 10)} onClick={() => void generateExpense(schedule)}>Generate due expense</Button>{canUpdate && <Button size="compact" disabled={saving} onClick={() => void toggleSchedule(schedule)}>{schedule.is_active ? "Pause" : "Resume"}</Button>}</li>)}</ul>}
    </section>}
  </main>
}

function currencyFor(value: string | undefined): BusinessCurrency { return value && isBusinessCurrency(value) ? value : "UGX" }
function label(value: string) { return value.replaceAll("_", " ") }
