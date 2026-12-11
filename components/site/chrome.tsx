import { Logo } from "@/components/Logo";
import { Container } from "@/components/layout/Container";
import { SiteNavClient } from "./site-nav";
import { Reveal } from "@/components/motion";
import styles from "./chrome.module.css";

type SiteNavProps = { active?: string; overlay?: boolean };

export function SiteNav(props: SiteNavProps) {
  return <SiteNavClient {...props} />;
}

export function SiteFooter() {
  return (
    <Reveal as="footer" className={styles.footer} duration="reveal">
      <Container>
        <div className={styles.footerGrid}>
          <div className={styles.footerManifesto}>
            <Logo as="a" href="/" tone="muted" className={styles.wordmark}>choneise<span>®</span></Logo>
            <p>Independent software & product studio.<br />Build things worth existing.</p>
          </div>
          <nav className={styles.footerColumns} aria-label="Footer">
            <div><h2>Explore</h2><a href="/work">Work</a><a href="/studio">Studio</a><a href="/products">Products</a><a href="/#services">Services</a></div>
            <div><h2>Studio</h2><a href="/about">About</a><a href="mailto:hello@choneise.com">Contact</a></div>
            <div><h2>Start a conversation</h2><a href="mailto:hello@choneise.com">hello@choneise.com ↗</a></div>
          </nav>
        </div>
        <div className={styles.footerBottom}><p>© {new Date().getFullYear()} Choneise Studio</p><p>Made with purpose in Uganda.</p></div>
      </Container>
    </Reveal>
  );
}
