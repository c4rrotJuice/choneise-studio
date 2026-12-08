import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { getPublishedProjects } from "@/lib/content/projects-server";
import styles from "@/app/content-pages.module.css";

export async function PublicProductsPage({ active }: { active: string }) {
  const projects = await getPublishedProjects();

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <SiteNav active={active} />
        <Container>
          <header className={styles.hero}>
            <p className={styles.kicker}>Studio products</p>
            <h1 className={styles.title}>Useful things, made with care.</h1>
            <p className={styles.copy}>Public products and projects built at Choneise Studio.</p>
          </header>
        </Container>
      </div>

      <Container>
        <section className={styles.section} aria-labelledby="studio-projects-title">
          <div className={styles.sectionHeader}>
            <p className={styles.kicker}>Published</p>
            <h2 id="studio-projects-title" className={styles.sectionTitle}>Products and projects</h2>
          </div>
          {projects.length ? (
            <div className={styles.grid}>
              {projects.map((project) => (
                <a className={styles.card} href={`/studio/${project.slug}`} key={project.slug}>
                  <p className={styles.meta}>{project.kind || "Project"} · {project.status}</p>
                  <h3 className={styles.cardTitle}>{project.title}</h3>
                  <p className={styles.cardCopy}>
                    {project.summary || project.description || "A project from Choneise Studio."}
                  </p>
                  {project.version && <span className={styles.meta}>{project.version}</span>}
                </a>
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>No public projects yet</p>
              <p className={styles.emptyCopy}>Published studio products and projects will appear here.</p>
            </div>
          )}
        </section>
      </Container>

      <SiteFooter />
    </main>
  );
}
