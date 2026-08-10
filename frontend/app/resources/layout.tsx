import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resources & Documentation — AI SHARE",
  description:
    "Guides and export options for using AI SHARE in research and analysis.",
};

export default function ResourcesLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
