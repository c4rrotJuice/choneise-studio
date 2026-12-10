"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import type { Database } from "@/supabase/types/database"
import styles from "./timesheet-workspace.module.css"

type Entry = Database["public"]["Tables"]["business_time_entries"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Task = Database["public"]["Tables"]["business_tasks"]["Row"]

const today = () => new Date().toISOString().slice(0, 10)
const blankTimer = { project_id: "", task_id: "", description: "", billable: true }
const blankManual = { project_id: "", task_id: "", description: "", entry_date: today(), hours: "", minutes: "", billable: true }
const MAX_SECONDS = 7 * 24 * 60 * 60

export function TimesheetWorkspace() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [entries, setEntries] = useState<Entry[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [canCreate, setCanCreate] = useState(false)
  const [canUpdate, setCanUpdate] = useState(false)
  const [canDelete, setCanDelete] = useState(false)
  const [timerForm, setTimerForm] = useState(blankTimer)
  const [manualForm, setManualForm] = useState(blankManual)
  const [showManual, setShowManual] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [createPermission, updatePermission, deletePermission, entryResult, projectResult, taskResult] = await Promise.all([
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "timesheets", _action: "create" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "timesheets", _action: "update" }),
      supabase.rpc("business_has_permission", { _workspace_id: id, _module: "timesheets", _action: "delete" }),
      supabase.from("business_time_entries").select("*").eq("workspace_id", id).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(300),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
      supabase.from("business_tasks").select("*").eq("workspace_id", id).order("created_at", { ascending: false }),
    ])
    for (const result of [createPermission, updatePermission, deletePermission, entryResult, projectResult, taskResult]) if (result.error) throw result.error
    setCanCreate(Boolean(createPermission.data))
    setCanUpdate(Boolean(updatePermission.data))
    setCanDelete(Boolean(deletePermission.data))
    setEntries(entryResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setTasks(taskResult.data ?? [])
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load timesheets."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const projectById = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects])
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks])
  const running = entries.filter((entry) => entry.started_at && !entry.ended_at)
  const totalSeconds = entries.filter((entry) => entry.ended_at).reduce((sum, entry) => sum + entry.duration_seconds, 0)
  const billableSeconds = entries.filter((entry) => entry.ended_at && entry.billable).reduce((sum, entry) => sum + entry.duration_seconds, 0)
  const selectableTasks = (projectId: string) => tasks.filter((task) => task.project_id === projectId)

  async function startTimer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId || running.length || !canCreate || !canUpdate) return
    setSaving(true)
    setError(null)
    setNotice(null)
    const started = new Date().toISOString()
    try {
      const { error: insertError } = await supabase.from("business_time_entries").insert({
        workspace_id: workspaceId,
        project_id: timerForm.project_id || null,
        task_id: timerForm.task_id || null,
        description: timerForm.description.trim(),
        started_at: started,
        ended_at: null,
        duration_seconds: 1,
        entry_date: started.slice(0, 10),
        billable: timerForm.billable,
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setNotice("Timer started.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the timer.")
    } finally {
      setSaving(false)
    }
  }

  async function stopTimer(entry: Entry) {
    if (!entry.started_at || !workspaceId) return
    setSaving(true)
    setError(null)
    try {
      const startedMs = Date.parse(entry.started_at)
      const actualSeconds = Math.max(1, Math.floor((now - startedMs) / 1000))
      const capped = actualSeconds > MAX_SECONDS
      const duration = Math.min(actualSeconds, MAX_SECONDS)
      const endedAt = capped ? new Date(startedMs + MAX_SECONDS * 1000).toISOString() : new Date(now).toISOString()
      const { error: updateError } = await supabase.from("business_time_entries")
        .update({ ended_at: endedAt, duration_seconds: duration })
        .eq("workspace_id", entry.workspace_id).eq("id", entry.id)
      if (updateError) throw updateError
      await load(workspaceId)
      setNotice(capped ? "Timer saved at the 7-day maximum." : "Timer stopped and saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not stop the timer.")
    } finally {
      setSaving(false)
    }
  }

  async function saveManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const hours = parseWhole(manualForm.hours || "0", "Hours")
      const minutes = parseWhole(manualForm.minutes || "0", "Minutes")
      if (minutes > 59 || hours * 3600 + minutes * 60 < 1) throw new Error("Enter a duration greater than zero; minutes must be under 60.")
      const duration = hours * 3600 + minutes * 60
      if (duration > MAX_SECONDS) throw new Error("A time entry cannot exceed 7 days.")
      const { error: insertError } = await supabase.from("business_time_entries").insert({
        workspace_id: workspaceId,
        project_id: manualForm.project_id || null,
        task_id: manualForm.task_id || null,
        description: manualForm.description.trim(),
        duration_seconds: duration,
        entry_date: manualForm.entry_date,
        billable: manualForm.billable,
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setManualForm({ ...blankManual, entry_date: today() })
      setShowManual(false)
      setNotice("Manual time entry saved.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the time entry.")
    } finally {
      setSaving(false)
    }
  }

  async function deleteEntry(entry: Entry) {
    setSaving(true)
    setError(null)
    try {
      const { error: deleteError } = await supabase.from("business_time_entries").delete().eq("workspace_id", entry.workspace_id).eq("id", entry.id)
      if (deleteError) throw deleteError
      if (workspaceId) await load(workspaceId)
      setNotice("Time entry deleted.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the time entry.")
    } finally {
      setSaving(false)
    }
  }

  function exportCsv() {
    const rows = [["date", "project", "task", "description", "duration_seconds", "billable"], ...entries.filter((entry) => entry.ended_at).map((entry) => [entry.entry_date, projectById.get(entry.project_id ?? "")?.name ?? "", taskById.get(entry.task_id ?? "")?.title ?? "", entry.description, String(entry.duration_seconds), String(entry.billable)])]
    const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `timesheets-${today()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return <main className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Client delivery</p><h1>Timesheets</h1><p>Track project and task time with a persistent timer or add a manual entry.</p></div>{workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}</header>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    <div className={styles.summary}><Card padding="compact"><span>Logged time</span><strong>{formatDuration(totalSeconds)}</strong></Card><Card padding="compact"><span>Billable time</span><strong>{formatDuration(billableSeconds)}</strong></Card></div>
    {canCreate && <Card padding="standard" className={styles.timerCard}><form className={styles.form} onSubmit={startTimer}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Live timer</p><h2>Start tracking</h2></div>{running.length > 0 && <span className={styles.runningTag}>Timer running</span>}</div><div className={styles.formGrid}><label className={styles.field}>Project<select value={timerForm.project_id} onChange={(event) => setTimerForm({ ...timerForm, project_id: event.target.value, task_id: "" })}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={styles.field}>Task<select disabled={!timerForm.project_id} value={timerForm.task_id} onChange={(event) => setTimerForm({ ...timerForm, task_id: event.target.value })}><option value="">No task</option>{selectableTasks(timerForm.project_id).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label><label className={`${styles.field} ${styles.descriptionField}`}>What are you working on?<input maxLength={500} value={timerForm.description} onChange={(event) => setTimerForm({ ...timerForm, description: event.target.value })} /></label><label className={styles.checkbox}><input type="checkbox" checked={timerForm.billable} onChange={(event) => setTimerForm({ ...timerForm, billable: event.target.checked })} /> Billable</label></div><Button variant="primary" type="submit" disabled={saving || running.length > 0 || !canUpdate}>{running.length ? "Timer already running" : saving ? "Starting…" : "Start timer"}</Button></form>
      {running.map((entry) => <div key={entry.id} className={styles.runningEntry}><div><strong>{formatDuration(elapsed(entry, now))}</strong><span>{entry.description || "Time tracking"}{entry.project_id ? ` · ${projectById.get(entry.project_id)?.name ?? "Project"}` : ""}{entry.task_id ? ` · ${taskById.get(entry.task_id)?.title ?? "Task"}` : ""}</span></div><Button variant="primary" disabled={saving || !canUpdate} onClick={() => void stopTimer(entry)}>Stop timer</Button></div>)}
    </Card>}
    <section className={styles.entries}><div className={styles.sectionHeading}><div><h2>Time entries</h2><p>{entries.length} recent record{entries.length === 1 ? "" : "s"}</p></div><div className={styles.actions}><Button onClick={exportCsv} disabled={!entries.some((entry) => entry.ended_at)}>Export CSV</Button>{canCreate && <Button variant="primary" onClick={() => setShowManual((value) => !value)}>{showManual ? "Close" : "Add time manually"}</Button>}</div></div>
      {showManual && <Card padding="standard"><form className={styles.form} onSubmit={saveManual}><div className={styles.formGrid}><label className={styles.field}>Date<input required type="date" value={manualForm.entry_date} onChange={(event) => setManualForm({ ...manualForm, entry_date: event.target.value })} /></label><label className={styles.field}>Hours<input type="number" min="0" max="168" value={manualForm.hours} onChange={(event) => setManualForm({ ...manualForm, hours: event.target.value })} /></label><label className={styles.field}>Minutes<input type="number" min="0" max="59" value={manualForm.minutes} onChange={(event) => setManualForm({ ...manualForm, minutes: event.target.value })} /></label><label className={styles.field}>Project<select value={manualForm.project_id} onChange={(event) => setManualForm({ ...manualForm, project_id: event.target.value, task_id: "" })}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className={styles.field}>Task<select disabled={!manualForm.project_id} value={manualForm.task_id} onChange={(event) => setManualForm({ ...manualForm, task_id: event.target.value })}><option value="">No task</option>{selectableTasks(manualForm.project_id).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label><label className={`${styles.field} ${styles.descriptionField}`}>Description<input maxLength={500} value={manualForm.description} onChange={(event) => setManualForm({ ...manualForm, description: event.target.value })} /></label><label className={styles.checkbox}><input type="checkbox" checked={manualForm.billable} onChange={(event) => setManualForm({ ...manualForm, billable: event.target.checked })} /> Billable</label></div><div className={styles.actions}><Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save entry"}</Button><Button onClick={() => setShowManual(false)}>Cancel</Button></div></form></Card>}
      {loading ? <p className={styles.empty}>Loading time entries…</p> : entries.length === 0 ? <Card padding="standard" className={styles.empty}><p>No time logged yet.</p></Card> : <div className={styles.tableWrap}><table><thead><tr><th>Date</th><th>Project / task</th><th>Description</th><th>Duration</th><th>Type</th><th /></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{entry.entry_date}</td><td>{entry.project_id ? projectById.get(entry.project_id)?.name ?? "Project" : "—"}{entry.task_id && <small>{taskById.get(entry.task_id)?.title ?? "Task"}</small>}</td><td>{entry.description || "—"}{entry.started_at && !entry.ended_at && <small className={styles.live}>Running · {formatDuration(elapsed(entry, now))}</small>}</td><td>{entry.ended_at ? formatDuration(entry.duration_seconds) : "In progress"}</td><td>{entry.billable ? "Billable" : "Non-billable"}</td><td>{canDelete && <Button size="compact" disabled={saving} onClick={() => void deleteEntry(entry)}>Delete</Button>}</td></tr>)}</tbody></table></div>}</section>
  </main>
}

function elapsed(entry: Entry, now: number) { if (!entry.started_at) return 0; return Math.min(MAX_SECONDS, Math.max(0, Math.floor((now - Date.parse(entry.started_at)) / 1000))) }
function formatDuration(seconds: number) { const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); const remainder = seconds % 60; return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` }
function parseWhole(value: string, label: string) { if (!/^\d+$/.test(value)) throw new Error(`${label} must be a whole number.`); const parsed = Number(value); if (!Number.isSafeInteger(parsed)) throw new Error(`${label} is too large.`); return parsed }
