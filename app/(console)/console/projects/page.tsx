import type { Metadata } from "next"
import { ProjectsWorkspace } from "@/components/projects/projects-workspace"

export const metadata: Metadata = {
  title: "Projects — Studio Console",
  robots: { index: false, follow: false },
}

export default function ProjectsPage() {
  return <ProjectsWorkspace />
}
