import type { Metadata } from "next";
import { PublicProductsPage } from "@/components/site/public-products-page";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Products",
  description: "Public products and projects from Choneise Studio.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: `Products | ${siteConfig.name}`,
    description: "Public products and projects from Choneise Studio.",
    url: "/products",
    images: [siteConfig.ogImage],
  },
};

export default function ProductsPage() {
  return <PublicProductsPage active="/products" />;
}
