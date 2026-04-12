import type { Metadata } from "next";
import AboutPageClient from "./AboutPageClient";

export const metadata: Metadata = {
  title: "About — AI SHARE",
  description:
    "Learn about AI SHARE, GRAIL, our mission, team, FAQs, and how to get in touch.",
};

export default function AboutPage() {
  return <AboutPageClient />;
}
