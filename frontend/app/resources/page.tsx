"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import CitationCodebookStudio from "./CitationCodebookStudio";
import ScenarioMatrixStudio from "./ScenarioMatrixStudio";

type TabId = "guides" | "scenarios" | "citations" | "export";

const RESOURCE_TABS: Array<{ id: TabId; label: string }> = [
  { id: "guides", label: "Guides" },
  { id: "scenarios", label: "Scenario Matrix" },
  { id: "citations", label: "Citations & Codebook" },
  { id: "export", label: "Export" },
];

const ACTIVE_TAB =
  "flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#1f2937] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] sm:px-5 sm:text-sm";
const INACTIVE_TAB =
  "flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] sm:px-5 sm:text-sm";

function BookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c1.52 0 2.98.412 4.25 1.18V6.042zM18 3.75a8.967 8.967 0 00-6 2.292v14.25A8.987 8.987 0 0018 18c1.52 0 2.98.412 4.25 1.18V4.992c-.88-.322-1.84-.492-2.75-.492v.25z" />
    </svg>
  );
}

function QuoteIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
    </svg>
  );
}

function CodeBracketsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m16 18 6-6-6-6" />
      <path d="m8 6-6 6 6 6" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
    </svg>
  );
}

function ExternalLinkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
    </svg>
  );
}

function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  );
}

function GridIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function LightbulbIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
    </svg>
  );
}

function GuideCard({
  badge,
  minutes,
  title,
  description,
  href,
  ctaLabel = "Read Guide",
  onAction,
}: {
  badge: string;
  minutes: string;
  title: string;
  description: string;
  href?: string;
  ctaLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#4f46e5] hover:bg-[#f5f5ff] hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-[#e9e8fd] px-3 py-1 text-xs font-semibold text-[#3730a3]">{badge}</span>
        <span className="text-xs font-medium text-[#4b5563]">{minutes}</span>
      </div>
      <h3 className="mt-4 text-lg font-semibold text-[#1f2937]">{title}</h3>
      <p className="mt-2 flex-1 text-sm text-[#4b5563]">{description}</p>
      {onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[#4338ca] hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
        >
          {ctaLabel}
          <ExternalLinkIcon className="h-4 w-4" />
        </button>
      ) : (
        <Link
          href={href ?? "/docs"}
          className="mt-6 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[#4338ca] hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
        >
          {ctaLabel}
          <ExternalLinkIcon className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

export default function ResourcesPage() {
  const [tab, setTab] = useState<TabId>("guides");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q === "export" || q === "guides" || q === "citations" || q === "scenarios") {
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

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % RESOURCE_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + RESOURCE_TABS.length) % RESOURCE_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = RESOURCE_TABS.length - 1;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      const target = RESOURCE_TABS[nextIndex];
      setTabAndUrl(target.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="min-h-[60vh] bg-[#f9fafb] pb-16 pt-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#1f2937] md:text-4xl">
            Resources &amp; Documentation
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-[#4b5563]">
            Guides, scenario comparison matrices, academic citation exports (BibTeX, RIS, APA 7th), and Markdown survey codebooks for AI SHARE research
          </p>
        </header>

        <div className="mt-8 flex justify-center sm:mt-10">
          <div
            role="tablist"
            aria-label="Resource sections"
            className="inline-flex max-w-full flex-wrap justify-center gap-1 rounded-3xl border border-[#e5e7eb] bg-[#eef0f3] p-1.5 sm:rounded-full"
          >
            {RESOURCE_TABS.map((item, idx) => {
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`resources-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`resources-panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTabAndUrl(item.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={selected ? ACTIVE_TAB : INACTIVE_TAB}
                >
                  {item.id === "guides" ? (
                    <BookIcon className="h-4 w-4 shrink-0" />
                  ) : item.id === "scenarios" ? (
                    <GridIcon className="h-4 w-4 shrink-0" />
                  ) : item.id === "citations" ? (
                    <QuoteIcon className="h-4 w-4 shrink-0" />
                  ) : (
                    <DownloadIcon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {tab === "guides" && (
          <div
            id="resources-panel-guides"
            role="tabpanel"
            aria-labelledby="resources-tab-guides"
            className="mt-12 space-y-12"
          >
            <div>
              <h2 className="text-center text-2xl font-bold text-[#1f2937]">
                Research Guides &amp; Tutorials
              </h2>
              <p className="mx-auto mt-2 max-w-2xl text-center text-[#4b5563]">
                Learn how to make the most of AI SHARE with our guides, codebook tools, and schema documentation
              </p>
              <div className="mt-8 grid gap-6 sm:grid-cols-2">
                <GuideCard
                  badge="Interactive Tool"
                  minutes="Instant"
                  title="Scenario & Stakeholder Comparison Matrix"
                  description="Compare 2 to 6 AI SHARE scenarios side by side across governance dimensions, affected stakeholders, and survey constructs, then export a Markdown classroom case-packet or CSV matrix."
                  ctaLabel="Open Scenario Matrix"
                  onAction={() => setTabAndUrl("scenarios")}
                />
                <GuideCard
                  badge="Interactive Tool"
                  minutes="Instant"
                  title="Citation & Survey Codebook Studio"
                  description="Convert live AI SHARE records or downloaded CSV/JSON exports into BibTeX, RIS, APA 7th references, and pre-analysis plan Markdown codebooks."
                  ctaLabel="Open Studio"
                  onAction={() => setTabAndUrl("citations")}
                />
                <GuideCard
                  badge="Tutorial"
                  minutes="5 min"
                  title="Getting Started with AI SHARE"
                  description="Learn the basics of searching and filtering the database."
                  href="/database"
                />
                <GuideCard
                  badge="Guide"
                  minutes="8 min"
                  title="Understanding Response Types & Schema"
                  description="Overview of AI SHARE metadata levels, response formats, coding procedures, and attribution standards."
                  href="/docs"
                />
              </div>
            </div>

            <div className="flex flex-col gap-6 rounded-2xl border border-[#c7d2fe]/70 bg-[#e9e8fd]/80 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#4338ca] shadow-sm">
                  <LightbulbIcon className="h-6 w-6" />
                </span>
                <p className="text-sm text-[#374151]">
                  Need help getting started? Review our metadata documentation or open the Citation &amp; Codebook Studio to build reproducible appendices.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/docs"
                  className="inline-flex items-center justify-center rounded-full bg-[#4f46e5] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                >
                  View documentation
                </Link>
                <Link
                  href="/about"
                  className="inline-flex items-center justify-center rounded-full border border-[#4f46e5] bg-white px-5 py-2.5 text-sm font-semibold text-[#4338ca] transition-colors hover:bg-[#f5f5ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                >
                  Contact
                </Link>
              </div>
            </div>
          </div>
        )}

        {tab === "scenarios" && (
          <div
            id="resources-panel-scenarios"
            role="tabpanel"
            aria-labelledby="resources-tab-scenarios"
            className="mt-10"
          >
            <ScenarioMatrixStudio />
          </div>
        )}

        {tab === "citations" && (
          <div
            id="resources-panel-citations"
            role="tabpanel"
            aria-labelledby="resources-tab-citations"
            className="mt-10"
          >
            <CitationCodebookStudio />
          </div>
        )}

        {tab === "export" && (
          <div
            id="resources-panel-export"
            role="tabpanel"
            aria-labelledby="resources-tab-export"
            className="mt-12 space-y-10"
          >
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#1f2937]">Data export</h2>
              <p className="mx-auto mt-2 max-w-2xl text-[#4b5563]">
                Download filtered question data from the Database page (CSV and JSON), then transform exports into BibTeX, RIS, APA 7th citations, or a Markdown Survey Codebook. Exports use the same filters as the API{" "}
                <code className="rounded bg-[#e5e7eb] px-1.5 py-0.5 font-mono text-sm text-[#1f2937]">/api/export</code> routes.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#4f46e5] hover:bg-[#f5f5ff] hover:shadow-md">
                <DocumentIcon className="h-10 w-10 text-[#4338ca]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">CSV</h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">
                  Comma-separated values for Excel, R, Stata, and Python analysis.
                </p>
                <Link
                  href="/database"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-[#d1d5db] bg-white px-4 py-2.5 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f9fafb]"
                >
                  <DownloadIcon className="h-4 w-4" />
                  Open Database
                </Link>
              </div>
              <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#4f46e5] hover:bg-[#f5f5ff] hover:shadow-md">
                <CodeBracketsIcon className="h-10 w-10 text-[#4338ca]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">JSON</h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">
                  Structured data for programming, APIs, and automated codebook pipelines.
                </p>
                <Link
                  href="/database"
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-full border border-[#d1d5db] bg-white px-4 py-2.5 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f9fafb]"
                >
                  <DownloadIcon className="h-4 w-4" />
                  Open Database
                </Link>
              </div>
              <div className="flex flex-col rounded-2xl border border-[#c7d2fe] bg-white p-6 shadow-sm transition-all duration-200 hover:border-[#4f46e5] hover:bg-[#f5f5ff] hover:shadow-md">
                <QuoteIcon className="h-10 w-10 text-[#4338ca]" />
                <h3 className="mt-4 font-semibold text-[#1f2937]">
                  BibTeX, RIS, APA &amp; Codebook
                </h3>
                <p className="mt-2 flex-1 text-sm text-[#4b5563]">
                  Convert live records or any downloaded AI SHARE CSV/JSON export into citation files and a GFM Markdown Survey Codebook.
                </p>
                <button
                  type="button"
                  onClick={() => setTabAndUrl("citations")}
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#4f46e5] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                >
                  Open Citation Studio
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-[#1f2937]">Export workflow</h3>
              <ol className="mt-4 space-y-4">
                {[
                  {
                    n: 1,
                    t: "Search & filter",
                    d: "Open Database and set the filters for the survey questions you need.",
                  },
                  {
                    n: 2,
                    t: "Download CSV or JSON",
                    d: "Download filtered questions using the export actions on the Database page.",
                  },
                  {
                    n: 3,
                    t: "Generate Citations & Survey Codebook",
                    d: "Open the Citations & Codebook tab to convert your export into BibTeX, RIS, APA 7th references, and a Markdown codebook appendix.",
                  },
                ].map((step) => (
                  <li key={step.n} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e9e8fd] text-sm font-semibold text-[#3730a3]">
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

            <div className="rounded-2xl border border-[#c7d2fe]/70 bg-[#eef2ff] p-6">
              <h3 className="text-lg font-semibold text-[#1f2937]">
                Citation guidelines &amp; data rights
              </h3>
              <p className="mt-2 text-sm text-[#374151]">
                When using AI SHARE metadata in research, cite each original study and acknowledge AI SHARE and GRAIL / Purdue University. Portal source code and original documentation are licensed under Apache License 2.0; original survey instruments, question wording, cited papers, and third-party datasets remain subject to their respective owners&apos; rights and terms.
              </p>
              <div className="mt-4 rounded-xl border border-[#d1d5db] bg-white p-4 font-mono text-xs text-[#1f2937] md:text-sm">
                AI SHARE Database. Governance and Responsible AI Lab (GRAIL), Purdue University. Include the original paper DOI or citation provided on each record.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
