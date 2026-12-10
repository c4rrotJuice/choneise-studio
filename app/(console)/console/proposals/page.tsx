import type { Metadata } from "next"
import { ProposalWorkspace } from "@/components/business/proposals/proposal-workspace"

export const metadata: Metadata = {
  title: "Proposals — Studio Console",
  robots: { index: false, follow: false },
}

export default function ProposalsPage() {
  return <ProposalWorkspace />
}
