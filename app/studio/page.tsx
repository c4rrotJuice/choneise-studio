import type { Metadata } from "next";
import { PublicProductsPage } from "@/components/site/public-products-page";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Studio Products",
  description: "Public products and projects from Choneise Studio.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: `Studio Products | ${siteConfig.name}`,
    description: "Public products and projects from Choneise Studio.",
    url: "/products",
    images: [siteConfig.ogImage],
  },
};

export default function StudioPage() {
  return <PublicProductsPage active="/products" />;
}
