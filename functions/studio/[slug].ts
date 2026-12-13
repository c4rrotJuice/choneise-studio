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
  meta: Record<string, unknown> | null;
  created_at: string;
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

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function screenshotAlt(projectTitle: string, asset: AssetRow, index: number): string {
  const explicitAlt = typeof asset.meta?.alt === "string" ? asset.meta.alt.trim() : "";
  const fileName = typeof asset.meta?.file_name === "string" ? asset.meta.file_name.trim() : "";
  return explicitAlt || (fileName ? `${projectTitle}: ${fileName}` : `${projectTitle} project view ${index + 1}`);
}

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

  const kindLabel = project.kind ? ` · ${escapeHtml(project.kind)}` : "";
  const safeTitle = escapeHtml(project.title);
  const galleryImages = screenshots;
  const leadImage = galleryImages[0];
  const supportingImages = galleryImages.slice(1);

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
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Version</p><p class="pageMetaValue">${escapeHtml(project.version)}</p></div>`
      : "",
    hostingEntries.length > 0
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Hosting</p><ul class="pageList">${hostingEntries
          .map(
            ([key, value]) =>
              `<li><span class="pageMetaKey">${escapeHtml(key)}: </span>${
                safeHttpUrl(value)
                  ? `<a href="${escapeHtml(safeHttpUrl(value) as string)}" target="_blank" rel="noopener noreferrer">${escapeHtml(value)}</a>`
                  : `<span class="pageMetaValue">${escapeHtml(value)}</span>`
              }</li>`,
          )
          .join("")}</ul></div>`
      : "",
    techItems.length > 0
      ? `<div class="pageAsideBlock"><p class="pageMetaLabel">Tech Stack</p><ul class="pageList">${techItems
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul></div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const description = escapeHtml(project.description ?? project.summary ?? "");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle} | Choneise Studio</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${safeTitle} | Choneise Studio">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://choneise.com/studio/${escapeHtml(project.slug)}">
<meta property="og:image" content="${escapeHtml(leadImage.url)}">
<meta property="og:image:alt" content="${escapeHtml(screenshotAlt(project.title, leadImage, 0))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="https://choneise.com/studio/${escapeHtml(project.slug)}">
<link rel="stylesheet" href="/studio-runtime.css">
<script src="/studio-motion.js" defer></script>
<script src="/studio-gallery.js" defer></script>
</head>
<body class="runtimeSite">
${SITE_NAV("/studio")}
<main>
  <div class="pageShell">
    <figure class="pageHeroArtwork" data-scroll-reveal>
      <img class="pageHeroImage" src="${escapeHtml(leadImage.url)}" alt="${escapeHtml(screenshotAlt(project.title, leadImage, 0))}" fetchpriority="high" loading="eager" decoding="async" />
      <figcaption class="projectImageCaption"><span>Project preview</span><span>01 / ${String(galleryImages.length).padStart(2, "0")}</span></figcaption>
    </figure>
    <div class="pageContainer">
      <header class="pageHero" data-scroll-reveal>
        <p class="pageKicker">${escapeHtml(statusLabel[project.status] ?? project.status)}${kindLabel}</p>
        <h1 class="pageTitle">${safeTitle}</h1>
        ${project.description ? `<p class="pageCopy">${escapeHtml(project.description)}</p>` : ""}
      </header>
    </div>
  </div>
  <div class="pageContainer">
    <section class="pageSection" data-scroll-reveal>
      <div class="pageSplit">
        <div>
          ${project.summary ? `<h2 class="pageSectionTitle">Summary</h2><p class="pageCopy pageSpacer">${escapeHtml(project.summary)}</p>` : ""}
          ${project.body ? `<h2 class="pageSectionTitle pageSpacerLg">Details</h2><p class="pageCopy pageSpacer pagePreWrap">${escapeHtml(project.body)}</p>` : ""}
          ${project.updates_future_plans ? `<h2 class="pageSectionTitle pageSpacerLg">Updates &amp; Future Plans</h2><p class="pageCopy pageSpacer pagePreWrap">${escapeHtml(project.updates_future_plans)}</p>` : ""}
        </div>
        <aside>${asideHtml}</aside>
      </div>
    </section>
    <section class="pageSection pageGallerySection" aria-labelledby="project-gallery-title" data-scroll-reveal>
      <header class="pageSectionHeader">
        <p class="pageKicker">Selected views</p>
        <h2 id="project-gallery-title" class="pageSectionTitle">Inside the work</h2>
      </header>
      <div class="galleryGrid" data-count="${supportingImages.length}">
        ${supportingImages.map((asset, index) => {
          const imageIndex = index + 1;
          return `<figure class="galleryItem" data-scroll-reveal><button class="galleryOpen" type="button" aria-label="View full image: ${escapeHtml(screenshotAlt(project.title, asset, imageIndex))}" data-full-image="${escapeHtml(asset.url)}" data-image-alt="${escapeHtml(screenshotAlt(project.title, asset, imageIndex))}"><img class="galleryImage" src="${escapeHtml(asset.url)}" alt="" loading="lazy" decoding="async" /></button><figcaption class="galleryCaption"><span>Project view</span><span>${String(imageIndex + 1).padStart(2, "0")} / ${String(galleryImages.length).padStart(2, "0")}</span></figcaption></figure>`;
        }).join("")}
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
        .select("id, url, type, meta, created_at")
        .eq("project_id", project.id)
        .eq("type", "image")
        .order("created_at", { ascending: true });
      if (assets) {
        screenshots = (assets as AssetRow[])
          .filter((asset) => safeHttpUrl(asset.url) !== null)
          .sort((a, b) => {
            const order = (asset: AssetRow) => typeof asset.meta?.gallery_order === "number" ? asset.meta.gallery_order : Number.MAX_SAFE_INTEGER;
            return order(a) - order(b) || Date.parse(a.created_at) - Date.parse(b.created_at);
          });
      }
    } catch {
      // The public page below requires at least two usable screenshots.
    }

    if (screenshots.length < 2) {
      return new Response(notFoundHtml(slug), {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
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
