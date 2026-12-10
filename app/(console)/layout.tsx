import type { Metadata } from "next"
import { ConsoleShell } from "@/components/console/shell"
import { ConsoleWorkspaceInitializer } from "@/components/business/shared/use-business-workspace"

export const metadata: Metadata = {
  title: "Console",
  robots: { index: false, follow: false },
}

export default function ConsoleLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ConsoleWorkspaceInitializer>
      <ConsoleShell>{children}</ConsoleShell>
    </ConsoleWorkspaceInitializer>
  )
}

