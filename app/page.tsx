import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { getFeaturedProjects } from "@/lib/content/projects-server";
import { ProjectEnquiryForm } from "@/components/site/project-enquiry-form";
import { featuredProjects, philosophyPrinciples } from "./site-data";
import styles from "./page.module.css";

const services = [
  { n: "01", title: "Business websites", copy: "Clear, considered websites and storefronts that give a business a useful place on the web." },
  { n: "02", title: "Web applications", copy: "Customer portals, dashboards and focused web tools shaped around real workflows." },
  { n: "03", title: "Product development", copy: "From early prototype to a dependable first release, with the foundations to keep growing." },
  { n: "04", title: "Integrations & systems", copy: "APIs, automation and connected software that reduce repetitive work and keep information moving." },
] as const;

export default async function Home() {
  const dbProjects = await getFeaturedProjects();
  const projects = (dbProjects.length ? dbProjects : [...featuredProjects]).slice(0, 4);

  return (
    <main className={styles.page}>
      <div className={styles.heroShell}>
        <SiteNav active="/" overlay />
        <section className={styles.hero} aria-labelledby="hero-title">
          <figure className={styles.heroArtwork}>
            <picture>
              <source srcSet="/images/hero-img-sample.avif" type="image/avif" />
              <source srcSet="/images/hero-img-sample.webp" type="image/webp" />
              <img src="/images/hero-img-sample.jpg" alt="A dark software dashboard on a slate and oxidized copper surface" fetchPriority="high" />
            </picture>
            <figcaption><span>Studio note / 001</span><span>Useful by design.</span></figcaption>
            <span className={styles.artworkIndex} aria-hidden="true">CS—01</span>
          </figure>
          <Container size="lg" className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}><span /> Independent software & product studio</p>
              <h1 id="hero-title">Build things <em>worth existing.</em></h1>
              <p className={styles.intro}>We design, develop and grow digital products, websites and software systems — both independently and alongside businesses.</p>
              <div className={styles.heroActions}>
                <a className={styles.buttonPrimary} href="#work">Explore our work <span aria-hidden="true">↘</span></a>
                <a className={styles.buttonText} href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project <span aria-hidden="true">↗</span></a>
              </div>
              <p className={styles.heroNote}><span>Based in Uganda</span><span className={styles.noteRule} /> Working everywhere</p>
            </div>
            <span className={styles.heroIndex} aria-hidden="true">01 / 04</span>
          </Container>
        </section>
        <div className={styles.heroBase}><Container><span>Independent by nature</span><span>Thoughtful by design</span><span>Built for the long term</span></Container></div>
      </div>

      <Container>
        <section id="work" className={styles.workSection} aria-labelledby="work-title">
          <div className={styles.sectionHeading}>
            <div><p className={styles.kicker}>Selected work / 01</p><h2 id="work-title">A few things<br />we&apos;ve been making.</h2></div>
            <a className={styles.arrowLink} href="/work">Explore our work <span aria-hidden="true">↗</span></a>
          </div>
          <div className={styles.projectGrid} data-count={projects.length}>
            {projects.map((project, index) => (
              <a className={`${styles.project} ${index === 0 ? styles.projectLarge : ""}`} href={project.href ?? "/products"} key={project.title}>
                <span
                  className={`${styles.projectVisual} ${styles[`visual${index % 4}`]}`}
                  aria-hidden={project.image ? undefined : "true"}
                >
                  {project.image ? (
                    <img
                      className={styles.projectImage}
                      src={project.image.src}
                      alt={project.image.alt}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <>
                      <span className={styles.visualMark}>{index === 0 ? "01" : `0${index + 1}`}</span>
                      <span className={styles.visualLines}><i /><i /><i /></span>
                      <span className={styles.visualStamp}>{project.kind}</span>
                    </>
                  )}
                </span>
                <span className={styles.projectInfo}><span><span className={styles.projectKind}>{project.kind} <b>·</b> {project.status}</span><strong>{project.title}</strong><span className={styles.projectDescription}>{project.description}</span></span><span className={styles.projectArrow} aria-hidden="true">↗</span></span>
              </a>
            ))}
          </div>
          <p className={styles.workFootnote}>Our own products, experiments and selected client work — each clearly marked.</p>
        </section>
      </Container>

      <section id="services" className={styles.servicesBand} aria-labelledby="services-title">
        <Container className={styles.servicesLayout}>
          <div className={styles.servicesIntro}><p className={styles.kicker}>Capabilities / 02</p><h2 id="services-title">Ideas are easy.<br /><em>Making them useful is the work.</em></h2><p>We partner on carefully chosen projects, bringing product thinking and practical engineering from first conversation through launch and beyond.</p><a className={styles.arrowLink} href="mailto:hello@choneise.com?subject=Project%20enquiry">Discuss a project <span aria-hidden="true">↗</span></a></div>
          <div className={styles.serviceList}>{services.map((service) => <article className={styles.service} key={service.n}><span>{service.n}</span><h3>{service.title}</h3><p>{service.copy}</p><span aria-hidden="true">↗</span></article>)}</div>
        </Container>
      </section>

      <Container>
        <section id="products" className={styles.productsSection} aria-labelledby="products-title">
          <div className={styles.sectionHeading}><div><p className={styles.kicker}>Independently built / 03</p><h2 id="products-title">Building things<br /><em>of our own.</em></h2></div><p className={styles.sectionAside}>A studio is more than its client work. We make and maintain our own products, and use experiments to find what deserves to grow.</p></div>
          <div className={styles.productStrip}><div className={styles.productGlyph} aria-hidden="true"><span>✳</span></div><div><p className={styles.projectKind}>Studio products</p><h3>Small tools. Real purpose.</h3><p>Explore the independent products taking shape in the studio.</p></div><a className={styles.arrowLink} href="/products">Discover our products <span aria-hidden="true">↗</span></a></div>
        </section>
      </Container>

      <section className={styles.philosophyBand} aria-labelledby="philosophy-title">
        <Container className={styles.philosophyLayout}>
          <div className={styles.philosophyHead}><p className={styles.kicker}>Our approach / 04</p><h2 id="philosophy-title">Build things<br /><em>worth existing.</em></h2><p>Good software has a reason to exist. It solves something, makes something easier or creates something genuinely useful. We value thoughtful decisions, practical engineering and products built with room to grow.</p></div>
          <div className={styles.principles}>{philosophyPrinciples.map((item, index) => <article key={item.title}><span>0{index + 1}</span><div><h3>{index === 0 ? "Purpose over noise" : index === 1 ? "Thoughtful engineering" : "Long-term thinking"}</h3><p>{item.copy}</p></div></article>)}</div>
        </Container>
      </section>

      <Container>
        <section className={styles.aboutSection} aria-labelledby="about-title">
          <p className={styles.kicker}>A small studio, by design</p><div><h2 id="about-title">Independent in spirit.<br /><em>Accountable in practice.</em></h2><p>Choneise is founder-led and works with trusted collaborators when a project calls for it. A small studio means direct conversations, deliberate decisions and care that stays close to the work.</p><a className={styles.arrowLink} href="/about">A little more about us <span aria-hidden="true">↗</span></a></div>
        </section>
      </Container>

      <Container>
        <section className={styles.contactCta} aria-labelledby="contact-title"><p className={styles.kicker}>Have something in mind?</p><h2 id="contact-title">Let&apos;s make<br /><em>something useful.</em></h2><p>Have a product idea, a business challenge or a system that needs building? Tell us what you&apos;re working on.</p><ProjectEnquiryForm /><p>Prefer email? <a href="mailto:hello@choneise.com?subject=Project%20enquiry">hello@choneise.com</a></p><span className={styles.contactMark} aria-hidden="true">CS.</span></section>
      </Container>
      <SiteFooter />
    </main>
  );
}
