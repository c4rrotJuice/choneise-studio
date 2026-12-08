import { createPublicProjectListing } from "../_lib/public-project-listing";

export const onRequestGet = createPublicProjectListing({
  route: "/studio",
  category: "other",
  title: "Studio Projects",
  description: "Public projects from Choneise Studio beyond client work and in-house products.",
  kicker: "Studio work",
  heading: "More from the studio.",
  intro: "Public projects, experiments, and platform work beyond client projects and in-house products.",
  sectionTitle: "Other public projects",
  emptyTitle: "No other public projects yet",
  emptyCopy: "Other public studio work will appear here when it is published.",
});
