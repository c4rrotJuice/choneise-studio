import type { Metadata } from "next"
import { NotificationCenter } from "@/components/business/notifications/notification-center"

export const metadata: Metadata = {
  title: "Notifications — Studio Console",
  robots: { index: false, follow: false },
}

export default function NotificationsPage() {
  return <NotificationCenter />
}
