"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import type { User } from "@supabase/supabase-js"
import { createAuthClient } from "@/lib/auth/client"
import { ConsoleSignOut } from "./sign-out"
import { PageLabel } from "./page-label"
import { consoleNavLinks } from "./nav"
import styles from "./console.module.css"

export function ConsoleTopbar() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    const supabase = createAuthClient()
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null)
    })
  }, [])

  return (
    <header className={styles.topbar}>
      <div className={styles.topbarLeft}>
        <button
          type="button"
          className={styles.mobileNavToggle}
          aria-expanded={mobileNavOpen}
          aria-controls="console-mobile-navigation"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          <span aria-hidden="true">☰</span>
          <span>Pages</span>
        </button>
        <p className={styles.topbarPageLabel}>
          <PageLabel />
        </p>
      </div>

      <div className={styles.topbarRight}>
        {user?.email && (
          <span className={styles.topbarUser}>{user.email}</span>
        )}
        <ConsoleSignOut />
      </div>

      {mobileNavOpen && (
        <nav
          id="console-mobile-navigation"
          className={styles.mobileNavPanel}
          aria-label="Console pages"
        >
          <ul className={styles.mobileNavList}>
            {consoleNavLinks.map((link) => {
              const isActive = link.href === "/console"
                ? pathname === link.href
                : pathname.startsWith(link.href)

              return (
                <li key={link.href}>
                  <Link
                    className={`${styles.sidebarLink} ${isActive ? styles.sidebarLinkActive : ""}`}
                    href={link.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileNavOpen(false)}
                  >
                    {link.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </header>
  )
}
