import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Work",
  description: "Work from Choneise Studio.",
  alternates: { canonical: "/work" },
  openGraph: {
    title: `Work | ${siteConfig.name}`,
    description: "Work from Choneise Studio.",
    url: "/work",
    images: [siteConfig.ogImage],
  },
};

export default function WorkPage() {
  return (
    <main>
      <SiteNav active="/work" />
      <SiteFooter />
    </main>
  );
}
