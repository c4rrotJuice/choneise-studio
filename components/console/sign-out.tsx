"use client"

import { useRouter } from "next/navigation"
import { signOut } from "@/lib/auth/client"
import { Button } from "@/components/ui/Button"
import { useBusinessWorkspace } from "@/components/business/shared/use-business-workspace"

export function ConsoleSignOut() {
  const router = useRouter()
  const { reset } = useBusinessWorkspace()

  async function handleSignOut() {
    await signOut()
    reset()
    router.push("/login")
  }

  return (
    <Button variant="quiet" size="compact" onClick={handleSignOut}>
      Sign out
    </Button>
  )
}
