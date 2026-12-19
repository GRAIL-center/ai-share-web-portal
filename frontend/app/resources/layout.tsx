import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resources, Citations & Codebook Studio — AI SHARE",
  description:
    "Guides, BibTeX/RIS/APA 7th academic citation exports, and Markdown survey codebook generation for AI SHARE.",
};

export default function ResourcesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
