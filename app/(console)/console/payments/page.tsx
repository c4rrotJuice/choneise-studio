import type { Metadata } from "next"
import { PaymentLedger } from "@/components/business/payments/payment-ledger"

export const metadata: Metadata = {
  title: "Payments — Studio Console",
  robots: { index: false, follow: false },
}

export default function PaymentsPage() {
  return <PaymentLedger />
}
