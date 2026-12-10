"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export function ClientProjectsRedirect() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/console/projects?view=client")
  }, [router])

  return <p>Opening client projects…</p>
}
