import type { Metadata } from "next"
import { DocumentWorkspace } from "@/components/business/documents/document-workspace"

export const metadata: Metadata = {
  title: "Documents — Studio Console",
  robots: { index: false, follow: false },
}

export default function DocumentsPage() {
  return <DocumentWorkspace />
}
