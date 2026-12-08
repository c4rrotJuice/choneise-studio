import { createAdminClient } from "./admin";

export type PortfolioCategory = "client" | "in_house" | "other";
export type ListingRoute = "/work" | "/products" | "/studio";

interface Env {
  NEXT_PUBLIC_SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

interface ProjectRow {
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  status: string;
  kind: string | null;
  portfolio_category: PortfolioCategory;
  version: string | null;
}

export interface ListingConfig {
  route: ListingRoute;
  category: PortfolioCategory;
  title: string;
  description: string;
  kicker: string;
  heading: string;
  intro: string;
  sectionTitle: string;
  emptyTitle: string;
  emptyCopy: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char];
  });

const SITE_NAV = (active: ListingRoute) => `
<nav class="siteNav" aria-label="Primary">
  <a class="siteLogo" href="/">choneise</a>
  <div class="navLinks">
    <a class="navLink${active === "/work" ? " navLinkActive" : ""}" href="/work">Work</a>
    <a class="navLink${active === "/products" ? " navLinkActive" : ""}" href="/products">Products</a>
    <a class="navLink" href="/#services">Services</a>
    <a class="navLink${active === "/studio" ? " navLinkActive" : ""}" href="/studio">Studio</a>
    <a class="navLink" href="/about">About</a>
  </div>
  <a class="navCta" href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project ↗</a>
</nav>`;

const SITE_FOOTER = `
<footer class="siteFooter">
  <div class="footerGrid">
    <div class="footerManifesto">
      <a class="siteLogo" href="/">choneise</a>
      <p>Independent software &amp; product studio.<br>Build things worth existing.</p>
    </div>
    <nav class="footerColumns" aria-label="Footer">
      <div class="footerColumn"><h2 class="footerHeading">Explore</h2><ul class="footerLinks"><li><a href="/work">Work</a></li><li><a href="/products">Products</a></li><li><a href="/studio">Studio</a></li></ul></div>
      <div class="footerColumn"><h2 class="footerHeading">Studio</h2><ul class="footerLinks"><li><a href="/about">About</a></li><li><a href="mailto:hello@choneise.com">Contact</a></li></ul></div>
      <div class="footerColumn"><h2 class="footerHeading">Start a conversation</h2><ul class="footerLinks"><li><a href="mailto:hello@choneise.com">hello@choneise.com ↗</a></li></ul></div>
    </nav>
  </div>
  <div class="footerBottom"><p>&copy; ${new Date().getFullYear()} Choneise Studio</p><p>Made with purpose in Uganda.</p></div>
</footer>`;

function pageHtml(projects: ProjectRow[], config: ListingConfig): string {
  const cards = projects.length
    ? `<div class="pageProjectGrid">${projects
        .map((project) => {
          const title = escapeHtml(project.title);
          const summary = escapeHtml(
            project.summary || project.description || "A project from Choneise Studio.",
          );
          const kind = escapeHtml(project.kind || "Project");
          const status = escapeHtml(project.status);
          const version = project.version ? escapeHtml(project.version) : "";
          const href = `/studio/${encodeURIComponent(project.slug)}`;

          return `<a class="projectCard" href="${href}">
            <span class="cardTop"><span class="cardStatus"><span class="cardStatusDot"></span>${status}</span><span class="cardArrow" aria-hidden="true">↗</span></span>
            <span class="cardBody"><span class="cardTitle">${title}</span><span class="cardDesc">${summary}</span></span>
            <span class="cardMeta"><span>${kind}</span>${version ? `<span class="cardVersion">${version}</span>` : ""}</span>
          </a>`;
        })
        .join("")}</div>`
    : `<div class="pageEmpty"><p class="pageEmptyTitle">${escapeHtml(config.emptyTitle)}</p><p class="pageEmptyCopy">${escapeHtml(config.emptyCopy)}</p></div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(config.title)} | Choneise Studio</title>
<meta name="description" content="${escapeHtml(config.description)}">
<meta property="og:title" content="${escapeHtml(config.title)} | Choneise Studio">
<meta property="og:description" content="${escapeHtml(config.description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://choneise.com${config.route}">
<meta property="og:image" content="https://choneise.com/og.png">
<link rel="canonical" href="https://choneise.com${config.route}">
<link rel="stylesheet" href="/studio-runtime.css">
</head>
<body class="runtimeSite">
${SITE_NAV(config.route)}
<main>
  <div class="pageShell"><div class="pageContainer"><header class="pageHero">
    <p class="pageKicker">${escapeHtml(config.kicker)}</p>
    <h1 class="pageTitle">${escapeHtml(config.heading)}</h1>
    <p class="pageCopy">${escapeHtml(config.intro)}</p>
  </header></div></div>
  <section class="pageSection"><div class="pageSectionHeader">
    <p class="pageKicker">Published</p><h2 class="pageSectionTitle">${escapeHtml(config.sectionTitle)}</h2>
  </div>${cards}</section>
</main>
${SITE_FOOTER}
</body>
</html>`;
}

export function createPublicProjectListing(config: ListingConfig) {
  return async function onRequestGet(context: {
    request: Request;
    env: Env;
  }): Promise<Response> {
    const { env } = context;
    let projects: ProjectRow[] = [];

    if (env.SUPABASE_SERVICE_ROLE_KEY && env.NEXT_PUBLIC_SUPABASE_URL) {
      try {
        const admin = createAdminClient(env);
        const { data, error } = await admin
          .from("projects")
          .select("slug, title, summary, description, status, kind, portfolio_category, version")
          .eq("public", true)
          .eq("portfolio_category", config.category)
          .order("created_at", { ascending: false });

        if (!error && data) projects = data as ProjectRow[];
      } catch {
        // Render the route-specific empty state when Supabase is unavailable.
      }
    }

    return new Response(pageHtml(projects, config), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  };
}
