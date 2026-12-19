import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resources, Scenario Matrix & Citation Studio | AI SHARE",
  description:
    "Guides, interactive scenario comparison matrices, classroom case-packet exports, BibTeX/RIS/APA 7th citations, and Markdown survey codebooks for AI SHARE.",
};

export default function ResourcesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
