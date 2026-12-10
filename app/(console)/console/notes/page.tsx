import type { Metadata } from "next"
import { NotesWorkspace } from "@/components/business/notes/notes-workspace"

export const metadata: Metadata = {
  title: "Notes — Studio Console",
  robots: { index: false, follow: false },
}

export default function NotesPage() {
  return <NotesWorkspace />
}
