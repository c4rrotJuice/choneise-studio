"use client"

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import { createAuthClient } from "@/lib/auth/client"
import type { Database } from "@/supabase/types/database"

type Workspace = Database["public"]["Tables"]["business_workspaces"]["Row"]

const preferenceKey = "choneise.business-workspace"

type BusinessWorkspaceContextValue = {
  supabase: ReturnType<typeof createAuthClient>
  workspaces: Workspace[]
  workspaceId: string | null
  selectWorkspace: (id: string) => void
  initialize: () => Promise<void>
  reset: () => void
  loading: boolean
  workspaceError: string | null
}

const BusinessWorkspaceContext = createContext<BusinessWorkspaceContextValue | null>(null)

export function BusinessWorkspaceProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createAuthClient(), [])
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [initialized, setInitialized] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const initializedRef = useRef(false)
  const initializationRef = useRef<Promise<void> | null>(null)
  const generationRef = useRef(0)

  const initialize = useCallback((): Promise<void> => {
    if (initializedRef.current) return Promise.resolve()
    if (initializationRef.current) return initializationRef.current

    const generation = generationRef.current
    setInitializing(true)
    setWorkspaceError(null)

    const request = (async () => {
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

        if (generation !== generationRef.current) return

        setWorkspaces(available)
        const preferred = window.localStorage.getItem(preferenceKey)
        const chosen = available.find((workspace) => workspace.id === preferred) ?? available[0]
        setWorkspaceId(chosen.id)
        window.localStorage.setItem(preferenceKey, chosen.id)
      } catch (cause) {
        if (generation === generationRef.current) {
          setWorkspaceError(cause instanceof Error ? cause.message : "Could not open the business workspace.")
        }
      } finally {
        if (generation === generationRef.current) {
          initializedRef.current = true
          setInitialized(true)
          setInitializing(false)
          initializationRef.current = null
        }
      }
    })()

    initializationRef.current = request
    return request
  }, [supabase])

  const selectWorkspace = useCallback((id: string) => {
    if (!workspaces.some((workspace) => workspace.id === id)) return
    setWorkspaceId(id)
    window.localStorage.setItem(preferenceKey, id)
  }, [workspaces])

  const reset = useCallback(() => {
    generationRef.current += 1
    initializationRef.current = null
    initializedRef.current = false
    setInitialized(false)
    setInitializing(false)
    setWorkspaceError(null)
    setWorkspaces([])
    setWorkspaceId(null)
  }, [])

  const value = useMemo(() => ({
    supabase,
    workspaces,
    workspaceId,
    selectWorkspace,
    initialize,
    reset,
    loading: !initialized || initializing,
    workspaceError,
  }), [supabase, workspaces, workspaceId, selectWorkspace, initialize, reset, initialized, initializing, workspaceError])

  return createElement(BusinessWorkspaceContext.Provider, { value }, children)
}

export function useBusinessWorkspace() {
  const context = useContext(BusinessWorkspaceContext)
  if (!context) throw new Error("useBusinessWorkspace must be used inside BusinessWorkspaceProvider.")

  // Page errors reset when a page unmounts; workspace initialization state stays shared.
  const [pageError, setPageError] = useState<string | null>(null)
  const setError: Dispatch<SetStateAction<string | null>> = setPageError

  return {
    supabase: context.supabase,
    workspaces: context.workspaces,
    workspaceId: context.workspaceId,
    selectWorkspace: context.selectWorkspace,
    initialize: context.initialize,
    reset: context.reset,
    loading: context.loading,
    error: pageError ?? context.workspaceError,
    setError,
  }
}

export function ConsoleWorkspaceInitializer({ children }: { children: ReactNode }) {
  const { initialize } = useBusinessWorkspace()

  useEffect(() => {
    void initialize()
  }, [initialize])

  return children
}
