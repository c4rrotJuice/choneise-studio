import type { Metadata } from "next";
import { PublicProjectListing } from "@/components/site/public-products-page";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Studio Projects",
  description: "Public projects from Choneise Studio that are not client or in-house work.",
  alternates: { canonical: "/studio" },
  openGraph: {
    title: `Studio Projects | ${siteConfig.name}`,
    description: "Public projects from Choneise Studio that are not client or in-house work.",
    url: "/studio",
    images: [siteConfig.ogImage],
  },
};

export default function StudioPage() {
  return (
    <PublicProjectListing
      active="/studio"
      category="other"
      kicker="Studio work"
      title="More from the studio."
      description="Public projects, experiments, and platform work beyond client projects and in-house products."
      sectionTitle="Other public projects"
      emptyTitle="No other public projects yet"
      emptyCopy="Other public studio work will appear here when it is published."
    />
  );
}
