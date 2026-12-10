"use client"

import { useEffect, useState } from "react"
import { BusinessProjectsWorkspace } from "@/components/business/projects/business-projects-workspace"
import { ProjectEditor } from "@/components/projects/project-editor"
import styles from "./projects-workspace.module.css"

type ProjectView = "studio" | "client"

export function ProjectsWorkspace() {
  const [activeView, setActiveView] = useState<ProjectView>("studio")
  const [visitedViews, setVisitedViews] = useState<Record<ProjectView, boolean>>({
    studio: true,
    client: false,
  })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const initialView: ProjectView = new URLSearchParams(window.location.search).get("view") === "client"
      ? "client"
      : "studio"
    setActiveView(initialView)
    setVisitedViews((current) => ({ ...current, [initialView]: true }))
    setReady(true)
  }, [])

  function selectView(view: ProjectView) {
    setActiveView(view)
    setVisitedViews((current) => ({ ...current, [view]: true }))
    window.history.replaceState(null, "", view === "client" ? "/console/projects?view=client" : "/console/projects")
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Projects</h1>
        <p>Manage studio portfolio projects and client delivery work from one place.</p>
      </header>

      <div className={styles.viewSwitch} role="group" aria-label="Project category">
        <button type="button" aria-pressed={activeView === "studio"} onClick={() => selectView("studio")}>
          Studio projects
        </button>
        <button type="button" aria-pressed={activeView === "client"} onClick={() => selectView("client")}>
          Client projects
        </button>
      </div>

      {ready ? (
        <>
          <section className={styles.panel} aria-label="Studio projects" hidden={activeView !== "studio"}>
            {visitedViews.studio && <ProjectEditor />}
          </section>
          <section className={styles.panel} aria-label="Client projects" hidden={activeView !== "client"}>
            {visitedViews.client && <BusinessProjectsWorkspace />}
          </section>
        </>
      ) : (
        <p className={styles.loading}>Opening projects…</p>
      )}
    </div>
  )
}
