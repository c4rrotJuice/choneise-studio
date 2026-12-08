import type { Metadata } from "next";
import { PublicProjectListing } from "@/components/site/public-products-page";
import { siteConfig } from "../metadata";

export const metadata: Metadata = {
  title: "Products",
  description: "Public in-house products built and owned by Choneise Studio.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: `Products | ${siteConfig.name}`,
    description: "Public in-house products built and owned by Choneise Studio.",
    url: "/products",
    images: [siteConfig.ogImage],
  },
};

export default function ProductsPage() {
  return (
    <PublicProjectListing
      active="/products"
      category="in_house"
      kicker="In-house products"
      title="Products built in-house."
      description="Independent products created and owned by Choneise Studio."
      sectionTitle="Our products"
      emptyTitle="No public in-house products yet"
      emptyCopy="In-house products will appear here when they are marked public."
    />
  );
}
