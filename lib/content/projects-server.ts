import { createClient } from "@/lib/supabase/server";
import type { ProjectCardProps } from "@/components/project/project-card";
import type { PortfolioCategory } from "@/lib/api/projects";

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
      .select("slug, title, description, status, kind, version")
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

    return data.map((row) => ({
      description: row.description ?? "",
      href: projectHref(row.slug),
      kind: row.kind ?? "",
      status: row.status as ProjectCardProps["status"],
      title: row.title,
      version: row.version ?? "",
    }));
  } catch (err) {
    console.warn("getFeaturedProjects: unexpected error", err);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Published projects (for /products listing)
// ---------------------------------------------------------------------------

export type PublishedProject = {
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
        "slug, title, description, status, kind, portfolio_category, version, summary, hosting_stack, tech_stack",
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

    return data as PublishedProject[];
  } catch (err) {
    console.warn("getPublishedProjects: unexpected error", err);
    return [];
  }
}
