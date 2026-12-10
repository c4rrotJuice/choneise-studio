import type { Metadata } from "next"
import { TeamWorkspace } from "@/components/business/team/team-workspace"

export const metadata: Metadata = {
  title: "Team — Studio Console",
  robots: { index: false, follow: false },
}

export default function TeamPage() {
  return <TeamWorkspace />
}
