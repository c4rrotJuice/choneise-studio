import { createAdminClient } from "../_lib/admin";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ProjectRow {
  slug: string;
  title: string;
  description: string | null;
  summary: string | null;
  body: string | null;
  status: string;
  kind: string | null;
  version: string | null;
  hosting_stack: Record<string, unknown> | null;
  tech_stack: unknown[] | null;
  updates_future_plans: string | null;
  id: string;
}

interface AssetRow {
  id: string;
  url: string;
  type: string;
}

interface Env {
  NEXT_PUBLIC_SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

// ---------------------------------------------------------------------------
// Exact studio CSS — values from styles/tokens.css,
// components/site/chrome.module.css, app/content-pages.module.css
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Shared components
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
        <ul class="footerLinks"><li><a href="/">Home</a></li><li><a href="/about">About</a></li></ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Products</h2>
        <ul class="footerLinks"><li><a href="/studio">Public products</a></li><li><a href="/#current-builds">Current Builds</a></li></ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Tools</h2>
        <ul class="footerLinks"><li><a href="/studio/grade-converter">Grade Converter</a></li><li><a href="/studio/fee-calculator">Fee Calculator</a></li></ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">About</h2>
        <ul class="footerLinks"><li><a href="/about">The studio</a></li></ul>
      </div>
      <div class="footerColumn">
        <h2 class="footerHeading">Notes</h2>
        <ul class="footerLinks"><li><a href="/about#philosophy">Philosophy</a></li><li><a href="/#current-builds">Updates</a></li></ul>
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
// Detail page
// ---------------------------------------------------------------------------

function detailHtml(project: ProjectRow, screenshots: AssetRow[]): string {
  const statusLabel: Record<string, string> = {
    published: "Published",
    Live: "Live",
    Building: "Building",
    Experiment: "Experiment",
    Dormant: "Dormant",
    draft: "Draft",
    archived: "Archived",
  };

  const kindLabel = project.kind ? ` \u00b7 ${project.kind}` : "";

  const hostingEntries: Array<[string, string]> =
    project.hosting_stack &&
    typeof project.hosting_stack === "object" &&
    !Array.isArray(project.hosting_stack)
      ? Object.entries(project.hosting_stack)
          .filter(([, v]) => typeof v === "string" || typeof v === "number")
          .map(([k, v]) => [k, String(v)])
      : [];

  const techItems: string[] = Array.isArray(project.tech_stack)
    ? project.tech_stack
        .map((item) => (typeof item === "string" ? item : String(item)))
        .filter((v, i, a) => a.indexOf(v) === i)
    : [];

  const asideHtml = [
    project.version
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Version</p><p class="pageMetaValue">${project.version}</p></div>`
      : "",
    hostingEntries.length > 0
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Hosting</p><ul class="pageList">${hostingEntries
          .map(
            ([key, value]) =>
              `<li><span style="color:rgba(170,166,154,0.6)">${key}: </span>${
                value.startsWith("http")
                  ? `<a href="${value}" target="_blank" rel="noopener noreferrer">${value}</a>`
                  : `<span style="color:rgba(245,245,243,0.72)">${value}</span>`
              }</li>`,
          )
          .join("")}</ul></div>`
      : "",
    techItems.length > 0
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Tech Stack</p><ul class="pageList">${techItems
          .map((item) => `<li>${item}</li>`)
          .join("")}</ul></div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const description = project.description ?? project.summary ?? "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${project.title} | Choneise Studio</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${project.title} | Choneise Studio">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://choneise.com/studio/${project.slug}">
<meta property="og:image" content="https://choneise.com/og.png">
<link rel="canonical" href="https://choneise.com/studio/${project.slug}">
<link rel="stylesheet" href="/studio-runtime.css">
</head>
<body class="runtimeSite">
${SITE_NAV("/studio")}
<main>
  <div class="pageShell">
    <div class="pageContainer">
      <header class="pageHero">
        <p class="pageKicker">${statusLabel[project.status] ?? project.status}${kindLabel}</p>
        <h1 class="pageTitle">${project.title}</h1>
        ${project.description ? `<p class="pageCopy">${project.description}</p>` : ""}
      </header>
    </div>
  </div>
  <div class="pageContainer">
    <section class="pageSection">
      <div class="pageSplit">
        <div>
          ${project.summary ? `<h2 class="pageSectionTitle">Summary</h2><p class="pageCopy pageSpacer">${project.summary}</p>` : ""}
          ${project.body ? `<h2 class="pageSectionTitle pageSpacerLg">Details</h2><p class="pageCopy pageSpacer pagePreWrap">${project.body}</p>` : ""}
          ${project.updates_future_plans ? `<h2 class="pageSectionTitle pageSpacerLg">Updates &amp; Future Plans</h2><p class="pageCopy pageSpacer pagePreWrap">${project.updates_future_plans}</p>` : ""}
        </div>
        <aside>${asideHtml}${screenshots.length > 0 ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Screenshots</p><div class="galleryGrid">${screenshots.map((s) => `<a href="${s.url}" target="_blank" rel="noopener noreferrer"><img class="galleryImage" src="${s.url}" alt="Screenshot" loading="lazy" /></a>`).join("")}</div></div>` : ""}</aside>
      </div>
    </section>
  </div>
</main>
${SITE_FOOTER}
</body>
</html>`;
}

function notFoundHtml(slug: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Project Not Found | Choneise Studio</title>
<link rel="stylesheet" href="/studio-runtime.css">
</head>
<body class="runtimeSite">
${SITE_NAV("/studio")}
<main>
  <div class="pageShell">
    <div class="pageContainer">
      <header class="pageHero">
        <p class="pageKicker">Project</p>
        <h1 class="pageTitle">Not Found</h1>
        <p class="pageCopy">The project you're looking for doesn't exist or hasn't been published yet.</p>
        <p class="pageCopy pageSpacer"><a href="/studio" class="pageBack">← Back to products</a></p>
      </header>
    </div>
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
  params: { slug: string };
  env: Env;
}): Promise<Response> {
  const { params, env } = context;
  const slug = params.slug;

  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.NEXT_PUBLIC_SUPABASE_URL) {
    return new Response(notFoundHtml(slug), {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  try {
    const admin = createAdminClient(env);
    const { data, error } = await admin
      .from("projects")
      .select("*")
      .eq("slug", slug)
      .eq("public", true)
      .single();

    if (error || !data) {
      return new Response(notFoundHtml(slug), {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    const project = data as ProjectRow;

    // Fetch screenshots (image assets linked to this project)
    let screenshots: AssetRow[] = [];
    try {
      const { data: assets } = await admin
        .from("assets")
        .select("id, url, type")
        .eq("project_id", project.id)
        .eq("type", "image")
        .order("created_at", { ascending: true });
      if (assets) screenshots = assets as AssetRow[];
    } catch {
      // Screenshots are optional — don't fail the page
    }

    return new Response(detailHtml(project, screenshots), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch {
    return new Response(notFoundHtml(slug), {
      status: 500,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}
