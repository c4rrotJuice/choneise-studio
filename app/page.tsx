import { Container } from "@/components/layout/Container";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { getFeaturedProjects } from "@/lib/content/projects-server";
import { ProjectEnquiryForm } from "@/components/site/project-enquiry-form";
import { Reveal, Stagger } from "@/components/motion";
import { featuredProjects, philosophyPrinciples } from "./site-data";
import styles from "./page.module.css";

const services = [
  { n: "01", title: "Business websites", copy: "Clear, considered websites and storefronts that give a business a useful place on the web.", image: "/images/services/business-websites" },
  { n: "02", title: "Web applications", copy: "Customer portals, dashboards and focused web tools shaped around real workflows.", image: "/images/services/web-applications" },
  { n: "03", title: "Product development", copy: "From early prototype to a dependable first release, with the foundations to keep growing.", image: "/images/services/product-development" },
  { n: "04", title: "Integrations & systems", copy: "APIs, automation and connected software that reduce repetitive work and keep information moving.", image: "/images/services/integrations-systems" },
] as const;

export default async function Home() {
  const dbProjects = await getFeaturedProjects();
  const projectSource = dbProjects.length ? dbProjects : [...featuredProjects];
  const firstFour = projectSource.slice(0, 4);
  const replacingRunete = firstFour.some((project) => project.href === "/studio/runete-dev");
  const featured = (replacingRunete
    ? projectSource.filter((project) => project.href !== "/studio/mizu-japanese-restaurant")
    : projectSource
  ).slice(0, 4);
  const mizuImage = {
    src: "https://ipgfkdrncesjnwqwnuyv.supabase.co/storage/v1/object/public/studio-assets/0bb936b3-bf1d-4b99-840b-d908e6528c75/1797145880264-Screenshot_from_2026-12-13_09-51-29.webp",
    alt: "Mizu Japanese Restaurant website preview",
  };
  const projects = featured.map((project) => {
    if (project.href === "/studio/runete-dev" || project.href === "/studio/mizu-japanese-restaurant") {
      return {
        ...project,
        href: "/studio/mizu-japanese-restaurant",
        title: "Mizu Japanese Restaurant",
        description: "A concept for the food and catering industry.",
        kind: "Website",
        status: "Live" as const,
        image: mizuImage,
      };
    }
    if (project.href === "/studio/grade-converter") {
      return {
        ...project,
        title: "Grade Weigh",
        image: {
          src: "https://ipgfkdrncesjnwqwnuyv.supabase.co/storage/v1/object/public/studio-assets/0bb936b3-bf1d-4b99-840b-d908e6528c75/1797168890913-Screenshot_from_2026-12-13_16-32-55.webp",
          alt: "GradeWeigh grade conversion interface",
        },
      };
    }
    if (project.href === "/studio/writior") {
      return {
        ...project,
        image: {
          src: "https://ipgfkdrncesjnwqwnuyv.supabase.co/storage/v1/object/public/studio-assets/0bb936b3-bf1d-4b99-840b-d908e6528c75/1797137422574-Screenshot_from_2026-12-09_20-30-22.png",
          alt: "Writior writing editor",
        },
      };
    }
    if (project.href === "/studio/quiet-journal") {
      return {
        ...project,
        title: "Ssegu News/Media",
        description: "News and media site for Ssegu.",
        kind: "Website",
        status: "Live" as const,
        image: {
          src: "https://ipgfkdrncesjnwqwnuyv.supabase.co/storage/v1/object/public/studio-assets/0bb936b3-bf1d-4b99-840b-d908e6528c75/1797171203357-Screenshot_from_2026-12-13_17-04-49.webp",
          alt: "Ssegu News/Media website preview",
        },
      };
    }
    return project;
  });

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
          <Reveal className={styles.heroBase} duration="slow"><Container><span>Independent by nature</span><span>Thoughtful by design</span><span>Built for the long term</span></Container></Reveal>
      </div>

      <Container>
        <section id="work" className={styles.workSection} aria-labelledby="work-title">
          <Reveal className={styles.sectionHeading} duration="reveal">
            <div><p className={styles.kicker}>Selected work / 01</p><h2 id="work-title">A few things<br />we&apos;ve been making.</h2></div>
            <a className={styles.arrowLink} href="/work">Explore our work <span aria-hidden="true">↗</span></a>
          </Reveal>
          <div className={styles.projectGrid} data-count={projects.length}>
            <Stagger interval="base">
              {projects.map((project, index) => (
              <Reveal as="a" duration="reveal" className={`${styles.project} ${index === 0 ? styles.projectLarge : ""}`} href={project.href ?? "/products"} key={project.title}>
                <span
                  className={`${styles.projectVisual} ${styles[`visual${index % 4}`]} ${project.image ? styles.projectVisualWithImage : ""}`}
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
              </Reveal>
              ))}
            </Stagger>
          </div>
          <p className={styles.workFootnote}>Our own products, experiments and selected client work — each clearly marked.</p>
        </section>
      </Container>

      <section id="services" className={styles.servicesBand} aria-labelledby="services-title">
        <Container className={styles.servicesLayout}>
          <Reveal className={styles.servicesIntro} duration="reveal"><p className={styles.kicker}>Capabilities / 02</p><h2 id="services-title">Ideas are easy.<br /><em>Making them useful is the work.</em></h2><p>We partner on carefully chosen projects, bringing product thinking and practical engineering from first conversation through launch and beyond.</p><a className={styles.arrowLink} href="mailto:hello@choneise.com?subject=Project%20enquiry">Discuss a project <span aria-hidden="true">↗</span></a></Reveal>
          <div className={styles.serviceList}>
            <Stagger interval="base">
              {services.map((service) => (
                <Reveal as="article" duration="reveal" className={styles.service} key={service.n}>
                  <picture className={styles.serviceArtwork} aria-hidden="true">
                    <source srcSet={`${service.image}.avif`} type="image/avif" />
                    <source srcSet={`${service.image}.webp`} type="image/webp" />
                    <img src={`${service.image}.webp`} alt="" loading="lazy" decoding="async" />
                  </picture>
                  <div className={styles.serviceContent}>
                    <div className={styles.serviceMeta}>
                      <span>{service.n}</span>
                      <span aria-hidden="true">↗</span>
                    </div>
                    <h3>{service.title}</h3>
                    <p>{service.copy}</p>
                  </div>
                </Reveal>
              ))}
            </Stagger>
          </div>
        </Container>
      </section>

      <Container>
        <section id="products" className={styles.productsSection} aria-labelledby="products-title">
          <Reveal className={styles.sectionHeading} duration="reveal"><div><p className={styles.kicker}>Independently built / 03</p><h2 id="products-title">Building things<br /><em>of our own.</em></h2></div><p className={styles.sectionAside}>A studio is more than its client work. We make and maintain our own products, and use experiments to find what deserves to grow.</p></Reveal>
          <Reveal className={styles.productStrip} duration="reveal"><div className={styles.productGlyph} aria-hidden="true"><span>✳</span></div><div><p className={styles.projectKind}>Studio products</p><h3>Small tools. Real purpose.</h3><p>Explore the independent products taking shape in the studio.</p></div><a className={styles.arrowLink} href="/products">Discover our products <span aria-hidden="true">↗</span></a></Reveal>
        </section>
      </Container>

      <section className={styles.philosophyBand} aria-labelledby="philosophy-title">
        <Container className={styles.philosophyLayout}>
          <Reveal className={styles.philosophyHead} duration="reveal"><p className={styles.kicker}>Our approach / 04</p><h2 id="philosophy-title">Build things<br /><em>worth existing.</em></h2><p>Good software has a reason to exist. It solves something, makes something easier or creates something genuinely useful. We value thoughtful decisions, practical engineering and products built with room to grow.</p></Reveal>
          <div className={styles.principles}><Stagger interval="base">{philosophyPrinciples.map((item, index) => <Reveal as="article" duration="reveal" key={item.title}><span>0{index + 1}</span><div><h3>{index === 0 ? "Purpose over noise" : index === 1 ? "Thoughtful engineering" : "Long-term thinking"}</h3><p>{item.copy}</p></div></Reveal>)}</Stagger></div>
        </Container>
      </section>

      <Container>
        <Reveal as="section" className={styles.aboutSection} duration="reveal" aria-labelledby="about-title">
          <p className={styles.kicker}>A small studio, by design</p><div><h2 id="about-title">Independent in spirit.<br /><em>Accountable in practice.</em></h2><p>Choneise is founder-led and works with trusted collaborators when a project calls for it. A small studio means direct conversations, deliberate decisions and care that stays close to the work.</p><a className={styles.arrowLink} href="/about">A little more about us <span aria-hidden="true">↗</span></a></div>
        </Reveal>
      </Container>

      <Container>
        <Reveal as="section" className={styles.contactCta} duration="reveal" aria-labelledby="contact-title"><p className={styles.kicker}>Have something in mind?</p><h2 id="contact-title">Let&apos;s make<br /><em>something useful.</em></h2><p>Have a product idea, a business challenge or a system that needs building? Tell us what you&apos;re working on.</p><ProjectEnquiryForm /><p>Prefer email? <a href="mailto:hello@choneise.com?subject=Project%20enquiry">hello@choneise.com</a></p><span className={styles.contactMark} aria-hidden="true">CS.</span></Reveal>
      </Container>
      <SiteFooter />
    </main>
  );
}
