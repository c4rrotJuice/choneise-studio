"use client"

import { usePathname } from "next/navigation"

const pageLabels: Record<string, string> = {
  "/console": "Dashboard",
  "/console/clients": "Clients",
  "/console/projects": "Projects",
  "/console/client-projects": "Client Projects",
  "/console/tasks": "Tasks",
  "/console/timesheets": "Timesheets",
  "/console/proposals": "Proposals",
  "/console/contracts": "Contracts",
  "/console/invoices": "Invoices",
  "/console/expenses": "Expenses",
  "/console/payments": "Payments",
  "/console/team": "Team",
  "/console/notes": "Notes",
  "/console/documents": "Documents",
  "/console/notifications": "Notifications",
  "/console/assets": "Assets",
}

export function PageLabel() {
  const pathname = usePathname()
  return <>{pageLabels[pathname] ?? "Console"}</>
}
