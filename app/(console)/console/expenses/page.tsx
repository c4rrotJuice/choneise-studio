import type { Metadata } from "next"
import { ExpenseWorkspace } from "@/components/business/expenses/expense-workspace"

export const metadata: Metadata = {
  title: "Expenses — Studio Console",
  robots: { index: false, follow: false },
}

export default function ExpensesPage() {
  return <ExpenseWorkspace />
}
