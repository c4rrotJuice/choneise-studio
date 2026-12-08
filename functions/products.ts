import { createPublicProjectListing } from "./_lib/public-project-listing";

export const onRequestGet = createPublicProjectListing({
  route: "/products",
  category: "in_house",
  title: "Products",
  description: "Public in-house products built and owned by Choneise Studio.",
  kicker: "In-house products",
  heading: "Products built in-house.",
  intro: "Independent products created and owned by Choneise Studio.",
  sectionTitle: "Our products",
  emptyTitle: "No public in-house products yet",
  emptyCopy: "In-house products will appear here when they are marked public.",
});
