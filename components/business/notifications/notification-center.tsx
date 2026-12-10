"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import type { Database } from "@/supabase/types/database"
import styles from "./notification-center.module.css"

type Notification = Database["public"]["Tables"]["business_notifications"]["Row"]

export function NotificationCenter() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [filter, setFilter] = useState<"all" | "unread">("all")
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [notificationResult, preferenceResult] = await Promise.all([
      supabase.from("business_notifications").select("*").eq("workspace_id", id).order("created_at", { ascending: false }).limit(100),
      supabase.rpc("business_get_email_notifications", { _workspace_id: id }),
    ])
    if (notificationResult.error) throw notificationResult.error
    if (preferenceResult.error) throw preferenceResult.error
    setNotifications(notificationResult.data ?? [])
    setEmailEnabled(preferenceResult.data)
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load notifications."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const unread = notifications.filter((item) => !item.read_at).length
  const visible = useMemo(() => filter === "unread" ? notifications.filter((item) => !item.read_at) : notifications, [filter, notifications])

  async function markRead(notification: Notification) {
    if (notification.read_at || !workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_notifications").update({ read_at: new Date().toISOString() }).eq("workspace_id", workspaceId).eq("id", notification.id)
      if (updateError) throw updateError
      await load(workspaceId)
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not mark this notification as read.") }
    finally { setSaving(false) }
  }

  async function markAllRead() {
    if (!workspaceId || unread === 0) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_notifications").update({ read_at: new Date().toISOString() }).eq("workspace_id", workspaceId).is("read_at", null)
      if (updateError) throw updateError
      await load(workspaceId)
      setNotice("All notifications marked as read.")
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not mark notifications as read.") }
    finally { setSaving(false) }
  }

  async function setEmailPreference(enabled: boolean) {
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const { data, error: preferenceError } = await supabase.rpc("business_set_email_notifications", {
        _workspace_id: workspaceId,
        _enabled: enabled,
      })
      if (preferenceError) throw preferenceError
      setEmailEnabled(Boolean(data))
      setNotice(enabled ? "Email alerts enabled for your account." : "Email alerts disabled for your account.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update email preferences.")
    } finally {
      setSaving(false)
    }
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Workspace</p><h1>Notifications</h1><p>Task assignments, proposal responses, contract signatures, invoice updates and scheduled reminders.</p></div><div className={styles.headerActions}>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}{unread > 0 && <Button disabled={saving} onClick={() => void markAllRead()}>Mark all read</Button>}</div></header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    <Card padding="standard" className={styles.emailSettings}><div><h2>Email alerts</h2><p>Choose whether workspace notifications should also reach your account email. Resend credentials and a verified sender must be configured for delivery.</p></div><label><input type="checkbox" checked={emailEnabled} disabled={saving || loading} onChange={(event) => void setEmailPreference(event.target.checked)} /> Email me about workspace activity</label></Card>
    <div className={styles.toolbar}><div className={styles.filters}><button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All ({notifications.length})</button><button type="button" aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>Unread ({unread})</button></div></div>
    {loading ? <p className={styles.empty}>Loading notifications…</p> : visible.length === 0 ? <Card padding="editorial" className={styles.empty}><h2>You're all caught up</h2><p>New workspace updates will appear here.</p></Card> : <ul className={styles.list}>{visible.map((item) => <li key={item.id} className={item.read_at ? styles.read : styles.unread}><Card padding="standard"><div className={styles.notification}><div className={styles.content}><div className={styles.titleRow}><h2>{item.title}</h2><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></div><p>{item.body}</p><div className={styles.actions}><Link href={item.href} onClick={() => void markRead(item)}>{label(item.href)}</Link>{!item.read_at && <Button size="compact" disabled={saving} onClick={() => void markRead(item)}>Mark read</Button>}</div></div><span className={styles.dot} aria-label={item.read_at ? "Read" : "Unread"} /></div></Card></li>)}</ul>}
  </main>
}

function label(href: string) { return `Open ${href.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ?? "workspace"}` }
