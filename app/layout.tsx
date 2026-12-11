import "@/config/env"
import "@/styles/globals.css"
import { organizationJsonLd, websiteJsonLd } from "./metadata"
import { BusinessWorkspaceProvider } from "@/components/business/shared/use-business-workspace"

export { metadata } from "./metadata"

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try { const root = document.documentElement; const theme = localStorage.getItem("choneise-theme"); if (theme === "light") root.dataset.theme = "light"; if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) root.dataset.motion = "enabled"; } catch {}`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([organizationJsonLd, websiteJsonLd]),
          }}
        />
        <BusinessWorkspaceProvider>{children}</BusinessWorkspaceProvider>
      </body>
    </html>
  )
}
