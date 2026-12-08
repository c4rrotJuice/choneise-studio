import { createPublicProjectListing } from "./_lib/public-project-listing";

export const onRequestGet = createPublicProjectListing({
  route: "/work",
  category: "client",
  title: "Work",
  description: "Public client projects by Choneise Studio.",
  kicker: "Client work",
  heading: "Made with clients, for real work.",
  intro: "Selected public projects built with businesses and organizations.",
  sectionTitle: "Selected client projects",
  emptyTitle: "No public client projects yet",
  emptyCopy: "Client projects will appear here when they are marked public.",
});
