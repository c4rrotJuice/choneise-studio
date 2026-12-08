import { Logo } from "@/components/Logo";
import { Container } from "@/components/layout/Container";
import { ThemeToggle } from "./theme-toggle";
import styles from "./chrome.module.css";

const links = [
  { label: "Work", href: "/projects" },
  { label: "Products", href: "/experiments" },
  { label: "Services", href: "/#services" },
  { label: "About", href: "/about" },
] as const;

type SiteNavProps = { active?: string };

export function SiteNav({ active }: SiteNavProps) {
  return (
    <header className={styles.header}>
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

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Container>
        <div className={styles.footerGrid}>
          <div className={styles.footerManifesto}>
            <Logo as="a" href="/" tone="muted" className={styles.wordmark}>choneise<span>®</span></Logo>
            <p>Independent software & product studio.<br />Build things worth existing.</p>
          </div>
          <nav className={styles.footerColumns} aria-label="Footer">
            <div><h2>Explore</h2><a href="/projects">Work</a><a href="/experiments">Products</a><a href="/#services">Services</a></div>
            <div><h2>Studio</h2><a href="/about">About</a><a href="mailto:hello@choneise.com">Contact</a></div>
            <div><h2>Start a conversation</h2><a href="mailto:hello@choneise.com">hello@choneise.com ↗</a></div>
          </nav>
        </div>
        <div className={styles.footerBottom}><p>© {new Date().getFullYear()} Choneise Studio</p><p>Made with purpose in Uganda.</p></div>
      </Container>
    </footer>
  );
}
