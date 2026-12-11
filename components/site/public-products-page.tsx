import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import type { PortfolioCategory } from "@/lib/api/projects";
import { getPublishedProjects } from "@/lib/content/projects-server";
import { Reveal, Stagger } from "@/components/motion";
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
          <Reveal as="header" className={styles.hero} duration="reveal">
            <p className={styles.kicker}>{kicker}</p>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.copy}>{description}</p>
          </Reveal>
        </Container>
      </div>

      <Container>
        <section className={styles.section} aria-labelledby="studio-projects-title">
          <Reveal className={styles.sectionHeader} duration="reveal">
            <p className={styles.kicker}>Published</p>
            <h2 id="studio-projects-title" className={styles.sectionTitle}>{sectionTitle}</h2>
          </Reveal>
          {projects.length ? (
            <div className={styles.publicProjectGrid} data-count={projects.length}>
              <Stagger interval="fast">
                {projects.map((project) => (
                  <Reveal as="a" duration="reveal" className={styles.publicProjectCard} href={`/studio/${project.slug}`} key={project.slug}>
                    <div className={styles.projectCardVisual}>
                      <img
                        className={styles.projectCardImage}
                        src={project.screenshots[0].src}
                        alt={project.screenshots[0].alt}
                        loading="lazy"
                        decoding="async"
                      />
                      <span className={styles.projectCardVisualLabel} aria-hidden="true">
                        {project.kind || "Project"}
                      </span>
                      <span className={styles.projectCardVisualIndex} aria-hidden="true">
                        01 / {String(project.screenshots.length).padStart(2, "0")}
                      </span>
                    </div>
                    <div className={styles.publicProjectBody}>
                      <div className={styles.publicProjectHeading}>
                        <p className={styles.cardKicker}>{project.kind || "Project"} · {project.status}</p>
                        {project.version && <span className={styles.publicProjectVersion}>{project.version}</span>}
                      </div>
                      <h3 className={styles.cardTitle}>{project.title}</h3>
                      <p className={styles.cardCopy}>
                        {project.summary || project.description || "A project from Choneise Studio."}
                      </p>
                      <span className={styles.projectCardLink}>View project <span aria-hidden="true">↗</span></span>
                    </div>
                  </Reveal>
                ))}
              </Stagger>
            </div>
          ) : (
            <Reveal className={styles.emptyState} duration="reveal">
              <p className={styles.emptyTitle}>{emptyTitle}</p>
              <p className={styles.emptyCopy}>{emptyCopy}</p>
            </Reveal>
          )}
        </section>
      </Container>

      <SiteFooter />
    </main>
  );
}
