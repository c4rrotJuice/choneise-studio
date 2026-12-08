import type { ProjectCardProps } from "@/components/project/project-card";

export const navLinks = [
  { label: "Work", href: "/work" },
  { label: "Products", href: "/products" },
  { label: "Services", href: "/#services" },
  { label: "Studio", href: "/studio" },
  { label: "About", href: "/about" },
] as const;

export const featuredProjects: readonly ProjectCardProps[] = [
  {
    description:
      "Convert grades across different systems. Simple, accurate, useful.",
    href: "/studio/grade-converter",
    kind: "Tool",
    status: "Live",
    title: "Grade Converter",
    version: "v1.0.2",
  },
  {
    description: "A personal dev portfolio and playground for web experiments.",
    href: "/studio/runete-dev",
    kind: "Tool",
    status: "Building",
    title: "runete.dev",
    version: "v0.2.0",
  },
  {
    description:
      "A focused writing tool for drafts, notes, and long-form thinking.",
    href: "/studio/writior",
    kind: "Experiment",
    status: "Building",
    title: "Writior",
    version: "v0.1.0",
  },
  {
    description:
      "A minimal writing space for quiet notes, drafts, and public thinking.",
    href: "/studio/quiet-journal",
    kind: "Experiment",
    status: "Dormant",
    title: "Quiet Journal",
    version: "v0.1.0",
  },
];

export const currentBuilds = [
  {
    label: "Now",
    title: "Sharpening small public tools",
    copy: "Improving utility, copy, and release quality for the studio's first live products.",
  },
  {
    label: "Next",
    title: "Packaging reusable systems",
    copy: "Turning repeated product patterns into stable components, templates, and internal tooling.",
  },
  {
    label: "Exploring",
    title: "Language-aware workflows",
    copy: "Testing practical multilingual interfaces for learning, publishing, and everyday web tasks.",
  },
] as const;

export const philosophyPrinciples = [
  {
    title: "Build useful things",
    copy: "Start with a clear job, keep the interface honest, and ship work that earns its place.",
  },
  {
    title: "Own the system",
    copy: "Treat product, design, code, operations, and maintenance as one connected responsibility.",
  },
  {
    title: "Move deliberately",
    copy: "Choose slower decisions when they protect quality, focus, and long-term ownership.",
  },
] as const;

export const footerColumns = [
  {
    title: "Studio",
    links: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Projects",
    links: [
      { label: "Public Products", href: "/studio" },
      { label: "Current Builds", href: "/#current-builds" },
    ],
  },
  {
    title: "Tools",
    links: [
      { label: "Grade Converter", href: "/studio/grade-converter" },
      { label: "Fee Calculator", href: "/studio/fee-calculator" },
    ],
  },
  {
    title: "Products",
    links: [
      { label: "Explorer", href: "/studio/multilingual-explorer" },
      { label: "Journal", href: "/studio/quiet-journal" },
    ],
  },
  {
    title: "Notes",
    links: [
      { label: "Philosophy", href: "/about#philosophy" },
      { label: "Updates", href: "/#current-builds" },
    ],
  },
] as const;
