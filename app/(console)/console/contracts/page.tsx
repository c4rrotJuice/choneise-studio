import type { Metadata } from "next"
import { ContractWorkspace } from "@/components/business/contracts/contract-workspace"

export const metadata: Metadata = {
  title: "Contracts — Studio Console",
  robots: { index: false, follow: false },
}

export default function ContractsPage() {
  return <ContractWorkspace />
}
