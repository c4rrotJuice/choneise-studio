"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { createAuthClient } from "@/lib/auth/client"
import type { Database } from "@/supabase/types/database"

type Workspace = Database["public"]["Tables"]["business_workspaces"]["Row"]

const preferenceKey = "choneise.business-workspace"

export function useBusinessWorkspace() {
  const supabase = useMemo(() => createAuthClient(), [])
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const initialize = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!auth.user) throw new Error("Sign in to manage business records.")

      const { error: invitationError } = await supabase.rpc("business_claim_workspace_invites")
      if (invitationError) throw invitationError

      const [membershipResult, ownedResult] = await Promise.all([
        supabase.from("business_workspace_members")
          .select("workspace_id")
          .eq("user_id", auth.user.id)
          .eq("status", "active"),
        supabase.from("business_workspaces")
          .select("id, name, owner_user_id, default_currency, email_notifications_enabled, created_at, updated_at")
          .eq("owner_user_id", auth.user.id),
      ])
      if (membershipResult.error) throw membershipResult.error
      if (ownedResult.error) throw ownedResult.error

      const ids = Array.from(new Set([
        ...(membershipResult.data ?? []).map((membership) => membership.workspace_id),
        ...(ownedResult.data ?? []).map((workspace) => workspace.id),
      ]))

      let available = ownedResult.data ?? []
      const teamIds = ids.filter((id) => !available.some((workspace) => workspace.id === id))
      if (teamIds.length) {
        const { data, error: teamError } = await supabase
          .from("business_workspaces")
          .select("id, name, owner_user_id, default_currency, email_notifications_enabled, created_at, updated_at")
          .in("id", teamIds)
        if (teamError) throw teamError
        available = [...available, ...(data ?? [])]
      }

      if (!available.length) {
        const { data, error: ensureError } = await supabase.rpc("business_ensure_workspace", {
          _workspace_name: "Choneise Studio",
        })
        if (ensureError) throw ensureError
        if (!data) throw new Error("Could not open a business workspace.")
        const { data: created, error: readError } = await supabase
          .from("business_workspaces")
          .select("id, name, owner_user_id, default_currency, email_notifications_enabled, created_at, updated_at")
          .eq("id", data)
          .single()
        if (readError) throw readError
        available = [created]
      }

      setWorkspaces(available)
      const preferred = window.localStorage.getItem(preferenceKey)
      const chosen = available.find((workspace) => workspace.id === preferred) ?? available[0]
      setWorkspaceId(chosen.id)
      window.localStorage.setItem(preferenceKey, chosen.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the business workspace.")
    } finally {
      setLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    void initialize()
  }, [initialize])

  const selectWorkspace = useCallback((id: string) => {
    if (!workspaces.some((workspace) => workspace.id === id)) return
    setWorkspaceId(id)
    window.localStorage.setItem(preferenceKey, id)
  }, [workspaces])

  return { supabase, workspaces, workspaceId, selectWorkspace, loading, error, setError }
}
