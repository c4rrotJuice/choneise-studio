"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/Card"
import { Button } from "@/components/ui/Button"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import styles from "@/components/console/console.module.css"
import type { Database } from "@/supabase/types/database"

type Task = Database["public"]["Tables"]["business_tasks"]["Row"]

type Summary = {
  clients: number
  projects: number
  openTasks: number
  proposals: number
  invoices: number
  overdueTasks: Task[]
}

const emptySummary: Summary = {
  clients: 0,
  projects: 0,
  openTasks: 0,
  proposals: 0,
  invoices: 0,
  overdueTasks: [],
}

export function BusinessDashboard() {
  const { supabase, workspaceId, loading: workspaceLoading, error: workspaceError } = useBusinessWorkspace()
  const [summary, setSummary] = useState<Summary>(emptySummary)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const [clients, projects, tasks, proposals, invoices] = await Promise.all([
        supabase.from("business_clients").select("id", { count: "exact", head: true }).eq("workspace_id", id).eq("status", "active"),
        supabase.from("business_projects").select("id", { count: "exact", head: true }).eq("workspace_id", id).in("status", ["planning", "active", "on_hold"]),
        supabase.from("business_tasks").select("*").eq("workspace_id", id).neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }),
        supabase.from("business_proposals").select("id", { count: "exact", head: true }).eq("workspace_id", id).in("status", ["sent", "changes_requested"]),
        supabase.from("business_invoices").select("id", { count: "exact", head: true }).eq("workspace_id", id).in("status", ["sent", "partial"]),
      ])
      const failure = clients.error ?? projects.error ?? tasks.error ?? proposals.error ?? invoices.error
      if (failure) throw failure
      const today = new Date().toISOString().slice(0, 10)
      const openTasks = tasks.data ?? []
      setSummary({
        clients: clients.count ?? 0,
        projects: projects.count ?? 0,
        openTasks: openTasks.length,
        proposals: proposals.count ?? 0,
        invoices: invoices.count ?? 0,
        overdueTasks: openTasks.filter((task) => task.due_date && task.due_date < today).slice(0, 5),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the business overview.")
    } finally {
      setLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    if (workspaceId) void load(workspaceId)
  }, [load, workspaceId])

  const cards = useMemo(() => [
    { label: "Active clients", value: summary.clients, href: "/console/clients" },
    { label: "Client projects", value: summary.projects, href: "/console/projects?view=client" },
    { label: "Open tasks", value: summary.openTasks, href: "/console/tasks" },
    { label: "Proposals awaiting action", value: summary.proposals, href: "/console/proposals" },
    { label: "Unpaid invoices", value: summary.invoices, href: "/console/invoices" },
  ], [summary])

  return (
    <section aria-labelledby="business-overview-title" className={styles.activitySection}>
      <h2 id="business-overview-title" className={styles.activitySectionTitle}>Business overview</h2>
      {workspaceError || error ? <p role="alert">{workspaceError ?? error}</p> : null}
      <div className={styles.dashboardGrid}>
        {cards.map((card) => (
          <Card key={card.label} padding="editorial" className={styles.dashboardCard}>
            <p className={styles.dashboardCardLabel}>{card.label}</p>
            <p className={styles.dashboardCardValue}>{workspaceLoading || loading ? "…" : card.value}</p>
          <Button as={Link} href={card.href} variant="quiet" size="standard">Open</Button>
          </Card>
        ))}
      </div>
      <section aria-labelledby="overdue-tasks-title" className={styles.activitySection}>
        <h3 id="overdue-tasks-title" className={styles.activitySectionTitle}>Overdue tasks</h3>
        {summary.overdueTasks.length ? (
          <ul>
            {summary.overdueTasks.map((task) => <li key={task.id}>{task.title} · due {task.due_date}</li>)}
          </ul>
        ) : <p className={styles.activityPlaceholder}>{loading ? "Loading task activity…" : "No overdue tasks."}</p>}
      </section>
    </section>
  )
}
