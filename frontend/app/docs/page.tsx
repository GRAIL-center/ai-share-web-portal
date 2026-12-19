import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Documentation | AI SHARE",
  description:
    "Metadata schema, scenario comparison matrix, citation and survey codebook exports, coding procedures, and data rights.",
};

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <article className="prose prose-stone max-w-none space-y-6 text-[#374151]">
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-[#1f2937]">
            Documentation
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#4b5563]">
            This page provides the metadata schema (codebook), academic citation
            and codebook export guide, coding procedures, and data-rights
            boundaries for AI SHARE. For beta, content is embedded here; it can
            later be sourced from{" "}
            <code className="rounded bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-sm text-[#1f2937]">
              docs/schema.md
            </code>{" "}
            and{" "}
            <code className="rounded bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-sm text-[#1f2937]">
              docs/contributing.md
            </code>
            .
          </p>
        </header>

        <section
          aria-labelledby="docs-citation-codebook"
          className="rounded-2xl border border-[#c7d2fe] bg-[#eef2ff] p-5"
        >
          <h2
            id="docs-citation-codebook"
            className="text-lg font-bold text-[#1f2937]"
          >
            Academic Citations &amp; Survey Codebook Studio
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#374151]">
            Researchers can export AI SHARE studies and filtered survey items as{" "}
            <strong>BibTeX</strong> (<code>@article</code> /{" "}
            <code>@techreport</code>), <strong>RIS</strong> (<code>JOUR</code>{" "}
            / <code>RPRT</code>), <strong>APA 7th</strong> references, and{" "}
            <strong>GitHub-Flavored Markdown (GFM) Survey Codebooks</strong>{" "}
            ready for pre-analysis plan appendices.
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[#374151]">
            <li>
              <strong>Direct from Database exports:</strong> Download filtered{" "}
              <code>questions.json</code> or <code>questions.csv</code> from{" "}
              <Link
                href="/database"
                className="font-semibold text-[#4338ca] underline underline-offset-2 hover:text-[#3730a3]"
              >
                Database Explorer
              </Link>{" "}
              and upload or paste it into the Studio for instant client-side
              conversion.
            </li>
            <li>
              <strong>Standardized codebook fields:</strong> Variable/question
              ID, exact question wording, response scale/options, respondent
              group, country/geography, survey year, topic/technology tags,
              source study, and BibTeX citation key (<code>@key</code>).
            </li>
            <li>
              <strong>Safe formatting:</strong> Automatically escapes GFM pipes,
              newlines, and HTML tags, strips spreadsheet formula-injection
              prefixes, and excludes internal-only coder columns.
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/resources?tab=citations"
              className="inline-flex items-center justify-center rounded-full bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              Open Citation &amp; Codebook Studio
            </Link>
            <Link
              href="/scenarios"
              className="inline-flex items-center justify-center rounded-full border border-[#4f46e5] bg-white px-4 py-2 text-sm font-semibold text-[#4338ca] transition-colors hover:bg-[#f5f5ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              Open Scenario Matrix
            </Link>
            <Link
              href="/resources?tab=export"
              className="inline-flex items-center justify-center rounded-full border border-[#4f46e5] bg-white px-4 py-2 text-sm font-semibold text-[#4338ca] transition-colors hover:bg-[#f5f5ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              View Export Workflow
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="docs-scenario-matrix"
          className="rounded-2xl border border-[#d1d5db] bg-white p-5"
        >
          <h2
            id="docs-scenario-matrix"
            className="text-lg font-bold text-[#1f2937]"
          >
            Scenario Comparison Matrix &amp; Classroom Case-Packet Export
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#374151]">
            Instructors, students, and researchers can select between 2 and 6 AI
            SHARE scenarios on{" "}
            <Link
              href="/scenarios"
              className="font-semibold text-[#4338ca] underline underline-offset-2 hover:text-[#3730a3]"
            >
              /scenarios
            </Link>{" "}
            or the{" "}
            <Link
              href="/resources?tab=scenarios"
              className="font-semibold text-[#4338ca] underline underline-offset-2 hover:text-[#3730a3]"
            >
              Resources Scenario Matrix tab
            </Link>{" "}
            to compare governance dimensions, affected stakeholders, risk
            factors, and survey constructs side by side. Exports generate a
            self-contained GitHub-Flavored Markdown discussion guide (with
            APA 7th and BibTeX citations) and an RFC 4180 CSV matrix with
            spreadsheet formula-injection protection.
          </p>
        </section>

        <section aria-labelledby="docs-schema" className="space-y-3">
          <h2 id="docs-schema" className="text-2xl font-bold text-[#1f2937]">
            Metadata schema
          </h2>
          <p className="leading-relaxed">
            AI SHARE organizes data at three levels: <strong>Paper</strong>,{" "}
            <strong>Survey</strong>, and <strong>Question</strong>.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Paper / Study</strong>: Document ID, DOI, title, authors,
              year, source organization, region/country (if at paper level).
              Internal status fields are not exposed on the public portal.
            </li>
            <li>
              <strong>Survey</strong>: Linked to a paper. Country, fieldwork
              date, sample size.
            </li>
            <li>
              <strong>Question</strong>: Linked to a survey or paper. Question
              text, response options/scale, category/topic tags, and percentages
              (agreement/neutral/disagreement) when available.
            </li>
          </ul>
          <p className="leading-relaxed">
            The portal normalizes Airtable field names into stable API fields
            (e.g.{" "}
            <code className="rounded bg-[#f3f4f6] px-1 py-0.5 font-mono text-sm">
              question_text
            </code>
            ,{" "}
            <code className="rounded bg-[#f3f4f6] px-1 py-0.5 font-mono text-sm">
              country
            </code>
            ,{" "}
            <code className="rounded bg-[#f3f4f6] px-1 py-0.5 font-mono text-sm">
              year
            </code>
            ) so that consumers get a consistent schema regardless of base
            column names.
          </p>
        </section>

        <section aria-labelledby="docs-coding" className="space-y-3">
          <h2 id="docs-coding" className="text-2xl font-bold text-[#1f2937]">
            Coding procedures
          </h2>
          <p className="leading-relaxed">
            Coders read papers and survey documents and enter structured
            information into Airtable. Decisions about how to map free-text
            (e.g. response scales, topics) into categories follow
            project-specific coding guidelines maintained by the research team.
            The web portal is read-only and does not alter coding procedures.
          </p>
        </section>

        <section aria-labelledby="docs-contributing" className="space-y-3">
          <h2
            id="docs-contributing"
            className="text-2xl font-bold text-[#1f2937]"
          >
            Best practices for contributing new studies
          </h2>
          <p className="leading-relaxed">To add a new paper to AI SHARE:</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Obtain access to the project Airtable base (contact the team).
            </li>
            <li>
              Create a record in the Paper-level table with DOI, title, authors,
              year, source, and country/region as applicable.
            </li>
            <li>
              Add Survey-level records linked to the paper (country, fieldwork
              date, sample size).
            </li>
            <li>
              Add Question-level records linked to the survey or paper (question
              text, scale, category/topic, and any percentage breakdowns).
            </li>
            <li>
              Do not expose internal fields (coder names, status, deadlines) in
              any public-facing export.
            </li>
          </ol>
        </section>

        <section aria-labelledby="docs-limitations" className="space-y-3">
          <h2
            id="docs-limitations"
            className="text-2xl font-bold text-[#1f2937]"
          >
            Data limitations &amp; quality notes
          </h2>
          <p className="leading-relaxed">
            The dataset is curated by humans and may have gaps, delays, or
            inconsistencies. Country and year are derived from paper or survey
            metadata where available. Categories and topics may vary across
            studies. The portal is provided as a beta for exploration and
            export; always verify critical values against original sources when
            citing.
          </p>
        </section>

        <section aria-labelledby="docs-rights" className="space-y-3">
          <h2 id="docs-rights" className="text-2xl font-bold text-[#1f2937]">
            License &amp; data rights
          </h2>
          <p className="leading-relaxed">
            The project-owned source code and original documentation in the AI
            SHARE web portal repository are licensed under the{" "}
            <strong>Apache License 2.0</strong>. This license does{" "}
            <strong>not</strong> grant rights to indexed survey instruments or
            question wording, cited papers or reports, third-party source files
            or datasets, or other externally sourced content. Those materials
            remain subject to the rights and terms of their respective owners;
            availability through the portal or an export does not by itself
            authorize reuse.
          </p>
        </section>
      </article>
    </div>
  );
}
