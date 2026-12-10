"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import { formatMoney, isBusinessCurrency, moneyFromDecimal, sumMoney, type BusinessCurrency } from "@/lib/finance/currency"
import type { Database } from "@/supabase/types/database"
import styles from "./payment-ledger.module.css"

type Invoice = Database["public"]["Tables"]["business_invoices"]["Row"]
type Client = Database["public"]["Tables"]["business_clients"]["Row"]
type Payment = { id: string; invoice_id: string; currency: BusinessCurrency; amount: string; tax_deducted_amount: string; bank_charges: string; payment_date: string; payment_method: string; reference_number: string | null; notes: string }

export function PaymentLedger() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [payments, setPayments] = useState<Payment[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [financialAccess, setFinancialAccess] = useState(false)
  const [loading, setLoading] = useState(true)
  const [clientFilter, setClientFilter] = useState("")
  const [currencyFilter, setCurrencyFilter] = useState<"all" | BusinessCurrency>("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  const load = useCallback(async (id: string) => {
    const [finance, invoiceResult, clientResult, paymentResult] = await Promise.all([
      supabase.rpc("business_can_view_financials", { _workspace_id: id }),
      supabase.from("business_invoices").select("*").eq("workspace_id", id).order("issued_date", { ascending: false }),
      supabase.from("business_clients").select("*").eq("workspace_id", id).order("client_name"),
      supabase.from("business_invoice_payments").select("id, invoice_id, currency, amount::text, tax_deducted_amount::text, bank_charges::text, payment_date, payment_method, reference_number, notes").eq("workspace_id", id).order("payment_date", { ascending: false }),
    ])
    for (const result of [finance, invoiceResult, clientResult, paymentResult]) if (result.error) throw result.error
    setFinancialAccess(Boolean(finance.data))
    setInvoices(invoiceResult.data ?? [])
    setClients(clientResult.data ?? [])
    setPayments((paymentResult.data ?? []) as unknown as Payment[])
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load the payment ledger."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const invoiceById = useMemo(() => new Map(invoices.map((invoice) => [invoice.id, invoice])), [invoices])
  const clientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients])
  const visible = useMemo(() => payments.filter((payment) => {
    const invoice = invoiceById.get(payment.invoice_id)
    if (!invoice) return false
    if (clientFilter && invoice.client_id !== clientFilter) return false
    if (currencyFilter !== "all" && payment.currency !== currencyFilter) return false
    if (fromDate && payment.payment_date < fromDate) return false
    if (toDate && payment.payment_date > toDate) return false
    return true
  }), [clientFilter, currencyFilter, fromDate, invoiceById, payments, toDate])
  const totals = useMemo(() => summarize(visible), [visible])

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Accounts</p><h1>Payments</h1><p>Review collected invoice payments, tax deductions and bank charges. Each total stays in its original currency.</p></div>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}</header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{!financialAccess && <p className={styles.error}>This workspace requires financial visibility to view payment details.</p>}
    <div className={styles.filters}><label className={styles.field}>Client<select value={clientFilter} onChange={(event) => setClientFilter(event.target.value)}><option value="">All clients</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label><label className={styles.field}>Currency<select value={currencyFilter} onChange={(event) => setCurrencyFilter(event.target.value as "all" | BusinessCurrency)}><option value="all">All currencies</option><option value="UGX">UGX</option><option value="USD">USD</option></select></label><label className={styles.field}>From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label className={styles.field}>To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label></div>
    <section aria-label="Payment totals by currency" className={styles.summary}><Card padding="compact"><span>UGX collected</span><strong>{formatMoney(totals.UGX.amount)}</strong><small>Tax deducted {formatMoney(totals.UGX.tax)} · Bank charges {formatMoney(totals.UGX.charges)}</small></Card><Card padding="compact"><span>USD collected</span><strong>{formatMoney(totals.USD.amount)}</strong><small>Tax deducted {formatMoney(totals.USD.tax)} · Bank charges {formatMoney(totals.USD.charges)}</small></Card></section>
    <section className={styles.ledger}><div className={styles.sectionHeading}><div><h2>Payment history</h2><p>{visible.length} payment{visible.length === 1 ? "" : "s"}</p></div></div>{loading ? <p className={styles.empty}>Loading payments…</p> : visible.length === 0 ? <Card padding="standard" className={styles.empty}><p>No payments match these filters.</p></Card> : <div className={styles.tableWrap}><table><thead><tr><th>Date</th><th>Client</th><th>Invoice</th><th>Method</th><th>Reference</th><th>Tax deducted</th><th>Bank charges</th><th>Amount</th></tr></thead><tbody>{visible.map((payment) => { const invoice = invoiceById.get(payment.invoice_id)!; const client = clientById.get(invoice.client_id); const currency = safeCurrency(payment.currency); return <tr key={payment.id}><td>{payment.payment_date}</td><td>{client?.client_name ?? "Client"}</td><td>{invoice.invoice_number}</td><td>{payment.payment_method.replaceAll("_", " ")}</td><td>{payment.reference_number || payment.notes || "—"}</td><td>{formatMoney(moneyFromDecimal(payment.tax_deducted_amount, currency))}</td><td>{formatMoney(moneyFromDecimal(payment.bank_charges, currency))}</td><td><strong>{formatMoney(moneyFromDecimal(payment.amount, currency))}</strong></td></tr> })}</tbody></table></div>}</section>
  </main>
}

function summarize(payments: Payment[]) {
  const amount = { UGX: [] as Payment[], USD: [] as Payment[] }
  for (const payment of payments) if (payment.currency === "UGX" || payment.currency === "USD") amount[payment.currency].push(payment)
  return {
    UGX: sumFields(amount.UGX, "UGX"),
    USD: sumFields(amount.USD, "USD"),
  }
}

function sumFields(payments: Payment[], currency: BusinessCurrency) {
  return {
    amount: sumMoney(payments.map((payment) => moneyFromDecimal(payment.amount, currency)), currency),
    tax: sumMoney(payments.map((payment) => moneyFromDecimal(payment.tax_deducted_amount, currency)), currency),
    charges: sumMoney(payments.map((payment) => moneyFromDecimal(payment.bank_charges, currency)), currency),
  }
}

function safeCurrency(value: string): BusinessCurrency { return isBusinessCurrency(value) ? value : "UGX" }
