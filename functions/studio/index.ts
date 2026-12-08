import { createAdminClient } from "../_lib/admin";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ProjectRow {
  slug: string;
  title: string;
  description: string | null;
  status: string;
  kind: string | null;
  version: string | null;
  summary: string | null;
  hosting_stack: Record<string, unknown> | null;
  tech_stack: unknown[] | null;
}

interface Env {
  NEXT_PUBLIC_SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

// ---------------------------------------------------------------------------
// Exact studio CSS — values extracted from styles/tokens.css,
// components/site/chrome.module.css, app/content-pages.module.css,
// and components/project/project-card.module.css.
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Shared nav HTML
// ---------------------------------------------------------------------------

const SITE_NAV = (active: string) => `
<nav class="siteNav" aria-label="Primary">
  <a class="siteLogo" href="/">choneise</a>
  <div class="navLinks">
    <a class="navLink${active === "/work" ? " navLinkActive" : ""}" href="/work">Work</a>
    <a class="navLink${active === "/products" ? " navLinkActive" : ""}" href="/products">Products</a>
    <a class="navLink${active === "/#services" ? " navLinkActive" : ""}" href="/#services">Services</a>
    <a class="navLink${active === "/studio" ? " navLinkActive" : ""}" href="/studio">Studio</a>
    <a class="navLink${active === "/about" ? " navLinkActive" : ""}" href="/about">About</a>
  </div>
  <a class="navCta" href="mailto:hello@choneise.com?subject=Project%20enquiry">Start a project ↗</a>
</nav>`;

// ---------------------------------------------------------------------------
// Shared footer HTML
// ---------------------------------------------------------------------------

const SITE_FOOTER = `
<footer class="siteFooter">
  <div class="footerGrid">
    <div class="footerManifesto">
      <a class="siteLogo" href="/">choneise</a>
      <p>Building useful things on the web.</p>
    </div>
    <nav class="footerColumns" aria-label="Footer">
      <div class="footerColumn">
        <h2 class="footerHeading">Studio</h2>
        <ul class="footerLinks">
          <li><a href="/">Home</a></li>
          <li><a href="/about">About</a></li>
        </ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Products</h2>
        <ul class="footerLinks">
          <li><a href="/studio">Public products</a></li>
          <li><a href="/#current-builds">Current Builds</a></li>
        </ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Tools</h2>
        <ul class="footerLinks">
          <li><a href="/studio/grade-converter">Grade Converter</a></li>
          <li><a href="/studio/fee-calculator">Fee Calculator</a></li>
        </ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">About</h2>
        <ul class="footerLinks">
          <li><a href="/about">The studio</a></li>
        </ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Notes</h2>
        <ul class="footerLinks">
          <li><a href="/about#philosophy">Philosophy</a></li>
          <li><a href="/#current-builds">Updates</a></li>
        </ul>
      </div>
    </nav>
  </div>
  <div class="footerBottom">
    <p>&copy; ${new Date().getFullYear()} Choneise Studio</p>
    <div class="socialLinks">
      <a href="/studio">Studio</a>
      <a href="mailto:hello@choneise.com">Email</a>
    </div>
  </div>
</footer>`;

// ---------------------------------------------------------------------------
// Page renderer
// ---------------------------------------------------------------------------

function pageHtml(projects: ProjectRow[]): string {
  const statusMap: Record<string, string> = {
    published: "Live",
    Live: "Live",
    Building: "Building",
    Experiment: "Experiment",
    Dormant: "Dormant",
  };

  const cards =
    projects.length === 0
      ? `<div class="pageEmpty">
           <p class="pageEmptyTitle">No published projects yet</p>
           <p class="pageEmptyCopy">Check back soon — the studio is currently preparing its first public releases.</p>
         </div>`
      : `<div class="pageProjectGrid">
           ${projects
             .map((p) => {
               const hostingEntries: Array<[string, string]> =
                 p.hosting_stack &&
                 typeof p.hosting_stack === "object" &&
                 !Array.isArray(p.hosting_stack)
                   ? Object.entries(p.hosting_stack)
                       .filter(
                         ([, v]) =>
                           typeof v === "string" || typeof v === "number",
                       )
                       .map(([k, v]) => [k, String(v)])
                   : [];

               const techItems: string[] = Array.isArray(p.tech_stack)
                 ? p.tech_stack
                     .map((item) =>
                       typeof item === "string" ? item : String(item),
                     )
                     .filter((v, i, a) => a.indexOf(v) === i)
                 : [];

               let deployed = "";
               if (
                 p.hosting_stack &&
                 typeof p.hosting_stack === "object" &&
                 !Array.isArray(p.hosting_stack)
               ) {
                 const urlKeys = [
                   "URL",
                   "url",
                   "Deployed URL",
                   "deployed_url",
                   "Domain",
                   "domain",
                 ];
                 for (const key of urlKeys) {
                   const val = (p.hosting_stack as Record<string, unknown>)[
                     key
                   ];
                   if (typeof val === "string" && val.startsWith("http")) {
                     deployed = val;
                     break;
                   }
                 }
               }

               const hostingHtml =
                 hostingEntries.length > 0
                   ? `<span class="cardHosting">${hostingEntries
                       .map(
                         ([key, value]) =>
                           `<span class="cardHostingItem"><span class="cardHostingKey">${key}</span><span class="cardHostingValue">${value}</span></span>`,
                       )
                       .join("")}</span>`
                   : "";

               const urlHtml = deployed
                 ? `<span class="cardUrl">${deployed}</span>`
                 : "";

               const techHtml =
                 techItems.length > 0
                   ? `<span class="cardTech">${techItems
                       .map((t) => `<span class="cardTechBadge">${t}</span>`)
                       .join("")}</span>`
                   : "";

               const displayStatus = statusMap[p.status] ?? "Live";
               const dotClass = {
                 Live: "statusLive",
                 Building: "statusBuilding",
                 Experiment: "statusExperiment",
                 Dormant: "statusDormant",
               }[displayStatus];

               return `<a class="projectCard" href="/studio/${p.slug}">
                 <span class="cardTop">
                   <span class="cardStatus">
                     <span class="cardStatusDot ${dotClass}"></span>${displayStatus}
                   </span>
                   <span class="cardArrow">↗</span>
                 </span>
                 <span class="cardBody">
                   <span class="cardTitle">${p.title}</span>
                   <span class="cardDesc">${p.description ?? ""}</span>
                   ${hostingHtml}${urlHtml}${techHtml}
                 </span>
                 <span class="cardMeta">
                   <span>${p.kind ?? "Project"}</span>
                   <span class="cardVersion">${p.version ?? ""}</span>
                 </span>
               </a>`;
             })
             .join("")}
         </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Products | Choneise Studio</title>
<meta name="description" content="Public tools and product systems by Choneise Studio.">
<meta property="og:title" content="Products | Choneise Studio">
<meta property="og:description" content="Public tools and product systems by Choneise Studio.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://choneise.com/studio">
<meta property="og:image" content="https://choneise.com/og.png">
<link rel="canonical" href="https://choneise.com/studio">
<link rel="stylesheet" href="/studio-runtime.css">
</head>
<body class="runtimeSite">
${SITE_NAV("/studio")}
<main>
  <div class="pageShell">
    <div class="pageContainer">
      <header class="pageHero">
        <p class="pageKicker">Studio products</p>
        <h1 class="pageTitle">Useful things, made with care.</h1>
        <p class="pageCopy">Public products and projects built at Choneise Studio.</p>
      </header>
    </div>
  </div>
  <div class="pageContainer">
    <section class="pageSection">
      <div class="pageSectionHeader">
        <p class="pageKicker">Published</p>
        <h2 class="pageSectionTitle">Products and projects</h2>
      </div>
      ${cards}
    </section>
  </div>
</main>
${SITE_FOOTER}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const { env } = context;

  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.NEXT_PUBLIC_SUPABASE_URL) {
    return new Response(pageHtml([]), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  try {
    const admin = createAdminClient(env);
    const { data, error } = await admin
      .from("projects")
      .select(
        "slug, title, description, status, kind, version, summary, hosting_stack, tech_stack",
      )
      .eq("public", true)
      .order("created_at", { ascending: false });

    if (error)
      return new Response(pageHtml([]), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });

    return new Response(pageHtml((data ?? []) as ProjectRow[]), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch {
    return new Response(pageHtml([]), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}
