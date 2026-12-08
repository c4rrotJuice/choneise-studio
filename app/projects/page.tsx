import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { getPublishedProjects } from "@/lib/content/projects-server";
import { featuredProjects } from "../site-data";
import { siteConfig } from "../metadata";
import styles from "./projects.module.css";

export const metadata: Metadata = {
  title: "Selected Work",
  description: "Independent products, experiments and selected client work from Choneise Studio.",
  alternates: { canonical: "/projects" },
  openGraph: { title: `Selected Work | ${siteConfig.name}`, description: "Independent products, experiments and selected client work from Choneise Studio.", url: "/projects", images: [siteConfig.ogImage] },
};

export default async function ProjectsPage() {
  const published = await getPublishedProjects();
  const items = published.length ? published.map((project) => ({
    slug: project.slug,
    title: project.title,
    description: project.summary || project.description || "A project from Choneise Studio.",
    kind: project.kind || "Project",
    status: project.status,
    version: project.version,
  })) : featuredProjects.map((project) => ({
    slug: project.href?.split("#")[1] || project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    title: project.title,
    description: project.description,
    kind: project.kind,
    status: project.status,
    version: project.version,
  }));

  return (
    <main className={styles.page}>
      <SiteNav active="/projects" />
      <Container>
        <header className={styles.hero}>
          <p className={styles.kicker}>Selected work / 01</p>
          <h1>Useful things,<br /><em>made with care.</em></h1>
          <p>Products we own, experiments we&apos;re exploring and selected work built alongside businesses. Each has its own purpose and its own stage of development.</p>
        </header>
        <section className={styles.listing} aria-label="Projects">
          {items.map((item, index) => <article className={styles.project} id={item.slug} key={item.slug}>
            <span className={`${styles.projectVisual} ${styles[`tone${index % 4}`]}`} aria-hidden="true"><span>{String(index + 1).padStart(2,"0")}</span><i /><i /><i /></span>
            <div className={styles.projectInfo}><p className={styles.meta}>{item.kind} <span>·</span> {item.status}</p><h2>{item.title}</h2><p>{item.description}</p>{item.version && <span className={styles.version}>{item.version}</span>}</div>
            <span className={styles.arrow} aria-hidden="true">↗</span>
          </article>)}
        </section>
        <section className={styles.contact}><p className={styles.kicker}>Have something in mind?</p><h2>Let&apos;s make something useful.</h2><a href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project <span aria-hidden="true">↗</span></a></section>
      </Container>
      <SiteFooter />
    </main>
  );
}
