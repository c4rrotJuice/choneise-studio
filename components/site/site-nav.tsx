"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Container } from "@/components/layout/Container";
import { ThemeToggle } from "./theme-toggle";
import styles from "./chrome.module.css";

const links = [
  { label: "Work", href: "/work" },
  { label: "Products", href: "/products" },
  { label: "Services", href: "/#services" },
  { label: "Studio", href: "/studio" },
  { label: "About", href: "/about" },
] as const;

type SiteNavProps = { active?: string; overlay?: boolean };

export function SiteNavClient({ active, overlay = false }: SiteNavProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return;

    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [overlay]);

  const headerClass = [
    styles.header,
    overlay ? styles.headerOverlay : "",
    scrolled ? styles.headerScrolled : "",
  ].filter(Boolean).join(" ");

  return (
    <header className={headerClass}>
      <Container>
        <nav className={styles.nav} aria-label="Primary">
          <Logo as="a" href="/" tone="muted" className={styles.wordmark}>choneise<span>®</span></Logo>
          <div className={styles.navLinks}>
            {links.map((link) => <a className={active === link.href ? styles.navLinkActive : styles.navLink} href={link.href} aria-current={active === link.href ? "page" : undefined} key={link.href}>{link.label}</a>)}
          </div>
          <div className={styles.navActions}>
            <ThemeToggle />
            <a className={styles.navCta} href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project <span aria-hidden="true">↗</span></a>
          </div>
          <details className={styles.mobileMenu}>
            <summary aria-label="Open navigation menu"><span /><span /></summary>
            <div className={styles.mobilePanel}>
              {links.map((link) => <a href={link.href} key={link.href}>{link.label}<span aria-hidden="true">↗</span></a>)}
              <a href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project<span aria-hidden="true">↗</span></a>
              <div className={styles.mobileTheme}><ThemeToggle /></div>
            </div>
          </details>
        </nav>
      </Container>
    </header>
  );
}
