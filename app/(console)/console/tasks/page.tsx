import type { Metadata } from "next"
import { TaskBoard } from "@/components/business/tasks/task-board"

export const metadata: Metadata = {
  title: "Tasks — Studio Console",
  robots: { index: false, follow: false },
}

export default function TasksPage() {
  return <TaskBoard />
}
