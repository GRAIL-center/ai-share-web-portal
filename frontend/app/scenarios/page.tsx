import type { Metadata } from "next";
import Link from "next/link";
import ScenarioMatrixStudio from "../resources/ScenarioMatrixStudio";

export const metadata: Metadata = {
  title: "Scenario Comparison Matrix & Classroom Case-Packets | AI SHARE",
  description:
    "Compare AI SHARE governance scenarios, stakeholder impacts, risk factors, and survey constructs side by side, and export Markdown classroom discussion guides and CSV matrices.",
};

export default function ScenariosPage() {
  return (
    <div className="min-h-[60vh] bg-[#f9fafb] pb-16 pt-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#4b5563]"
        >
          <Link
            href="/"
            className="font-medium text-[#4338ca] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          >
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/resources"
            className="font-medium text-[#4338ca] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          >
            Resources
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-semibold text-[#1f2937]">
            Scenario Comparison Matrix
          </span>
        </nav>

        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-[#1f2937] md:text-4xl">
            Scenario Comparison Matrix &amp; Classroom Case-Packets
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#4b5563]">
            Compare ethical and governance dimensions, affected stakeholders,
            risk factors, and survey measurement choices across AI SHARE
            scenarios, then export a Markdown seminar guide or CSV matrix.
          </p>
        </header>

        <ScenarioMatrixStudio />
      </div>
    </div>
  );
}
