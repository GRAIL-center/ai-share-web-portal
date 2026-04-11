"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  API_ERROR_MESSAGE,
  API_TIMEOUT_MESSAGE,
  fetchQuestions,
  isApiTimeoutError,
  type QuestionListResponse,
  type QuestionSummary,
} from "@/lib/api";
import {
  categoryAsString,
  categoryToTags,
  homeTopicToSearchParam,
  isHomeTopic,
} from "@/lib/topicMapping";

const PAGE_SIZE = 20;
const API_PAGE_SIZE = 100;
const FETCH_TIMEOUT_MS = 30_000;
const FETCH_RETRY_ATTEMPTS = 3;
const FETCH_RETRY_DELAY_MS = 2_000;
const PARALLEL_PAGES = 5;
const TOP_PAPERS = 10;
const YEAR_CHECKBOX_THRESHOLD = 30;

function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const id = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    signal.addEventListener("abort", onAbort);
  });
}

async function fetchQuestionsPage(
  page: number,
  signal: AbortSignal,
  timeoutMs: number
): Promise<QuestionListResponse> {
  return fetchQuestions(
    { page, page_size: API_PAGE_SIZE },
    { signal, timeoutMs }
  );
}

async function loadAllQuestions(signal: AbortSignal): Promise<QuestionSummary[]> {
  const first = await fetchQuestionsPage(1, signal, FETCH_TIMEOUT_MS);
  const firstRows = Array.isArray(first.questions) ? first.questions : [];
  const total = typeof first.total === "number" ? first.total : firstRows.length;
  const all: QuestionSummary[] = [...firstRows];
  const totalPages = Math.max(1, Math.ceil(total / API_PAGE_SIZE));

  for (let start = 2; start <= totalPages; start += PARALLEL_PAGES) {
    const pageNums: number[] = [];
    for (let p = start; p < start + PARALLEL_PAGES && p <= totalPages; p += 1) {
      pageNums.push(p);
    }
    const chunk = await Promise.all(
      pageNums.map((p) => fetchQuestionsPage(p, signal, FETCH_TIMEOUT_MS))
    );
    for (const res of chunk) {
      const rows = Array.isArray(res.questions) ? res.questions : [];
      all.push(...rows);
    }
  }

  return all;
}

function deriveSortedTopicTags(questions: QuestionSummary[]): string[] {
  const set = new Set<string>();
  for (const q of questions) {
    const cat = (q as QuestionSummary & { category?: unknown }).category;
    for (const tag of categoryToTags(cat)) {
      set.add(tag);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function deriveSortedCountries(questions: QuestionSummary[]): string[] {
  const set = new Set<string>();
  for (const q of questions) {
    const c = q.country;
    if (c != null && String(c).trim() !== "") {
      set.add(String(c).trim());
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function deriveSortedYears(questions: QuestionSummary[]): number[] {
  const set = new Set<number>();
  for (const q of questions) {
    if (q.year != null && Number.isFinite(Number(q.year))) {
      set.add(Number(q.year));
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function topPaperTitles(questions: QuestionSummary[], n: number): string[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const t = (q.paper_title || "").trim();
    if (!t) continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { sensitivity: "base" }))
    .slice(0, n)
    .map(([title]) => title);
}

function matchUrlTopicParam(param: string, topicTags: string[]): string | null {
  const p = param.trim();
  if (!p) return null;
  const lower = p.toLowerCase();
  const exact = topicTags.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  if (isHomeTopic(p)) {
    const kw = homeTopicToSearchParam(p);
    return (
      topicTags.find((t) => t.toLowerCase() === kw) ||
      topicTags.find((t) => t.toLowerCase().includes(kw)) ||
      null
    );
  }
  return topicTags.find((t) => t.toLowerCase().includes(lower)) ?? null;
}

function questionMatchesSearch(q: QuestionSummary, search: string): boolean {
  if (!search) return true;
  const s = search.toLowerCase();
  const cat = categoryAsString((q as QuestionSummary & { category?: unknown }).category);
  const hay = `${q.question_text_snippet || ""} ${q.paper_title || ""} ${cat}`.toLowerCase();
  return hay.includes(s);
}

function questionMatchesTopicTags(q: QuestionSummary, selected: Set<string>): boolean {
  if (selected.size === 0) return true;
  const tags = categoryToTags((q as QuestionSummary & { category?: unknown }).category);
  const lowerTags = new Set(tags.map((t) => t.toLowerCase()));
  return Array.from(selected).some((sel) => lowerTags.has(sel.toLowerCase()));
}

function questionMatchesCountries(q: QuestionSummary, selected: Set<string>): boolean {
  if (selected.size === 0) return true;
  const c = (q.country || "").trim();
  return selected.has(c);
}

function questionMatchesPapers(q: QuestionSummary, selected: Set<string>): boolean {
  if (selected.size === 0) return true;
  const t = (q.paper_title || "").trim();
  return selected.has(t);
}

function questionMatchesYearCheckbox(q: QuestionSummary, selected: Set<number>): boolean {
  if (selected.size === 0) return true;
  if (q.year == null || !Number.isFinite(Number(q.year))) return false;
  return selected.has(Number(q.year));
}

function questionMatchesYearRange(
  q: QuestionSummary,
  min: number | null,
  max: number | null
): boolean {
  if (min == null && max == null) return true;
  if (q.year == null || !Number.isFinite(Number(q.year))) return false;
  const y = Number(q.year);
  if (min != null && y < min) return false;
  if (max != null && y > max) return false;
  return true;
}

function ChevronRight({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function QuestionCard({ q }: { q: QuestionSummary }) {
  const id = String(q.id ?? "").trim();
  const tags = categoryToTags((q as QuestionSummary & { category?: unknown }).category);
  const text = (q.question_text_snippet || "").trim() || "—";
  const source = (q.paper_title || "").trim() || "Source not linked";
  const year = q.year != null ? String(q.year) : "—";

  return (
    <li className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-sm transition hover:shadow-md">
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {tags.map((tag, ti) => (
            <span
              key={`${tag}-${ti}`}
              className="rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs text-[#4b5563]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      <p className="text-[15px] font-semibold leading-snug text-[#111827]">{text}</p>
      <div className="mt-4 border-t border-[#f3f4f6] pt-3">
        <p className="text-xs text-[#6b7280]">Source / paper</p>
        <p className="mt-1 line-clamp-2 text-sm font-medium text-[#111827]">{source}</p>
        <p className="mt-2 text-xs text-[#6b7280]">Year: {year}</p>
      </div>
      {id ? (
        <Link
          href={`/questions/${encodeURIComponent(id)}`}
          className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#4f46e5] hover:underline"
        >
          View question
          <ChevronRight className="h-4 w-4" />
        </Link>
      ) : null}
    </li>
  );
}

function CardSkeleton() {
  return (
    <li className="animate-pulse rounded-2xl border border-[#e5e7eb] bg-white p-5">
      <div className="mb-3 flex gap-2">
        <div className="h-6 w-16 rounded-full bg-[#e5e7eb]" />
        <div className="h-6 w-20 rounded-full bg-[#e5e7eb]" />
      </div>
      <div className="space-y-2">
        <div className="h-4 w-full rounded bg-[#e5e7eb]" />
        <div className="h-4 w-[92%] rounded bg-[#e5e7eb]" />
        <div className="h-4 w-[80%] rounded bg-[#e5e7eb]" />
      </div>
      <div className="mt-4 space-y-2 border-t border-[#f3f4f6] pt-3">
        <div className="h-3 w-24 rounded bg-[#e5e7eb]" />
        <div className="h-4 w-full rounded bg-[#e5e7eb]" />
      </div>
    </li>
  );
}

function FilterSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-[#e5e7eb] py-4 last:border-b-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">{title}</h3>
      <div className="mt-3 space-y-2">{children}</div>
    </div>
  );
}

export default function DatabaseExplorer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fetchGenerationRef = useRef(0);
  const urlTopicAppliedRef = useRef(false);

  const [allQuestions, setAllQuestions] = useState<QuestionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(() => new Set());
  const [selectedCountries, setSelectedCountries] = useState<Set<string>>(() => new Set());
  const [selectedYears, setSelectedYears] = useState<Set<number>>(() => new Set());
  const [yearRangeMin, setYearRangeMin] = useState<number | null>(null);
  const [yearRangeMax, setYearRangeMax] = useState<number | null>(null);
  const [selectedPapers, setSelectedPapers] = useState<Set<string>>(() => new Set());
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const ac = new AbortController();
    const gen = (fetchGenerationRef.current += 1);

    setLoading(true);
    setError(null);

    void (async () => {
      let lastError: unknown = null;
      try {
        for (let attempt = 1; attempt <= FETCH_RETRY_ATTEMPTS; attempt += 1) {
          try {
            const data = await loadAllQuestions(ac.signal);
            if (gen !== fetchGenerationRef.current) return;
            setAllQuestions(data);
            setError(null);
            return;
          } catch (e: unknown) {
            if (e instanceof DOMException && e.name === "AbortError") return;
            if (gen !== fetchGenerationRef.current) return;
            lastError = e;
            if (attempt < FETCH_RETRY_ATTEMPTS) {
              await waitForRetry(FETCH_RETRY_DELAY_MS, ac.signal);
              if (ac.signal.aborted) return;
            }
          }
        }
        if (gen !== fetchGenerationRef.current) return;
        setAllQuestions([]);
        setError(
          isApiTimeoutError(lastError)
            ? API_TIMEOUT_MESSAGE
            : API_ERROR_MESSAGE
        );
      } finally {
        if (gen === fetchGenerationRef.current) setLoading(false);
      }
    })();

    return () => ac.abort();
  }, []);

  const topicOptions = useMemo(
    () => deriveSortedTopicTags(allQuestions),
    [allQuestions]
  );
  const countryOptions = useMemo(
    () => deriveSortedCountries(allQuestions),
    [allQuestions]
  );
  const yearOptions = useMemo(() => deriveSortedYears(allQuestions), [allQuestions]);
  const topPaperOptions = useMemo(
    () => topPaperTitles(allQuestions, TOP_PAPERS),
    [allQuestions]
  );

  const useYearCheckboxes = yearOptions.length > 0 && yearOptions.length <= YEAR_CHECKBOX_THRESHOLD;

  useEffect(() => {
    if (yearOptions.length === 0) {
      setYearRangeMin(null);
      setYearRangeMax(null);
      return;
    }
    if (!useYearCheckboxes) {
      const lo = yearOptions[0];
      const hi = yearOptions[yearOptions.length - 1];
      setYearRangeMin((prev) => (prev == null ? lo : prev));
      setYearRangeMax((prev) => (prev == null ? hi : prev));
    }
  }, [yearOptions, useYearCheckboxes]);

  useEffect(() => {
    if (allQuestions.length === 0 || urlTopicAppliedRef.current) return;
    const raw = searchParams.get("topic");
    if (!raw) {
      urlTopicAppliedRef.current = true;
      return;
    }
    const tags = deriveSortedTopicTags(allQuestions);
    const matched = matchUrlTopicParam(raw, tags);
    if (matched) {
      setSelectedTopics(new Set([matched]));
    }
    urlTopicAppliedRef.current = true;
  }, [allQuestions, searchParams]);

  const syncTopicToUrl = useCallback(
    (next: Set<string>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.size === 1) {
        const [only] = Array.from(next);
        params.set("topic", only);
      } else {
        params.delete("topic");
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const toggleTopic = (tag: string) => {
    setSelectedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      syncTopicToUrl(next);
      return next;
    });
    setPage(1);
  };

  const toggleCountry = (c: string) => {
    setSelectedCountries((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
    setPage(1);
  };

  const toggleYear = (y: number) => {
    setSelectedYears((prev) => {
      const next = new Set(prev);
      if (next.has(y)) next.delete(y);
      else next.add(y);
      return next;
    });
    setPage(1);
  };

  const togglePaper = (title: string) => {
    setSelectedPapers((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
    setPage(1);
  };

  const filteredQuestions = useMemo(() => {
    return allQuestions.filter((q) => {
      if (!questionMatchesSearch(q, debouncedSearch)) return false;
      if (!questionMatchesTopicTags(q, selectedTopics)) return false;
      if (!questionMatchesCountries(q, selectedCountries)) return false;
      if (!questionMatchesPapers(q, selectedPapers)) return false;
      if (useYearCheckboxes) {
        if (!questionMatchesYearCheckbox(q, selectedYears)) return false;
      } else if (yearOptions.length > 0) {
        if (!questionMatchesYearRange(q, yearRangeMin, yearRangeMax)) return false;
      }
      return true;
    });
  }, [
    allQuestions,
    debouncedSearch,
    selectedTopics,
    selectedCountries,
    selectedPapers,
    selectedYears,
    useYearCheckboxes,
    yearRangeMin,
    yearRangeMax,
    yearOptions.length,
  ]);

  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearch,
    selectedTopics,
    selectedCountries,
    selectedYears,
    selectedPapers,
    yearRangeMin,
    yearRangeMax,
    useYearCheckboxes,
  ]);

  const totalFiltered = filteredQuestions.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const pageClamped = Math.min(page, totalPages);
  const paginatedQuestions = useMemo(() => {
    const p = Math.min(page, totalPages);
    const start = (p - 1) * PAGE_SIZE;
    return filteredQuestions.slice(start, start + PAGE_SIZE);
  }, [filteredQuestions, page, totalPages]);

  useEffect(() => {
    if (page !== pageClamped) setPage(pageClamped);
  }, [page, pageClamped]);

  const clearFilters = () => {
    setSelectedTopics(new Set());
    setSelectedCountries(new Set());
    setSelectedYears(new Set());
    setSelectedPapers(new Set());
    if (yearOptions.length > 0) {
      if (useYearCheckboxes) {
        /* no-op */
      } else {
        setYearRangeMin(yearOptions[0]);
        setYearRangeMax(yearOptions[yearOptions.length - 1]);
      }
    }
    syncTopicToUrl(new Set());
    setPage(1);
  };

  const hasActiveFilters =
    selectedTopics.size > 0 ||
    selectedCountries.size > 0 ||
    selectedPapers.size > 0 ||
    selectedYears.size > 0 ||
    (!useYearCheckboxes &&
      yearOptions.length > 0 &&
      (yearRangeMin !== yearOptions[0] || yearRangeMax !== yearOptions[yearOptions.length - 1]));

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-8 lg:flex-row lg:gap-8">
      <aside className="w-full shrink-0 lg:w-[250px]">
        <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:rounded-xl lg:border lg:border-[#e5e7eb] lg:bg-[#fafafa] lg:p-4">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#111827]">Filters</h2>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-[#5e5ce6] hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>
          <p className="mb-4 text-xs text-[#6b7280]">
            Options are built from the loaded questions. Changing filters updates the list
            instantly.
          </p>

          {!loading && allQuestions.length === 0 && !error ? (
            <p className="text-sm text-[#6b7280]">No questions loaded.</p>
          ) : null}

          {topicOptions.length > 0 ? (
            <FilterSection title="Topic (category)">
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {topicOptions.map((tag) => (
                  <label
                    key={tag}
                    className="flex cursor-pointer items-start gap-2 text-sm text-[#374151]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTopics.has(tag)}
                      onChange={() => toggleTopic(tag)}
                      className="mt-0.5 rounded border-[#d1d5db] text-[#5e5ce6] focus:ring-[#5e5ce6]"
                    />
                    <span className="leading-snug">{tag}</span>
                  </label>
                ))}
              </div>
            </FilterSection>
          ) : !loading ? (
            <FilterSection title="Topic (category)">
              <p className="text-xs text-[#9ca3af]">No category values in data.</p>
            </FilterSection>
          ) : null}

          {countryOptions.length > 0 ? (
            <FilterSection title="Country">
              <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                {countryOptions.map((c) => (
                  <label
                    key={c}
                    className="flex cursor-pointer items-start gap-2 text-sm text-[#374151]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCountries.has(c)}
                      onChange={() => toggleCountry(c)}
                      className="mt-0.5 rounded border-[#d1d5db] text-[#5e5ce6] focus:ring-[#5e5ce6]"
                    />
                    <span className="leading-snug">{c}</span>
                  </label>
                ))}
              </div>
            </FilterSection>
          ) : !loading && allQuestions.length > 0 ? (
            <FilterSection title="Country">
              <p className="text-xs text-[#9ca3af]">No country values in data.</p>
            </FilterSection>
          ) : null}

          {yearOptions.length > 0 ? (
            <FilterSection title="Year">
              {useYearCheckboxes ? (
                <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                  {yearOptions.map((y) => (
                    <label
                      key={y}
                      className="flex cursor-pointer items-center gap-2 text-sm text-[#374151]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedYears.has(y)}
                        onChange={() => toggleYear(y)}
                        className="rounded border-[#d1d5db] text-[#5e5ce6] focus:ring-[#5e5ce6]"
                      />
                      {y}
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <label className="flex flex-1 flex-col text-xs text-[#6b7280]">
                      Min
                      <input
                        type="number"
                        value={yearRangeMin ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setYearRangeMin(v === "" ? null : Number(v));
                          setPage(1);
                        }}
                        min={yearOptions[0]}
                        max={yearOptions[yearOptions.length - 1]}
                        className="mt-1 rounded border border-[#e5e7eb] px-2 py-1.5 text-sm text-[#111827]"
                      />
                    </label>
                    <label className="flex flex-1 flex-col text-xs text-[#6b7280]">
                      Max
                      <input
                        type="number"
                        value={yearRangeMax ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setYearRangeMax(v === "" ? null : Number(v));
                          setPage(1);
                        }}
                        min={yearOptions[0]}
                        max={yearOptions[yearOptions.length - 1]}
                        className="mt-1 rounded border border-[#e5e7eb] px-2 py-1.5 text-sm text-[#111827]"
                      />
                    </label>
                  </div>
                  <input
                    type="range"
                    min={yearOptions[0]}
                    max={yearOptions[yearOptions.length - 1]}
                    value={
                      yearRangeMin ??
                      yearOptions[0]
                    }
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setYearRangeMin(v);
                      if (yearRangeMax != null && v > yearRangeMax) setYearRangeMax(v);
                      setPage(1);
                    }}
                    className="w-full accent-[#5e5ce6]"
                  />
                  <input
                    type="range"
                    min={yearOptions[0]}
                    max={yearOptions[yearOptions.length - 1]}
                    value={
                      yearRangeMax ??
                      yearOptions[yearOptions.length - 1]
                    }
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setYearRangeMax(v);
                      if (yearRangeMin != null && v < yearRangeMin) setYearRangeMin(v);
                      setPage(1);
                    }}
                    className="w-full accent-[#5e5ce6]"
                  />
                  <p className="text-xs text-[#9ca3af]">
                    Range {yearRangeMin ?? "—"} – {yearRangeMax ?? "—"}
                  </p>
                </div>
              )}
            </FilterSection>
          ) : !loading && allQuestions.length > 0 ? (
            <FilterSection title="Year">
              <p className="text-xs text-[#9ca3af]">No year values in data.</p>
            </FilterSection>
          ) : null}

          {topPaperOptions.length > 0 ? (
            <FilterSection title="Paper / source (top 10)">
              <div className="space-y-2">
                {topPaperOptions.map((title) => (
                  <label
                    key={title}
                    className="flex cursor-pointer items-start gap-2 text-sm text-[#374151]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPapers.has(title)}
                      onChange={() => togglePaper(title)}
                      className="mt-0.5 rounded border-[#d1d5db] text-[#5e5ce6] focus:ring-[#5e5ce6]"
                    />
                    <span className="line-clamp-3 leading-snug" title={title}>
                      {title}
                    </span>
                  </label>
                ))}
              </div>
            </FilterSection>
          ) : !loading && allQuestions.length > 0 ? (
            <FilterSection title="Paper / source (top 10)">
              <p className="text-xs text-[#9ca3af]">No paper titles in data.</p>
            </FilterSection>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#111827]">Question database</h1>
          <p className="mt-1 text-sm text-[#6b7280]">
            Browse survey questions from the cached Airtable-backed collection. Filters apply on
            this device to the full dataset loaded from the API.
          </p>
        </div>

        <label className="block text-sm font-medium text-[#374151]">
          Search
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search question text, paper title, category…"
            className="mt-1 w-full rounded-lg border border-[#e5e7eb] px-3 py-2.5 text-[#111827] placeholder:text-[#9ca3af] focus:border-[#5e5ce6] focus:outline-none focus:ring-1 focus:ring-[#5e5ce6]"
          />
        </label>

        {error ? (
          <p className="mt-4 text-sm text-[#b45309]" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#111827]">
            {loading
              ? "Loading questions…"
              : `${totalFiltered.toLocaleString()} question${totalFiltered === 1 ? "" : "s"}`}
          </h2>
        </div>

        {loading ? (
          <ul className="mt-6 grid list-none grid-cols-1 gap-5 md:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </ul>
        ) : paginatedQuestions.length === 0 ? (
          <p className="mt-8 text-center text-[#6b7280]">
            {error ? "Try again later." : "No questions match your filters."}
          </p>
        ) : (
          <ul className="mt-6 grid list-none grid-cols-1 gap-5 md:grid-cols-2">
            {paginatedQuestions.map((q) => (
              <QuestionCard key={q.id} q={q} />
            ))}
          </ul>
        )}

        {!loading && !error && totalFiltered > PAGE_SIZE && (
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#e5e7eb] pt-6 text-sm">
            <span className="text-[#6b7280]">
              Page {pageClamped} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pageClamped <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#e5e7eb] px-4 py-2 font-medium text-[#374151] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pageClamped >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-[#e5e7eb] px-4 py-2 font-medium text-[#374151] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}

        <p className="mt-10 text-center text-sm text-[#6b7280]">
          <Link href="/search" className="font-medium text-[#5e5ce6] hover:underline">
            Open Search &amp; Browse
          </Link>
        </p>
      </div>
    </div>
  );
}
