import type { Metadata } from "next"
import { ClientWorkspace } from "@/components/business/clients/client-workspace"

export const metadata: Metadata = {
  title: "Clients — Studio Console",
  robots: { index: false, follow: false },
}

export default function ClientsPage() {
  return <ClientWorkspace />
}
