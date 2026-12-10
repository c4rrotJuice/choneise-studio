import type { Metadata } from "next"
import { TimesheetWorkspace } from "@/components/business/timesheets/timesheet-workspace"

export const metadata: Metadata = {
  title: "Timesheets — Studio Console",
  robots: { index: false, follow: false },
}

export default function TimesheetsPage() {
  return <TimesheetWorkspace />
}
