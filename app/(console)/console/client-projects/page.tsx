import type { Metadata } from "next"
import { ClientProjectsRedirect } from "@/components/console/client-projects-redirect"

export const metadata: Metadata = {
  title: "Projects — Studio Console",
  robots: { index: false, follow: false },
}

export default function BusinessProjectsPage() {
  return <ClientProjectsRedirect />
}
