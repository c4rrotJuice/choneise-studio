import type { Metadata } from "next";
import { PublicProjectListing } from "@/components/site/public-products-page";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Work",
  description: "Public client projects by Choneise Studio.",
  alternates: { canonical: "/work" },
  openGraph: {
    title: `Work | ${siteConfig.name}`,
    description: "Public client projects by Choneise Studio.",
    url: "/work",
    images: [siteConfig.ogImage],
  },
};

export default function WorkPage() {
  return (
    <PublicProjectListing
      active="/work"
      category="client"
      kicker="Client work"
      title="Made with clients, for real work."
      description="Selected public projects built with businesses and organizations."
      sectionTitle="Selected client projects"
      emptyTitle="No public client projects yet"
      emptyCopy="Client projects will appear here when they are marked public."
    />
  );
}
