import type { Metadata } from "next"
import { BusinessProjectsWorkspace } from "@/components/business/projects/business-projects-workspace"

export const metadata: Metadata = {
  title: "Business Projects — Studio Console",
  robots: { index: false, follow: false },
}

export default function BusinessProjectsPage() {
  return <BusinessProjectsWorkspace />
}
