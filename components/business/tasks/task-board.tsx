"use client"

import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"
import type { Database } from "@/supabase/types/database"
import styles from "./task-board.module.css"

type Task = Database["public"]["Tables"]["business_tasks"]["Row"]
type Project = Database["public"]["Tables"]["business_projects"]["Row"]
type Milestone = Database["public"]["Tables"]["business_milestones"]["Row"]
type TaskStatus = Task["status"]

const columns: { status: TaskStatus; title: string }[] = [
  { status: "todo", title: "To do" },
  { status: "doing", title: "In progress" },
  { status: "blocked", title: "Blocked" },
  { status: "done", title: "Done" },
]

export function TaskBoard() {
  const { supabase, workspaces, workspaceId, selectWorkspace, loading: workspaceLoading, error, setError } = useBusinessWorkspace()
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [projectId, setProjectId] = useState("")
  const [milestoneId, setMilestoneId] = useState("")
  const [priority, setPriority] = useState<Task["priority"]>("normal")
  const [dueDate, setDueDate] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const [taskResult, projectResult, milestoneResult] = await Promise.all([
      supabase.from("business_tasks").select("*").eq("workspace_id", id).order("sort_order").order("created_at", { ascending: false }),
      supabase.from("business_projects").select("*").eq("workspace_id", id).order("name"),
      supabase.from("business_milestones").select("*").eq("workspace_id", id).order("sort_order"),
    ])
    if (taskResult.error) throw taskResult.error
    if (projectResult.error) throw projectResult.error
    if (milestoneResult.error) throw milestoneResult.error
    setTasks(taskResult.data ?? [])
    setProjects(projectResult.data ?? [])
    setMilestones(milestoneResult.data ?? [])
  }, [supabase])

  useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    void load(workspaceId).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load tasks."))
      .finally(() => setLoading(false))
  }, [load, setError, workspaceId])

  const visibleMilestones = useMemo(
    () => milestones.filter((milestone) => milestone.project_id === projectId),
    [milestones, projectId],
  )
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects])
  const milestoneNames = useMemo(() => new Map(milestones.map((milestone) => [milestone.id, milestone.title])), [milestones])

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceId) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const { error: insertError } = await supabase.from("business_tasks").insert({
        workspace_id: workspaceId,
        title: title.trim(),
        description: description.trim(),
        project_id: projectId || null,
        milestone_id: milestoneId || null,
        priority,
        due_date: dueDate || null,
        sort_order: tasks.length,
      })
      if (insertError) throw insertError
      await load(workspaceId)
      setTitle("")
      setDescription("")
      setMilestoneId("")
      setDueDate("")
      setPriority("normal")
      setNotice("Task added to the board.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this task.")
    } finally {
      setSaving(false)
    }
  }

  async function moveTask(task: Task, status: TaskStatus) {
    if (task.status === status) return
    setSaving(true)
    setError(null)
    try {
      const { error: updateError } = await supabase.from("business_tasks")
        .update({ status }).eq("workspace_id", task.workspace_id).eq("id", task.id)
      if (updateError) throw updateError
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status } : item))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move this task.")
      if (workspaceId) await load(workspaceId)
    } finally {
      setSaving(false)
      setDraggedTaskId(null)
    }
  }

  async function deleteTask(task: Task) {
    setSaving(true)
    setError(null)
    try {
      const { error: deleteError } = await supabase.from("business_tasks").delete()
        .eq("workspace_id", task.workspace_id).eq("id", task.id)
      if (deleteError) throw deleteError
      setTasks((current) => current.filter((item) => item.id !== task.id))
      setNotice("Task deleted.")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this task.")
    } finally {
      setSaving(false)
    }
  }

  function dropOnColumn(event: DragEvent<HTMLElement>, status: TaskStatus) {
    event.preventDefault()
    const id = draggedTaskId ?? event.dataTransfer.getData("text/plain")
    const task = tasks.find((item) => item.id === id)
    if (task) void moveTask(task, status)
  }

  if (workspaceLoading) return <p className={styles.empty}>Opening business workspace…</p>

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>Delivery workflow</p><h1>Tasks</h1><p>Organize project work with a Kanban board. Drag cards between columns or change status from each card.</p></div>
        {workspaces.length > 1 && <label className={styles.workspaceSelect}>Workspace<select value={workspaceId ?? ""} onChange={(event) => selectWorkspace(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}
      </header>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}

      <Card padding="standard" className={styles.createCard}>
        <form className={styles.createForm} onSubmit={createTask}>
          <div><p className={styles.eyebrow}>Add work</p><h2>New task</h2></div>
          <div className={styles.formGrid}>
            <label className={styles.field}>Task title<input required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label className={styles.field}>Project<select value={projectId} onChange={(event) => { setProjectId(event.target.value); setMilestoneId("") }}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
            <label className={styles.field}>Milestone<select value={milestoneId} disabled={!projectId} onChange={(event) => setMilestoneId(event.target.value)}><option value="">No milestone</option>{visibleMilestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.title}</option>)}</select></label>
            <label className={styles.field}>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
            <label className={styles.field}>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
            <label className={`${styles.field} ${styles.fullWidth}`}>Description<textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          </div>
          <Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Add task"}</Button>
        </form>
      </Card>

      {loading ? <p className={styles.empty}>Loading tasks…</p> : (
        <div className={styles.board} aria-label="Task Kanban board">
          {columns.map((column) => {
            const columnTasks = tasks.filter((task) => task.status === column.status)
            return <section key={column.status} className={`${styles.column} ${draggedTaskId ? styles.dropTarget : ""}`} aria-label={`${column.title}, ${columnTasks.length} tasks`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropOnColumn(event, column.status)}>
              <header className={styles.columnHeader}><h2>{column.title}</h2><span>{columnTasks.length}</span></header>
              {columnTasks.length === 0 ? <p className={styles.columnEmpty}>Drop a task here</p> : <ul className={styles.taskList}>{columnTasks.map((task) => <li key={task.id}><Card padding="compact" className={styles.taskCard} draggable onDragStart={(event) => { setDraggedTaskId(task.id); event.dataTransfer.setData("text/plain", task.id); event.dataTransfer.effectAllowed = "move" }} onDragEnd={() => setDraggedTaskId(null)}>
                <div className={styles.taskTop}><span className={`${styles.priority} ${styles[`priority_${task.priority}`]}`}>{task.priority}</span><button className={styles.deleteButton} type="button" disabled={saving} onClick={() => void deleteTask(task)} aria-label={`Delete ${task.title}`}>Delete</button></div>
                <h3>{task.title}</h3>
                {task.description && <p className={styles.taskDescription}>{task.description}</p>}
                {task.project_id && <p className={styles.taskMeta}>{projectNames.get(task.project_id)}{task.milestone_id ? ` · ${milestoneNames.get(task.milestone_id)}` : ""}</p>}
                <div className={styles.taskFooter}><span>{task.due_date ? `Due ${task.due_date}` : "No due date"}</span><label className={styles.statusControl}><span className={styles.visuallyHidden}>Task status</span><select value={task.status} disabled={saving} onChange={(event) => void moveTask(task, event.target.value as TaskStatus)}>{columns.map((option) => <option key={option.status} value={option.status}>{option.title}</option>)}</select></label></div>
              </Card></li>)}</ul>}
            </section>
          })}
        </div>
      )}
    </main>
  )
}
