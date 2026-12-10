export type BusinessEmailKind = "proposal" | "contract" | "invoice" | "project" | "invitation"

export async function sendBusinessEmail(kind: BusinessEmailKind, resourceId: string, token?: string): Promise<string> {
  const response = await fetch("/api/business/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ kind, resourceId, ...(token ? { token } : {}) }),
  })
  const result = await response.json().catch(() => ({})) as { error?: string; recipient?: string }
  if (!response.ok) throw new Error(result.error ?? "Email could not be sent.")
  return result.recipient ?? "the client"
}
