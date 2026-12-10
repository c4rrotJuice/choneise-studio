import type { Metadata } from "next"
import { InvoiceWorkspace } from "@/components/business/invoices/invoice-workspace"

export const metadata: Metadata = {
  title: "Invoices — Studio Console",
  robots: { index: false, follow: false },
}

export default function InvoicesPage() {
  return <InvoiceWorkspace />
}
