import { createClient } from "@/lib/supabase/server";
import type { ProjectCardProps } from "@/components/project/project-card";
import type { PortfolioCategory } from "@/lib/api/projects";

type PublicProjectImage = NonNullable<ProjectCardProps["image"]>;

type ProjectImageOwner = { id: string; title: string };

/** Fetch a small set of real project screenshots for public portfolio views. */
async function getProjectImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projects: readonly ProjectImageOwner[],
): Promise<Map<string, PublicProjectImage[]>> {
  const imagesByProject = new Map<string, PublicProjectImage[]>();
  if (projects.length === 0) return imagesByProject;

  const titleById = new Map(projects.map((project) => [project.id, project.title]));
  const { data, error } = await supabase
    .from("assets")
    .select("project_id, url, meta")
    .in("project_id", projects.map((project) => project.id))
    .eq("type", "image")
    .order("created_at", { ascending: true });

  if (error || !data) {
    console.warn("getProjectImages: asset query failed", error?.message);
    return imagesByProject;
  }

  for (const asset of data) {
    if (!asset.project_id) continue;

    const projectImages = imagesByProject.get(asset.project_id) ?? [];
    if (projectImages.length >= 4) continue;

    const metadata =
      asset.meta && typeof asset.meta === "object" && !Array.isArray(asset.meta)
        ? (asset.meta as Record<string, unknown>)
        : {};
    const explicitAlt = typeof metadata.alt === "string" ? metadata.alt.trim() : "";
    const fileName = typeof metadata.file_name === "string" ? metadata.file_name.trim() : "";
    const projectTitle = titleById.get(asset.project_id) ?? "Project";

    projectImages.push({
      src: asset.url,
      alt: explicitAlt || (fileName ? `${projectTitle}: ${fileName}` : `${projectTitle} project view ${projectImages.length + 1}`),
    });
    imagesByProject.set(asset.project_id, projectImages);
  }

  return imagesByProject;
}

/**
 * Public project cards link to the matching detail route under /studio.
 */
function projectHref(slug: string): string {
  return `/studio/${slug}`;
}

/**
 * Fetch projects for public display.
 * Returns ProjectCardProps[] directly from the database.
 * Falls back to an empty array on any error (caller should provide hardcoded fallback).
 */
export async function getFeaturedProjects(): Promise<ProjectCardProps[]> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("projects")
      .select("id, slug, title, description, status, kind, version")
      .eq("public", true)
      .in("status", ["Live", "Building", "Experiment", "Dormant"])
      .order("created_at", { ascending: false });

    if (error || !data) {
      console.warn(
        "getFeaturedProjects: Supabase query failed",
        error?.message,
      );
      return [];
    }

    const imagesByProject = await getProjectImages(supabase, data);

    return data.flatMap((row) => {
      const screenshots = imagesByProject.get(row.id) ?? [];
      if (screenshots.length < 2) return [];

      return [{
        description: row.description ?? "",
        href: projectHref(row.slug),
        image: screenshots[0],
        kind: row.kind ?? "",
        status: row.status as ProjectCardProps["status"],
        title: row.title,
        version: row.version ?? "",
      }];
    });
  } catch (err) {
    console.warn("getFeaturedProjects: unexpected error", err);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Published projects (for /products listing)
// ---------------------------------------------------------------------------

export type PublishedProject = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: string;
  kind: string | null;
  portfolio_category: PortfolioCategory;
  version: string | null;
  summary: string | null;
  hosting_stack: Record<string, unknown> | null;
  tech_stack: unknown[] | null;
  screenshots: PublicProjectImage[];
};

/**
 * Fetch public projects for one portfolio section.
 * Visibility is controlled by `public`; ownership/audience is controlled by
 * `portfolio_category` so `kind` can continue describing the project format.
 * Returns an empty array on error (caller should handle empty state).
 */
export async function getPublishedProjects(
  portfolioCategory: PortfolioCategory,
): Promise<PublishedProject[]> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("projects")
      .select(
        "id, slug, title, description, status, kind, portfolio_category, version, summary, hosting_stack, tech_stack",
      )
      .eq("public", true)
      .eq("portfolio_category", portfolioCategory)
      .order("created_at", { ascending: false });

    if (error || !data) {
      console.warn(
        "getPublishedProjects: Supabase query failed",
        error?.message,
      );
      return [];
    }

    const imagesByProject = await getProjectImages(supabase, data);

    return data.flatMap((row) => {
      const screenshots = imagesByProject.get(row.id) ?? [];
      if (screenshots.length < 2) return [];

      return [{ ...row, screenshots } as PublishedProject];
    });
  } catch (err) {
    console.warn("getPublishedProjects: unexpected error", err);
    return [];
  }
}
