"use client"

import { useState, type FormEvent } from "react"
import styles from "./project-enquiry-form.module.css"

export function ProjectEnquiryForm() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    try {
      const response = await fetch("/api/business/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      const result = await response.json().catch(() => ({})) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? "Your enquiry could not be sent.")
      setSent(true)
      form.reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your enquiry could not be sent. Email hello@choneise.com instead.")
    } finally {
      setBusy(false)
    }
  }

  if (sent) return <p role="status" className={styles.success}>Thanks for reaching out. We’ll be in touch soon.</p>

  return <form className={styles.form} onSubmit={submit}>
    <div className={styles.fields}>
      <label>Name<input name="fullName" autoComplete="name" maxLength={160} required /></label>
      <label>Email<input name="email" type="email" autoComplete="email" maxLength={320} required /></label>
      <label>Company <span>(optional)</span><input name="company" autoComplete="organization" maxLength={160} /></label>
      <label className={styles.message}>What are you working on?<textarea name="message" rows={4} minLength={10} maxLength={5000} required /></label>
      <label className={styles.trap} aria-hidden="true" tabIndex={-1}>Website<input name="website" autoComplete="off" tabIndex={-1} /></label>
    </div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <button type="submit" className={styles.submit} disabled={busy}>{busy ? "Sending…" : "Send project enquiry"}<span aria-hidden="true">↗</span></button>
  </form>
}
