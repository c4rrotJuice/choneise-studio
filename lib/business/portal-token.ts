export async function createPortalToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const raw = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return { raw, hash: await hashPortalToken(raw) }
}

export async function hashPortalToken(value: string) {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}
