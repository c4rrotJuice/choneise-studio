import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/components/site/chrome";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Products",
  description: "Products from Choneise Studio.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: `Products | ${siteConfig.name}`,
    description: "Products from Choneise Studio.",
    url: "/products",
    images: [siteConfig.ogImage],
  },
};

export default function ProductsPage() {
  return (
    <main>
      <SiteNav active="/products" />
      <SiteFooter />
    </main>
  );
}
