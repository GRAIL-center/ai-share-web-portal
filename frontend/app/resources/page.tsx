"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

const API_BASE = "http://localhost:8000";

type TabId = "guides" | "api" | "export";

const ACTIVE_TAB =
  "flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#1f2937] shadow-sm";
const INACTIVE_TAB =
  "flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-[#4b5563] transition-colors hover:bg-white/60";

function BookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c1.52 0 2.98.412 4.25 1.18V6.042zM18 3.75a8.967 8.967 0 00-6 2.292v14.25A8.987 8.987 0 0018 18c1.52 0 2.98.412 4.25 1.18V4.992c-.88-.322-1.84-.492-2.75-.492v.25z" />
    </svg>
  );
}

function CodeBracketsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="m16 18 6-6-6-6" />
      <path d="m8 6-6 6 6 6" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
    </svg>
  );
}

function ExternalLinkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
    </svg>
  );
}

function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  );
}

function LightbulbIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
    </svg>
  );
}

const EXAMPLE_RESPONSE = `{
  "questions": [
    {
      "id": "recXXX",
      "question_text_snippet": "...",
      "country": "United States",
      "year": 2023,
      "category": "Ethics",
      "paper_id": "recYYY",
      "paper_title": "Study title"
    }
  ],
  "total": 9795,
  "page": 1,
  "page_size": 20
}`;

const FETCH_EXAMPLE = `// Fetch ethics-related questions (topic filter)
fetch('${API_BASE}/api/questions?search=ethics&limit=10&page=1')
  .then(response => response.json())
  .then(data => console.log(data.questions));`;

function GuideCard({
  badge,
  minutes,
  title,
  description,
  href,
}: {
  badge: string;
  minutes: string;
  title: string;
  description: string;
  href: string;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#5e5ce6] hover:shadow-md hover:bg-[#f5f5ff]">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-[#e9e8fd] px-3 py-1 text-xs font-medium text-[#5e5ce6]">{badge}</span>
        <span className="text-xs text-[#6b7280]">{minutes}</span>
      </div>
      <h3 className="mt-4 text-lg font-semibold text-[#1f2937]">{title}</h3>
      <p className="mt-2 flex-1 text-sm text-[#4b5563]">{description}</p>
      <Link
        href={href}
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#5e5ce6] hover:text-[#4f4dd4]"
      >
        Read Guide
        <ExternalLinkIcon className="h-4 w-4" />
      </Link>
    </div>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-[#e5e7eb] bg-[#f9fafb] p-4 text-left text-xs leading-relaxed text-[#374151] md:text-sm">
      <code>{children}</code>
    </pre>
  );
}

function EndpointCard({
  method,
  path,
  title,
  children,
}: {
  method: string;
  path: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#5e5ce6] hover:shadow-md">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-[#5e5ce6] px-2 py-0.5 font-mono text-xs font-semibold text-white">{method}</span>
        <code className="font-mono text-sm text-[#1f2937]">
          {API_BASE}
          {path}
        </code>
      </div>
      <h3 className="mt-3 text-base font-semibold text-[#1f2937]">{title}</h3>
      <div className="mt-3 text-sm text-[#4b5563]">{children}</div>
    </div>
  );
}

export default function ResourcesPage() {
  const [tab, setTab] = useState<TabId>("guides");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q === "api" || q === "export" || q === "guides") {
      setTab(q);
    }
  }, []);

  const setTabAndUrl = (next: TabId) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "guides") {
      url.searchParams.delete("tab");
    } else {
      url.searchParams.set("tab", next);
    }
    window.history.replaceState({}, "", url.pathname + url.search);
  };

  return (
    <div className="min-h-[60vh] bg-[#f9fafb] pb-16 pt-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#1f2937] md:text-4xl">Resources &amp; Documentation</h1>
          <p className="mx-auto mt-3 max-w-2xl text-[#4b5563]">
            Everything you need to effectively use AI SHARE for your research and analysis
          </p>
        </header>

        <div className="mt-10 flex justify-center">
          <div className="inline-flex rounded-full border border-[#e5e7eb] bg-[#eef0f3] p-1.5">
            <button type="button" onClick={() => setTabAndUrl("guides")} className={tab === "guides" ? ACTIVE_TAB : INACTIVE_TAB}>
              <BookIcon className="h-4 w-4" />
              Guides
            </button>
            <button type="button" onClick={() => setTabAndUrl("api")} className={tab === "api" ? ACTIVE_TAB : INACTIVE_TAB}>
              <CodeBracketsIcon className="h-4 w-4" />
              API
            </button>
            <button type="button" onClick={() => setTabAndUrl("export")} className={tab === "export" ? ACTIVE_TAB : INACTIVE_TAB}>
              <DownloadIcon className="h-4 w-4" />
              Export
            </button>
          </div>
        </div>

        {tab === "guides" && (
          <div className="mt-12 space-y-12">
            <div>
              <h2 className="text-center text-2xl font-bold text-[#1f2937]">Research Guides &amp; Tutorials</h2>
              <p className="mx-auto mt-2 max-w-2xl text-center text-[#4b5563]">
                Learn how to make the most of AI SHARE with our comprehensive guides and tutorials
              </p>
              <div className="mt-8 grid gap-6 sm:grid-cols-2">
                <GuideCard
                  badge="Tutorial"
                  minutes="5 min"
                  title="Getting Started with AI SHARE"
                  description="Learn the basics of searching and filtering the database."
                  href="/search"
                />
                <GuideCard
                  badge="Guide"
                  minutes="15 min"
                  title="Best Practices for Survey Design"
                  description="Evidence-based guidance for creating effective AI surveys."
                  href="/docs"
                />
                <GuideCard
                  badge="Tutorial"
                  minutes="10 min"
                  title="Comparing Questions Across Studies"
                  description="How to identify and analyze similar questions from different sources."
                  href="/database"
                />
                <GuideCard
                  badge="Guide"
                  minutes="8 min"
                  title="Understanding Response Types"
                  description="A comprehensive overview of different survey response formats."
                  href="/docs"
                />
              </div>
            </div>

            <div className="flex flex-col gap-6 rounded-2xl border border-[#c7d2fe]/60 bg-[#e9e8fd]/80 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#5e5ce6] shadow-sm">
                  <LightbulbIcon className="h-6 w-6" />
                </span>
                <p className="text-sm text-[#374151]">
                  Need help getting started? Review our contributor documentation or reach out for assistance.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/docs"
                  className="inline-flex items-center justify-center rounded-full bg-[#5e5ce6] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#4f4dd4]"
                >
                  View documentation
                </Link>
                <Link
                  href="/about"
                  className="inline-flex items-center justify-center rounded-full border border-[#5e5ce6] bg-white px-5 py-2.5 text-sm font-medium text-[#5e5ce6] transition-colors hover:bg-[#f5f5ff]"
                >
                  Contact
                </Link>
              </div>
            </div>
          </div>
        )}

        {tab === "api" && (
          <div className="mt-12 space-y-10">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#1f2937]">API reference</h2>
              <p className="mx-auto mt-2 max-w-2xl text-[#4b5563]">
                Read-only JSON API for survey questions and research papers. In development, the base URL is{" "}
                <code className="rounded bg-[#e5e7eb] px-1.5 py-0.5 font-mono text-sm">{API_BASE}</code>
                . The same routes are available through the portal via Next.js rewrites at <code className="rounded bg-[#e5e7eb] px-1.5 py-0.5 font-mono text-sm">/api/*</code> when you use the web app (cookies apply if the portal gate is enabled).
              </p>
            </div>

            <div className="space-y-6">
              <EndpointCard method="GET" path="/api/questions" title="List survey questions (optional filters)">
                <ul className="mt-2 list-inside list-disc space-y-1">
                  <li>
                    <code className="text-[#1f2937]">q</code> — keyword search in question text
                  </li>
                  <li>
                    <code className="text-[#1f2937]">search</code> — topic filter: <code>ethics</code>, <code>privacy</code>, <code>bias</code>,{" "}
                    <code>governance</code>, or <code>safety</code> (case-insensitive)
                  </li>
                  <li>
                    <code className="text-[#1f2937]">country</code>, <code className="text-[#1f2937]">year_min</code>,{" "}
                    <code className="text-[#1f2937]">year_max</code>, <code className="text-[#1f2937]">category</code>,{" "}
                    <code className="text-[#1f2937]">source</code> — optional filters
                  </li>
                  <li>
                    <code className="text-[#1f2937]">page</code> — page number (default: 1)
                  </li>
                  <li>
                    <code className="text-[#1f2937]">page_size</code> — items per page (default: 20, max: 100)
                  </li>
                  <li>
                    <code className="text-[#1f2937]">limit</code> — optional; when set, caps page size (1–100)
                  </li>
                </ul>
                <p className="mt-3 font-medium text-[#1f2937]">Example response</p>
                <CodeBlock>{EXAMPLE_RESPONSE}</CodeBlock>
              </EndpointCard>

              <EndpointCard method="GET" path="/api/questions/:id" title="Question detail (Airtable record id)">
                <p>
                  Returns full fields for one question, including <code className="rounded bg-[#f3f4f6] px-1">question_text</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">question_text_snippet</code>, <code className="rounded bg-[#f3f4f6] px-1">country</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">year</code>, <code className="rounded bg-[#f3f4f6] px-1">category</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">paper_id</code>, <code className="rounded bg-[#f3f4f6] px-1">paper_title</code>, plus{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">response_scale</code>, <code className="rounded bg-[#f3f4f6] px-1">paper_doi</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">percentages</code>, and related metadata when present.
                </p>
              </EndpointCard>

              <EndpointCard method="GET" path="/api/papers" title="List research papers / studies">
                <ul className="mt-2 list-inside list-disc space-y-1">
                  <li>
                    <code className="text-[#1f2937]">q</code> — keyword search (e.g. title)
                  </li>
                  <li>
                    <code className="text-[#1f2937]">country</code>, <code className="text-[#1f2937]">year_min</code>,{" "}
                    <code className="text-[#1f2937]">year_max</code>, <code className="text-[#1f2937]">source</code>
                  </li>
                  <li>
                    <code className="text-[#1f2937]">page</code>, <code className="text-[#1f2937]">page_size</code> — pagination (defaults match questions)
                  </li>
                </ul>
                <p className="mt-3">
                  Each summary includes <code className="rounded bg-[#f3f4f6] px-1">id</code> (Airtable record id),{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">document_id</code>, <code className="rounded bg-[#f3f4f6] px-1">title</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">year</code>, <code className="rounded bg-[#f3f4f6] px-1">doi</code>,{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">authors</code>, <code className="rounded bg-[#f3f4f6] px-1">country</code>, and related fields when available.
                </p>
              </EndpointCard>

              <EndpointCard method="GET" path="/api/papers/:id" title="Paper detail with linked surveys and questions">
                <p>
                  Returns the paper record plus <code className="rounded bg-[#f3f4f6] px-1">surveys</code> (id, country, fieldwork_date, sample_size) and{" "}
                  <code className="rounded bg-[#f3f4f6] px-1">questions</code> (id, question_text_snippet, category) for that study.
                </p>
              </EndpointCard>

              <EndpointCard method="GET" path="/health" title="Health check">
                <p>
                  Returns <code className="rounded bg-[#f3f4f6] px-1">{`{"status": "ok"}`}</code> when the API process is running.
                </p>
              </EndpointCard>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#1f2937]">Example</h3>
              <CodeBlock>{FETCH_EXAMPLE}</CodeBlock>
            </div>
          </div>
        )}

        {tab === "export" && (
          <div className="mt-12 space-y-10">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#1f2937]">Data export</h2>
              <p className="mx-auto mt-2 max-w-2xl text-[#4b5563]">
                Download filtered question data from Search &amp; Browse (CSV and JSON). Exports use the same filters as the API{" "}
                <code className="rounded bg-[#e5e7eb] px-1.5 py-0.5 font-mono text-sm">/api/export</code> routes.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#5e5ce6] hover:shadow-md hover:bg-[#f5f5ff] cursor-pointer">
                <DocumentIcon className="h-10 w-10 text-[#5e5ce6]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">CSV</h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">Comma-separated values for Excel and data analysis.</p>
                <Link
                  href="/search"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 py-2.5 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f9fafb]"
                >
                  <DownloadIcon className="h-4 w-4" />
                  Export from Search
                </Link>
              </div>
              <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#5e5ce6] hover:shadow-md hover:bg-[#f5f5ff] cursor-pointer">
                <CodeBracketsIcon className="h-10 w-10 text-[#5e5ce6]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">JSON</h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">Structured data for programming and APIs.</p>
                <Link
                  href="/search"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 py-2.5 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f9fafb]"
                >
                  <DownloadIcon className="h-4 w-4" />
                  Export from Search
                </Link>
              </div>
              <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#5e5ce6] hover:shadow-md hover:bg-[#f5f5ff] cursor-pointer">
                <DownloadIcon className="h-10 w-10 text-[#5e5ce6]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">PDF</h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">
                  The portal does not generate PDF exports yet. Use your browser print dialog on individual question or paper pages if you need a printable view.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-[#1f2937]">Export options</h3>
              <ol className="mt-4 space-y-4">
                {[
                  { n: 1, t: "Search & filter", d: "Open Search & Browse and set the filters for the questions you need." },
                  { n: 2, t: "Choose format", d: "Download CSV or JSON using the export actions on the questions tab." },
                  { n: 3, t: "Download", d: "Your file is generated from the backend with the same parameters shown in the UI." },
                ].map((step) => (
                  <li key={step.n} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e9e8fd] text-sm font-semibold text-[#5e5ce6]">
                      {step.n}
                    </span>
                    <div>
                      <p className="font-medium text-[#1f2937]">{step.t}</p>
                      <p className="text-sm text-[#4b5563]">{step.d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl border border-[#c7d2fe]/50 bg-[#e9e8fd]/60 p-6">
              <h3 className="text-lg font-semibold text-[#1f2937]">Citation guidelines</h3>
              <p className="mt-2 text-sm text-[#4b5563]">
                When using AI SHARE data in research, cite the original study and acknowledge the AI SHARE database and GRAIL / Purdue as appropriate for your discipline.
              </p>
              <div className="mt-4 rounded-xl border border-[#e5e7eb] bg-white p-4 font-mono text-xs text-[#374151] md:text-sm">
                AI SHARE Database. Governance and Responsible AI Lab (GRAIL), Purdue University. Include the original paper DOI or citation provided on each record.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
