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
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try { const theme = localStorage.getItem("choneise-theme"); if (theme === "light") document.documentElement.dataset.theme = "light"; } catch {}`,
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
