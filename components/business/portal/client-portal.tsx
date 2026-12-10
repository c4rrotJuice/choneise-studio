"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { createAuthClient } from "@/lib/auth/client"
import { hashPortalToken } from "@/lib/business/portal-token"
import { formatMoney, isBusinessCurrency, moneyFromDecimal, type BusinessCurrency } from "@/lib/finance/currency"
import type { JSONContent } from "@tiptap/core"
import styles from "./client-portal.module.css"

type ProposalPortalData = {
  id: string
  title: string
  content: JSONContent
  currency: string
  status: string
  valid_until: string | null
  client_name: string
  items: Array<{ description: string; quantity: string; unit_price: string; tax_rate: string; line_subtotal: string; tax_amount: string; line_total: string }>
  responses: Array<{ response_type: string; author_name: string; message: string; created_at: string }>
}
type ContractPortalData = {
  id: string
  title: string
  contract_type: string
  content: JSONContent
  currency: string
  status: string
  start_date: string | null
  end_date: string | null
  client_name: string
  signed_at: string | null
  signature: null | { signer_name: string; signer_email: string; signature_data: string; signed_at: string }
}
type InvoicePortalData = {
  id: string
  invoice_number: string
  status: string
  currency: string
  issued_date: string
  due_date: string | null
  payment_terms: string
  notes: string
  client_name: string
  subtotal: string
  tax_total: string
  total_amount: string
  amount_paid: string
  balance: string
  payment_instructions: string
  items: Array<{ description: string; quantity: string; unit_price: string; tax_rate: string; line_total: string }>
  payments: Array<{ amount: string; payment_date: string; payment_method: string; reference_number: string | null }>
}
type ProjectPortalData = {
  id: string
  name: string
  description: string
  status: string
  start_date: string | null
  due_date: string | null
  milestones: Array<{ title: string; description: string; status: string; due_date: string | null }>
  task_progress: { completed: number; total: number }
  comments: Array<{ id: string; comment_type: string; author_name: string; message: string; status: string; studio_response: string | null; responded_at: string | null; created_at: string }>
}

type PortalKind = "proposal" | "contract" | "invoice" | "project"

export function ClientPortal() {
  const searchParams = useSearchParams()
  const supabase = useMemo(() => createAuthClient(), [])
  const proposalToken = searchParams.get("proposal")
  const contractToken = searchParams.get("contract")
  const invoiceToken = searchParams.get("invoice")
  const projectToken = searchParams.get("project")
  const kind: PortalKind | null = proposalToken ? "proposal" : contractToken ? "contract" : invoiceToken ? "invoice" : projectToken ? "project" : null
  const token = proposalToken ?? contractToken ?? invoiceToken ?? projectToken
  const [document, setDocument] = useState<ProposalPortalData | ContractPortalData | InvoicePortalData | ProjectPortalData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    setDocument(null)
    if (!kind || !token || token.length !== 64) {
      setError("This client link is incomplete or invalid.")
      setLoading(false)
      return
    }
    try {
      const tokenHash = await hashPortalToken(token)
      const rpcName = ({
        proposal: "business_portal_proposal",
        contract: "business_portal_contract",
        invoice: "business_portal_invoice",
        project: "business_portal_project",
      } as const)[kind]
      const { data, error: portalError } = await supabase.rpc(rpcName, { _token_hash: tokenHash })
      if (portalError) throw portalError
      if (!data) throw new Error("This link has expired, been revoked or is no longer available.")
      setDocument(data as unknown as ProposalPortalData | ContractPortalData | InvoicePortalData | ProjectPortalData)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open this client document.")
    } finally {
      setLoading(false)
    }
  }, [kind, supabase, token])

  useEffect(() => { void load() }, [load])

  if (loading) return <main className={styles.portal}><Card padding="editorial"><p>Opening your document…</p></Card></main>
  if (error || !document || !kind || !token) return <main className={styles.portal}><Card padding="editorial" className={styles.message}><h1>Document unavailable</h1><p>{error ?? "This link is not valid."}</p></Card></main>

  return <main className={styles.portal}>
    <header className={styles.brand}><span>CHONEISE STUDIO</span><p>Secure client document</p></header>
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {kind === "proposal" && <ProposalView data={document as ProposalPortalData} token={token} supabase={supabase} onUpdated={() => { setNotice("Your response was submitted."); void load() }} onError={setError} />}
    {kind === "contract" && <ContractView data={document as ContractPortalData} token={token} supabase={supabase} onSigned={() => { setNotice("Your signature has been recorded."); void load() }} onError={setError} />}
    {kind === "invoice" && <InvoiceView data={document as InvoicePortalData} />}
    {kind === "project" && <ProjectView data={document as ProjectPortalData} token={token} supabase={supabase} onUpdated={() => { setNotice("Your feedback was submitted."); void load() }} onError={setError} />}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <footer className={styles.footer}>This private link grants access to this document only.</footer>
  </main>
}

function ProposalView({ data, token, supabase, onUpdated, onError }: {
  data: ProposalPortalData
  token: string
  supabase: ReturnType<typeof createAuthClient>
  onUpdated: () => void
  onError: (message: string | null) => void
}) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)
  const currency = businessCurrency(data.currency)

  async function respond(responseType: string, responseMessage: string) {
    setSaving(true)
    onError(null)
    try {
      if (!name.trim()) throw new Error("Enter your name to continue.")
      const tokenHash = await hashPortalToken(token)
      const { error } = await supabase.rpc("business_portal_respond_to_proposal", {
        _token_hash: tokenHash,
        _response_type: responseType,
        _author_name: name.trim(),
        _author_email: email.trim(),
        _message: responseMessage,
      })
      if (error) throw error
      setMessage("")
      onUpdated()
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Could not submit your response.")
    } finally {
      setSaving(false)
    }
  }

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void respond("comment", message.trim())
  }

  return <Card padding="editorial" className={styles.document}>
    <p className={styles.eyebrow}>Proposal for {data.client_name}</p>
    <h1>{data.title}</h1>
    <p className={styles.meta}>{data.currency}{data.valid_until ? ` · Valid until ${data.valid_until}` : ""} · {label(data.status)}</p>
    <div className={styles.richContent}><RichContent content={data.content} /></div>
    <section className={styles.section}><h2>Price breakdown</h2>
      {data.items.length === 0 ? <p>No pricing items.</p> : <ul className={styles.items}>{data.items.map((item, index) => <li key={`${item.description}-${index}`}><div><strong>{item.description}</strong><span>{item.quantity} × {formatMoney(moneyFromDecimal(item.unit_price, currency))} · tax {item.tax_rate}%</span></div><strong>{formatMoney(moneyFromDecimal(item.line_total, currency))}</strong></li>)}</ul>}
      {data.items.length > 0 && <p className={styles.total}><span>Total</span><strong>{formatMoney(data.items.reduce((sum, item) => ({ currency, minorUnits: sum.minorUnits + moneyFromDecimal(item.line_total, currency).minorUnits }), { currency, minorUnits: BigInt(0) }))}</strong></p>}
    </section>
    <section className={styles.section}><h2>Your response</h2>
      {data.responses.map((response, index) => <div className={styles.response} key={`${response.created_at}-${index}`}><strong>{label(response.response_type)} · {response.author_name}</strong><time>{new Date(response.created_at).toLocaleString()}</time><p>{response.message || "Decision recorded."}</p></div>)}
      {data.status === "sent" || data.status === "changes_requested" ? <form className={styles.responseForm} onSubmit={submitComment}>
        <div className={styles.formGrid}><label>Name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label></div>
        <label>Comment or change request<textarea rows={4} value={message} onChange={(event) => setMessage(event.target.value)} /></label>
        <div className={styles.actions}><Button variant="primary" disabled={saving} onClick={() => void respond("approved", "Approved")}>Approve proposal</Button><Button disabled={saving || !message.trim()} onClick={() => void respond("change_request", message.trim())}>Request changes</Button><Button disabled={saving || !message.trim()} type="submit">Send comment</Button></div>
      </form> : <p className={styles.closed}>This proposal is {label(data.status)} and is no longer accepting responses.</p>}
    </section>
  </Card>
}

function ContractView({ data, token, supabase, onSigned, onError }: {
  data: ContractPortalData
  token: string
  supabase: ReturnType<typeof createAuthClient>
  onSigned: () => void
  onError: (message: string | null) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const hasInk = useRef(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [acknowledged, setAcknowledged] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    canvas.width = Math.max(1, Math.round(rect.width * ratio))
    canvas.height = Math.max(1, Math.round(rect.height * ratio))
    const context = canvas.getContext("2d")
    if (context) {
      context.scale(ratio, ratio)
      context.lineWidth = 2.2
      context.lineCap = "round"
      context.lineJoin = "round"
      context.strokeStyle = "#1b201c"
    }
  }, [])

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d")
    if (!context) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = true
    hasInk.current = true
    const { x, y } = point(event)
    context.beginPath()
    context.moveTo(x, y)
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const context = event.currentTarget.getContext("2d")
    if (!context) return
    const { x, y } = point(event)
    context.lineTo(x, y)
    context.stroke()
  }

  function finishDrawing() { drawing.current = false }

  function clearSignature() {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height)
    hasInk.current = false
  }

  async function signContract() {
    setSaving(true)
    onError(null)
    try {
      if (!name.trim() || !email.trim()) throw new Error("Enter your name and email before signing.")
      if (!hasInk.current || !canvasRef.current) throw new Error("Draw your signature in the box first.")
      if (!acknowledged) throw new Error("Confirm that you agree to the contract terms.")
      const signatureData = canvasRef.current.toDataURL("image/png")
      const hash = await hashPortalToken(signatureData)
      const tokenHash = await hashPortalToken(token)
      const { error } = await supabase.rpc("business_portal_sign_contract", {
        _token_hash: tokenHash,
        _signer_name: name.trim(),
        _signer_email: email.trim(),
        _signature_data: signatureData,
        _signature_hash: hash,
        _terms_acknowledged: true,
      })
      if (error) throw error
      onSigned()
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Could not record your signature.")
    } finally {
      setSaving(false)
    }
  }

  return <Card padding="editorial" className={styles.document}>
    <p className={styles.eyebrow}>Contract for {data.client_name}</p>
    <h1>{data.title}</h1>
    <p className={styles.meta}>{data.currency} · {label(data.contract_type)}{data.start_date ? ` · Starts ${data.start_date}` : ""}{data.end_date ? ` · Ends ${data.end_date}` : ""}</p>
    <div className={styles.richContent}><RichContent content={data.content} /></div>
    {data.signature ? <section className={styles.signed}><h2>Signed agreement</h2><p>{data.signature.signer_name} · {data.signature.signer_email}</p><time>{new Date(data.signature.signed_at).toLocaleString()}</time><img src={data.signature.signature_data} alt={`Signature of ${data.signature.signer_name}`} /></section> : data.status === "sent" ? <section className={styles.section}><h2>Sign this agreement</h2><p>Review the complete terms above, then sign below to accept this contract.</p>
      <div className={styles.formGrid}><label>Name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label></div>
      <label className={styles.signatureLabel}>Draw your signature<canvas ref={canvasRef} onPointerDown={startDrawing} onPointerMove={draw} onPointerUp={finishDrawing} onPointerCancel={finishDrawing} aria-label="Signature drawing area" /><Button size="compact" onClick={clearSignature}>Clear signature</Button></label>
      <label className={styles.acknowledge}><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I have read and agree to the terms of this contract. I intend my electronic signature to be legally binding.</span></label>
      <Button variant="primary" disabled={saving} onClick={() => void signContract()}>{saving ? "Signing…" : "Sign contract"}</Button>
    </section> : <p className={styles.closed}>This contract is {label(data.status)} and is not accepting signatures.</p>}
  </Card>
}

function InvoiceView({ data }: { data: InvoicePortalData }) {
  const currency = businessCurrency(data.currency)
  return <Card padding="editorial" className={styles.document}>
    <p className={styles.eyebrow}>Invoice for {data.client_name}</p>
    <h1>Invoice {data.invoice_number}</h1>
    <p className={styles.meta}>{data.currency} · Issued {data.issued_date}{data.due_date ? ` · Due ${data.due_date}` : ""} · {label(data.status)}</p>
    {data.notes && <p className={styles.invoiceNotes}>{data.notes}</p>}
    <section className={styles.section}><h2>Items</h2><ul className={styles.items}>{data.items.map((item, index) => <li key={`${item.description}-${index}`}><div><strong>{item.description}</strong><span>{item.quantity} × {formatMoney(moneyFromDecimal(item.unit_price, currency))} · tax {item.tax_rate}%</span></div><strong>{formatMoney(moneyFromDecimal(item.line_total, currency))}</strong></li>)}</ul>
      <dl className={styles.amounts}><div><dt>Subtotal</dt><dd>{formatMoney(moneyFromDecimal(data.subtotal, currency))}</dd></div><div><dt>Tax</dt><dd>{formatMoney(moneyFromDecimal(data.tax_total, currency))}</dd></div><div><dt>Total</dt><dd>{formatMoney(moneyFromDecimal(data.total_amount, currency))}</dd></div><div><dt>Paid</dt><dd>{formatMoney(moneyFromDecimal(data.amount_paid, currency))}</dd></div><div className={styles.balance}><dt>Balance</dt><dd>{formatMoney(moneyFromDecimal(data.balance, currency))}</dd></div></dl>
    </section>
    <section className={styles.section}><h2>Payments</h2>{data.payments.length ? <ul className={styles.items}>{data.payments.map((payment, index) => <li key={`${payment.payment_date}-${index}`}><div><strong>{new Date(payment.payment_date).toLocaleDateString()}</strong><span>{label(payment.payment_method)}{payment.reference_number ? ` · ${payment.reference_number}` : ""}</span></div><strong>{formatMoney(moneyFromDecimal(payment.amount, currency))}</strong></li>)}</ul> : <p>No payments recorded.</p>}
      {moneyFromDecimal(data.balance, currency).minorUnits > BigInt(0) && data.payment_instructions && <p className={styles.instructions}>{data.payment_instructions}</p>}
    </section>
  </Card>
}

function ProjectView({ data, token, supabase, onUpdated, onError }: {
  data: ProjectPortalData
  token: string
  supabase: ReturnType<typeof createAuthClient>
  onUpdated: () => void
  onError: (message: string | null) => void
}) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [commentType, setCommentType] = useState<"comment" | "change_request">("comment")
  const [saving, setSaving] = useState(false)
  const progress = data.task_progress.total > 0
    ? Math.round(data.task_progress.completed * 100 / data.task_progress.total)
    : 0

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    onError(null)
    try {
      const tokenHash = await hashPortalToken(token)
      const { error: submitError } = await supabase.rpc("business_portal_project_comment", {
        _token_hash: tokenHash,
        _author_name: name.trim(),
        _author_email: email.trim(),
        _comment_type: commentType,
        _message: message.trim(),
      })
      if (submitError) throw submitError
      setMessage("")
      onUpdated()
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Could not submit your project feedback.")
    } finally {
      setSaving(false)
    }
  }

  return <Card padding="editorial" className={styles.document}>
    <p className={styles.eyebrow}>Client project update</p>
    <h1>{data.name}</h1>
    <p className={styles.meta}>{label(data.status)}{data.start_date ? ` · Started ${data.start_date}` : ""}{data.due_date ? ` · Due ${data.due_date}` : ""}</p>
    {data.description && <p className={styles.invoiceNotes}>{data.description}</p>}
    <section className={styles.section}>
      <h2>Project progress</h2>
      <p>{data.task_progress.completed} of {data.task_progress.total} tasks complete · {progress}%</p>
      {data.milestones.length === 0 ? <p>No milestones have been shared.</p> : <ul className={styles.items}>{data.milestones.map((milestone, index) => <li key={`${milestone.title}-${index}`}><div><strong>{milestone.title}</strong><span>{milestone.description || (milestone.due_date ? `Due ${milestone.due_date}` : "No description")}</span></div><strong>{label(milestone.status)}</strong></li>)}</ul>}
    </section>
    <section className={styles.section}>
      <h2>Comments and change requests</h2>
      {data.comments.length === 0 ? <p>No project feedback yet.</p> : data.comments.map((comment) => <article className={styles.response} key={comment.id}>
        <strong>{label(comment.comment_type)} · {comment.author_name}</strong>
        <time>{new Date(comment.created_at).toLocaleString()} · {label(comment.status)}</time>
        <p>{comment.message}</p>
        {comment.studio_response && <div className={styles.studioReply}><strong>Studio reply</strong><p>{comment.studio_response}</p>{comment.responded_at && <time>{new Date(comment.responded_at).toLocaleString()}</time>}</div>}
      </article>)}
      <form className={styles.responseForm} onSubmit={submitFeedback}>
        <div className={styles.formGrid}>
          <label>Name<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email<input required type="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        </div>
        <label>Feedback type<select value={commentType} onChange={(event) => setCommentType(event.target.value as typeof commentType)}><option value="comment">Comment</option><option value="change_request">Change request</option></select></label>
        <label>Your message<textarea required minLength={1} maxLength={12000} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} /></label>
        <div className={styles.actions}><Button type="submit" variant="primary" disabled={saving || !message.trim()}>{saving ? "Sending…" : "Send feedback"}</Button></div>
      </form>
    </section>
  </Card>
}

function RichContent({ content }: { content: JSONContent }) {
  return <>{renderContent(content)}</>
}

function renderContent(node: JSONContent, key = "root"): ReactNode {
  if (node.type === "text") {
    let child: ReactNode = node.text ?? ""
    for (const mark of node.marks ?? []) {
      if (mark.type === "bold") child = <strong key={`${key}-bold`}>{child}</strong>
      else if (mark.type === "italic") child = <em key={`${key}-italic`}>{child}</em>
      else if (mark.type === "underline") child = <u key={`${key}-underline`}>{child}</u>
      else if (mark.type === "strike") child = <s key={`${key}-strike`}>{child}</s>
      else if (mark.type === "code") child = <code key={`${key}-code`}>{child}</code>
    }
    return child
  }
  const children = (node.content ?? []).map((child, index) => <span key={`${key}-${index}`}>{renderContent(child, `${key}-${index}`)}</span>)
  switch (node.type) {
    case "doc": return <>{children}</>
    case "paragraph": return <p>{children.length ? children : <br />}</p>
    case "heading": {
      const level = Math.min(3, Math.max(2, Number(node.attrs?.level ?? 2)))
      return level === 3 ? <h3>{children}</h3> : <h2>{children}</h2>
    }
    case "bulletList": return <ul>{children}</ul>
    case "orderedList": return <ol>{children}</ol>
    case "listItem": return <li>{children}</li>
    case "blockquote": return <blockquote>{children}</blockquote>
    case "hardBreak": return <br />
    case "horizontalRule": return <hr />
    default: return <>{children}</>
  }
}

function businessCurrency(value: string): BusinessCurrency {
  return isBusinessCurrency(value) ? value : "UGX"
}

function label(value: string) { return value.replaceAll("_", " ") }
