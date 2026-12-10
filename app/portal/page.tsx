import type { Metadata } from "next"
import { Suspense } from "react"
import { ClientPortal } from "@/components/business/portal/client-portal"

export const metadata: Metadata = {
  title: "Client Document — Choneise Studio",
  robots: { index: false, follow: false },
}

export default function PortalPage() {
  return <Suspense fallback={<main><p>Opening document…</p></main>}><ClientPortal /></Suspense>
}
