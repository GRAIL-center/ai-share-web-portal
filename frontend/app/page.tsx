"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ExploreQuestionsByTopicSection from "./components/ExploreQuestionsByTopic";

type CountPayload = { total?: number; count?: number; total_count?: number };

const HERO_COUNT_TIMEOUT_MS = 8_000;

const HERO_SUBTITLE =
  "A curated collection of survey questions related to AI safety, ethics, and governance.";

const FALLBACK_PAPERS = 749;
const FALLBACK_QUESTIONS = 9_795;
const FALLBACK_COUNTRIES = 52;

function extractTotalFromListPayload(body: CountPayload): number {
  if (typeof body.total === "number") return body.total;
  if (typeof body.total_count === "number") return body.total_count;
  if (typeof body.count === "number") return body.count;
  return 0;
}

async function fetchHeroCount(
  url: string,
  ms: number
): Promise<{ ok: true; total: number } | { ok: false; reason: "http" | "network" | "timeout" }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok) return { ok: false, reason: "http" };
    const body = (await res.json()) as CountPayload;
    return { ok: true, total: extractTotalFromListPayload(body) };
  } catch (e: unknown) {
    if (e instanceof DOMException && e.name === "AbortError") {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUniqueCountryCount(
  url: string,
  ms: number
): Promise<
  { ok: true; count: number } | { ok: false; reason: "http" | "network" | "timeout" }
> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok) return { ok: false, reason: "http" };
    const body: unknown = await res.json();
    if (!Array.isArray(body)) return { ok: false, reason: "http" };
    const seen = new Set<string>();
    for (const row of body) {
      if (row && typeof row === "object" && "country" in row) {
        const c = (row as { country?: unknown }).country;
        if (c != null && String(c).trim() !== "") {
          seen.add(String(c).trim().toLowerCase());
        }
      }
    }
    return { ok: true, count: seen.size };
  } catch (e: unknown) {
    if (e instanceof DOMException && e.name === "AbortError") {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

/* Design tokens from screenshots — exact font and colors */
const AI_HEADING = "#1f2937";
const AI_BODY = "#4b5563";
const AI_MUTED = "#6b7280";
const AI_PRIMARY = "#5e5ce6";
const AI_PRIMARY_HOVER = "#4f4dd4";
const AI_BORDER = "#e5e7eb";
const AI_INPUT_BG = "#f3f4f6";
const AI_ICON_BG = "#e5e5ea";
const FEATURE_ICON_COLOR = AI_PRIMARY;
const FEATURE_ICON_BG = "#e9e8fd";

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
    </svg>
  );
}

/* Why Use AI SHARE feature icons — match design: line-art, dark blue/purple #5b69ae, light lavender circle #e9eefd */
function FeatureSearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={FEATURE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
      <path d="M11 8.5v5M8.5 11h5" />
    </svg>
  );
}
/* Diverse Questions: exactly like reference — circular light gray bg, two outline figures (left complete head+shoulders, right partly behind with head + shoulder curve), dark blue-purple, soft rounded lines */
const DIVERSE_ICON_COLOR = AI_PRIMARY;
const DIVERSE_ICON_BG = AI_ICON_BG;
const WHY_ICON_COLOR = AI_PRIMARY;
const WHY_ICON_BG = AI_ICON_BG;

function FeatureUsersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.4} stroke={DIVERSE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      {/* Left figure (foreground): complete silhouette — head + shoulders (one smooth shoulder arc) */}
      <circle cx="7.5" cy="7.2" r="2.6" />
      <path d="M5 9.8 Q5.5 12.5 7.5 13 Q9.5 12.5 10 9.8" />
      {/* Right figure (behind): only head + visible shoulder curve, partially obscured */}
      <circle cx="15.8" cy="6.8" r="2.4" />
      <path d="M14.2 10.2 Q15.8 11.2 17.4 10.2" />
    </svg>
  );
}
function FeatureShareIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={FEATURE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.5 13.5 7-4" />
      <path d="m8.5 10.5 7 4" />
    </svg>
  );
}
function FeatureChartIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={FEATURE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 17 9 11 14 14 20 6" />
      <path d="m20 6-2 2 2 2 2-2Z" />
    </svg>
  );
}
function FeatureDownloadIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={FEATURE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v12M12 16 8 12M12 16l4-4" />
      <path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
    </svg>
  );
}
function FeatureShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke={FEATURE_ICON_COLOR} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    </svg>
  );
}

function BookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
    </svg>
  );
}
function CodeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" />
    </svg>
  );
}
function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
    </svg>
  );
}
function ChartIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
    </svg>
  );
}
function UsersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.72m3.94-1.096a3 3 0 0 0 4.682 2.72 8.986 8.986 0 0 1 3.74.479 3 3 0 0 1-4.682 2.72m.94 3.198a9.094 9.094 0 0 1-.94 3.198 3 3 0 0 0 4.682-2.72 8.986 8.986 0 0 0-3.74-.479m0 0a9.094 9.094 0 0 0 3.74.479 3 3 0 0 0-4.682-2.72 9.094 9.094 0 0 0-3.74.479M12 15c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.72 9.094 9.094 0 0 1 12 15m0 0a9.094 9.094 0 0 1 6 2.72 6.062 6.062 0 0 1-5.963 1.584A9.094 9.094 0 0 1 12 15Z" />
    </svg>
  );
}
function ShareIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 7.5-9.5m-7.5 9.5 7.5-9.5m0 0a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5Zm0 0 7.5 9.5" />
    </svg>
  );
}
function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
    </svg>
  );
}

export default function HomePage() {
  const [statsReady, setStatsReady] = useState(false);
  const [papersCount, setPapersCount] = useState(0);
  const [questionsCount, setQuestionsCount] = useState(0);
  const [countriesCount, setCountriesCount] = useState(0);
  const [papersFallback, setPapersFallback] = useState(false);
  const [questionsFallback, setQuestionsFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [qRes, pRes, cRes] = await Promise.all([
        fetchHeroCount(
          "/api/questions?page=1&page_size=1",
          HERO_COUNT_TIMEOUT_MS
        ),
        fetchHeroCount("/api/papers?page=1&page_size=1", HERO_COUNT_TIMEOUT_MS),
        fetchUniqueCountryCount("/api/surveys", HERO_COUNT_TIMEOUT_MS),
      ]);

      if (cancelled) return;

      setQuestionsCount(qRes.ok ? qRes.total : FALLBACK_QUESTIONS);
      setQuestionsFallback(!qRes.ok);
      setPapersCount(pRes.ok ? pRes.total : FALLBACK_PAPERS);
      setPapersFallback(!pRes.ok);
      setCountriesCount(cRes.ok ? cRes.count : FALLBACK_COUNTRIES);
      setStatsReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const comprehensiveDatabaseDesc = useMemo(() => {
    if (!statsReady) {
      return "Explore the collection below while totals load.";
    }
    if (
      !papersFallback &&
      !questionsFallback &&
      papersCount === 0 &&
      questionsCount === 0
    ) {
      return "No survey questions or studies are available yet";
    }
    return `Access ${questionsCount.toLocaleString()} survey questions from ${papersCount.toLocaleString()} studies in one centralized location`;
  }, [
    statsReady,
    papersFallback,
    questionsFallback,
    papersCount,
    questionsCount,
  ]);

  return (
    <div className="min-h-screen">
      {/* Hero — big, spacious hero like Figma (full-width gradient, lots of white space) */}
      <section className="bg-gradient-to-b from-[#E5ECFF] via-white to-white px-4 pt-28 pb-28 sm:pt-32 sm:pb-40">
        <div className="mx-auto max-w-5xl text-center">
          <h1 className="text-5xl font-bold tracking-tight text-[#111827] sm:text-6xl">
            Discover AI Survey
            <br />
            Research
          </h1>
          <p className="mt-6 text-xl text-[#4b5563]">{HERO_SUBTITLE}</p>

          {!statsReady ? (
            <div
              className="mx-auto mt-10 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3"
              aria-hidden
            >
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-2xl border border-[#e5e7eb] bg-white/70 px-6 py-8 shadow-sm"
                >
                  <div className="mx-auto h-9 w-24 rounded-md bg-[#e5e7eb]" />
                  <div className="mx-auto mt-3 h-4 w-20 rounded bg-[#e5e7eb]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mx-auto mt-10 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#e5e7eb] bg-white/80 px-6 py-8 text-center shadow-sm">
                <p className="text-3xl font-bold tabular-nums text-[#111827]">
                  {papersCount.toLocaleString()}
                </p>
                <p className="mt-1 text-sm font-medium text-[#6b7280]">Papers</p>
              </div>
              <div className="rounded-2xl border border-[#e5e7eb] bg-white/80 px-6 py-8 text-center shadow-sm">
                <p className="text-3xl font-bold tabular-nums text-[#111827]">
                  {questionsCount.toLocaleString()}
                </p>
                <p className="mt-1 text-sm font-medium text-[#6b7280]">
                  Questions
                </p>
              </div>
              <div className="rounded-2xl border border-[#e5e7eb] bg-white/80 px-6 py-8 text-center shadow-sm">
                <p className="text-3xl font-bold tabular-nums text-[#111827]">
                  {countriesCount.toLocaleString()}
                </p>
                <p className="mt-1 text-sm font-medium text-[#6b7280]">
                  Countries
                </p>
              </div>
            </div>
          )}

          <form action="/database" method="get" className="mt-8">
            <label htmlFor="hero-search" className="sr-only">
              Search questions, studies, or topics
            </label>
            <div className="relative mt-2">
              <SearchIcon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4b5563]" />
              <input
                id="hero-search"
                type="search"
                name="q"
                placeholder="Search questions, studies, or topics..."
                className="w-full rounded-full border border-[#6b7280] bg-[#f3f4f6] py-5 pl-14 pr-6 text-lg text-[#1f2937] placeholder:text-[#4b5563] focus:border-[#4f46e5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
              />
            </div>
          </form>
        </div>
      </section>

      {/* First "Why Use AI SHARE" — badge-left cards: icon left, text right; ref 1 layout */}
      <section className="bg-[#F3F5FF] px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-[2.7rem] font-bold leading-tight text-[#1F2937]">
            Why Use AI SHARE
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-[1.05rem] font-normal text-[#4b5563]">
            A comprehensive platform designed for researchers, policymakers, and anyone interested in AI survey data.
          </p>
          <div className="mt-12 grid gap-7 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: "Advanced Search",
                desc: "Find exactly what you need with our powerful search and filtering system.",
                Icon: () => (
                  <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="#4F46E5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="6" />
                    <path d="m16 16 4 4" />
                    <path d="M11 8.5v5M8.5 11h5" />
                  </svg>
                ),
              },
              {
                title: "Diverse Questions",
                desc: "Access questions from multiple research communities and stakeholder groups.",
                badgeShape: "squircle" as const,
                iconImage: "/diverse-questions-icon.png",
                Icon: () => null,
              },
              {
                title: "Knowledge Exchange",
                desc: "Discover how different groups approach similar AI research questions.",
                Icon: () => (
                  <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="#4F46E5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <path d="m8.5 13.5 7-4" />
                    <path d="m8.5 10.5 7 4" />
                  </svg>
                ),
              },
              {
                title: "Research Trends",
                desc: "Identify patterns and emerging topics in AI survey research over time.",
                iconImage: "/research-trends-icon.png",
                Icon: () => null,
              },
              {
                title: "Free Export",
                desc: "Download data in multiple formats for analysis and citation.",
                Icon: () => (
                  <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="#4F46E5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 4v12M12 16 8 12M12 16l4-4" />
                    <path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
                  </svg>
                ),
              },
              {
                title: "Academic Quality",
                desc: "Peer-reviewed sources with comprehensive metadata and attribution.",
                Icon: () => (
                  <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="#4F46E5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  </svg>
                ),
              },
            ].map(({ title, desc, Icon, badgeShape, iconImage }) => (
              <div
                key={title}
                className="flex items-start gap-5 rounded-3xl border border-[#E3EAFF] bg-white p-7 shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-2 hover:shadow-[0_20px_45px_rgba(15,23,42,0.16)]"
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden bg-[#EEF2FF] p-1.5 ${badgeShape === "squircle" ? "rounded-2xl shadow-[0_2px_4px_rgba(15,23,42,0.12)]" : "rounded-full"}`}
                  aria-hidden
                >
                  {iconImage ? (
                    <img src={iconImage} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <Icon />
                  )}
                </span>
                <div className="min-w-0 flex-1 text-left">
                  <h3 className="text-[1.05rem] font-semibold text-[#111827]">{title}</h3>
                  <p className="mt-2 text-[14px] leading-snug text-[#4b5563] line-clamp-3">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Second "Why Use AI SHARE?" — 4 wide cards in a single row on desktop, extra white space */}
      <section className="bg-white px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-[2.4rem] font-bold leading-tight text-[#1f2937]">Why Use AI SHARE?</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-[1.05rem] text-[#4b5563]">
            Your trusted platform for discovering and analyzing AI survey research
          </p>
          <div className="mt-10 grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Comprehensive Database",
                desc: comprehensiveDatabaseDesc,
                iconBg: "bg-[#6366F1]",
                Icon: () => (
                  <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="6" />
                    <path d="m16 16 4 4" />
                    <path d="M11 8.5v5M8.5 11h5" />
                  </svg>
                ),
              },
              {
                title: "Research Community",
                desc: "Join researchers, policy analysts, and journalists exploring AI governance",
                iconBg: "bg-[#10B981]",
                iconImage: "/research-community-icon.png",
                Icon: () => null,
              },
              {
                title: "Trusted Sources",
                desc: "Curated content from peer-reviewed publications and reputable institutions",
                iconBg: "bg-[#F59E0B]",
                Icon: () => (
                  <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  </svg>
                ),
              },
              {
                title: "Always Updated",
                desc: "Regularly updated with the latest AI survey research and methodologies",
                iconBg: "bg-[#8B5CF6]",
                Icon: () => (
                  <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 17 9 11 14 14 20 6" />
                    <path d="m20 6-2 2 2 2 2-2Z" />
                  </svg>
                ),
              },
            ].map(({ title, desc, iconBg, Icon, iconImage }) => (
              <div
                key={title}
                className="group flex h-full flex-col rounded-[18px] border border-[#E5E7F5] bg-white px-6 py-6 shadow-[0_4px_12px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-2 hover:border-transparent hover:bg-gradient-to-b hover:from-white hover:to-[#EEF2FF] hover:shadow-[0_18px_40px_rgba(15,23,42,0.16)]"
              >
                <span className={`inline-flex h-12 w-12 items-center justify-center overflow-hidden rounded-full ${iconBg} shadow-sm transition-transform duration-200 group-hover:scale-105`}>
                  {iconImage ? <img src={iconImage} alt="" className="h-7 w-7 object-contain" /> : <Icon />}
                </span>
                <h3 className="mt-4 font-semibold text-[#1f2937]">{title}</h3>
                <p className="mt-1 text-sm leading-snug text-[#4b5563]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ExploreQuestionsByTopicSection />

      {/* Developed by GRAIL + Research Resources */}
      <section className="border-t border-[#e5e7eb] bg-[#f9fafb] px-4 py-14">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-10 lg:grid-cols-[1fr,340px]">
            <div>
              <h2 className="text-2xl font-bold text-[#1f2937]">Developed by GRAIL</h2>
              <p className="mt-3 text-[#4b5563]">
                AI SHARE is a volunteer run research project through the Governance and Responsible AI Lab (GRAIL).
              </p>
              <p className="mt-3 text-[#4b5563]">
                GRAIL is a volunteer-run research lab dedicated to understanding AI&apos;s role in society and improving AI governance. We believe in open science and collaborative research.
              </p>
              <p className="mt-3 text-[#4b5563]">
                Our mission is to make AI research more accessible and foster collaboration across disciplines, helping researchers, policymakers, and the public make informed decisions.
              </p>
              <a
                href="https://www.grail-lab.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#4f46e5] px-5 py-2.5 font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#4338ca] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
              >
                Visit GRAIL Website
                <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="rounded-2xl border border-[#c7d2fe] bg-[#e9e8fd] p-6">
              <div className="flex items-center gap-2">
                <BookIcon className="h-6 w-6 text-[#3730a3]" />
                <h3 className="font-semibold text-[#1f2937]">Research Resources</h3>
              </div>
              <p className="mt-1 text-sm text-[#374151]">Open access for all</p>
              <ul className="mt-4 space-y-2">
                {[
                  { label: "Scenario Comparison Matrix", href: "/scenarios" },
                  { label: "Data Export Guide", href: "/resources?tab=export" },
                  { label: "Methodology Guide", href: "/docs" },
                  { label: "Data Standards", href: "/docs" },
                ].map(({ label, href }) => (
                  <li key={label}>
                    <Link href={href} className="flex items-center justify-between rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#1f2937] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]">
                      {label}
                      <span aria-hidden="true">↗</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-center text-sm text-[#374151]">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#4f46e5]/15 text-xs font-semibold text-[#3730a3]">1</span>
                <span className="mx-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#4f46e5]/15 text-xs font-semibold text-[#3730a3]">2</span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#4f46e5]/15 text-xs font-semibold text-[#3730a3]">3</span>
                <span className="ml-2 font-medium text-[#1f2937]">20+ contributors</span>
                <br />
                <span className="text-[#4b5563]">Building together</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Resources and Guides */}
      <section className="border-t border-[#e5e7eb] bg-white px-4 py-14">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-3xl font-bold text-[#1f2937]">Resources and Guides</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-[#4b5563]">
            Everything you need to effectively use AI SHARE for your research
          </p>
          <div className="mt-10 grid gap-6 sm:grid-cols-3">
            {[
              {
                icon: BookIcon,
                title: "Research & Guides",
                desc: "Best practices for designing AI survey research.",
                href: "/resources",
                hoverBg: "hover:bg-[#e9e8fd]",
                hoverBorder: "hover:border-[#5e5ce6]",
                iconBg: "bg-[#5e5ce6] group-hover:bg-[#4f4dd4]",
              },
              {
                icon: CodeIcon,
                title: "Contributing to AI SHARE",
                desc: "Guidelines for coding and adding new studies.",
                href: "/docs",
                hoverBg: "hover:bg-[#E9F6ED]",
                hoverBorder: "hover:border-[#10B981]",
                iconBg: "bg-[#10B981] group-hover:bg-[#0d9668]",
              },
              {
                icon: DownloadIcon,
                title: "Data Export & Survey Reports",
                desc: "Download and analyze complete datasets.",
                href: "/database",
                hoverBg: "hover:bg-[#FFF7ED]",
                hoverBorder: "hover:border-[#F59E0B]",
                iconBg: "bg-[#F59E0B] group-hover:bg-[#d97706]",
              },
            ].map(({ icon: Icon, title, desc, href, hoverBg, hoverBorder, iconBg }) => (
              <Link
                key={title}
                href={href}
                className={`group block rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm transition-all duration-200 ${hoverBg} ${hoverBorder} hover:shadow-lg`}
              >
                <span className={`inline-flex h-12 w-12 items-center justify-center rounded-full text-white transition-colors duration-200 ${iconBg}`}>
                  <Icon className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-semibold text-[#1f2937]">{title}</h3>
                <p className="mt-1 text-sm text-[#4b5563]">{desc}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[#5e5ce6] hover:text-[#4f4dd4]">
                  Learn more →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Help button */}
      <a
        href="/docs"
        className="fixed bottom-6 right-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#1f2937] text-white shadow-lg transition-all duration-200 hover:scale-105 hover:bg-[#374151] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
        aria-label="Help and documentation"
      >
        <span className="text-lg font-semibold" aria-hidden="true">?</span>
      </a>
    </div>
  );
}
