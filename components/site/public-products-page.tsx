import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import type { PortfolioCategory } from "@/lib/api/projects";
import { getPublishedProjects } from "@/lib/content/projects-server";
import styles from "@/app/content-pages.module.css";

type PublicProjectListingProps = {
  active: string;
  category: PortfolioCategory;
  kicker: string;
  title: string;
  description: string;
  sectionTitle: string;
  emptyTitle: string;
  emptyCopy: string;
};

export async function PublicProjectListing({
  active,
  category,
  kicker,
  title,
  description,
  sectionTitle,
  emptyTitle,
  emptyCopy,
}: PublicProjectListingProps) {
  const projects = await getPublishedProjects(category);

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <SiteNav active={active} />
        <Container>
          <header className={styles.hero}>
            <p className={styles.kicker}>{kicker}</p>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.copy}>{description}</p>
          </header>
        </Container>
      </div>

      <Container>
        <section className={styles.section} aria-labelledby="studio-projects-title">
          <div className={styles.sectionHeader}>
            <p className={styles.kicker}>Published</p>
            <h2 id="studio-projects-title" className={styles.sectionTitle}>{sectionTitle}</h2>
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
              <p className={styles.emptyTitle}>{emptyTitle}</p>
              <p className={styles.emptyCopy}>{emptyCopy}</p>
            </div>
          )}
        </section>
      </Container>

      <SiteFooter />
    </main>
  );
}
