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
  exportQuestionsCsv,
  exportQuestionsJsonUrl,
  fetchPapers,
  fetchQuestions,
  isApiTimeoutError,
  type PaperSummary,
  type QuestionSummary,
} from "@/lib/api";
import {
  categoryAsString,
  categoryToTags,
  homeTopicToSearchParam,
  isHomeTopic,
  type HomeTopic,
} from "@/lib/topicMapping";

const PAGE_SIZE = 20;
const FETCH_TIMEOUT_MS = 30_000;
const FETCH_RETRY_ATTEMPTS = 3;
const FETCH_RETRY_DELAY_MS = 2_000;

const SIDEBAR_TOPICS: HomeTopic[] = ["Ethics", "Privacy", "Bias", "Governance", "Safety"];

const TECHNOLOGY_OPTIONS = [
  "General AI",
  "Machine Learning",
  "ChatGPT",
  "Generative AI",
  "GPT",
  "Large Language Models",
  "Facial Recognition",
  "AI Surveillance",
] as const;

const GEOGRAPHY_OPTIONS = [
  "United States",
  "United Kingdom",
  "Germany",
  "European Union",
  "China",
  "India",
  "Global",
  "Asia",
] as const;

const RESPONSE_TYPE_OPTIONS = [
  "5-point Likert Scale",
  "7-point Likert Scale",
  "4-point Scale",
  "Binary (Yes/No)",
  "Multiple Choice",
  "Open-ended",
] as const;

const FILTER_CHECKBOX_INITIAL = 6;

type MainTab = "questions" | "papers";
type SortMode = "relevance" | "newest" | "oldest" | "sample";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "relevance", label: "Most Relevant" },
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "sample", label: "Largest Sample" },
];

type PaperGroup = {
  key: string;
  paperId: string | null;
  title: string;
  year: number | null;
  questionCount?: number;
};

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

function buildExportParams(opts: {
  debouncedSearch: string;
  topic: HomeTopic | null;
  technologyPipe: string;
  geographyPipe: string;
  responseScalePipe: string;
  yearMin: number | undefined;
  yearMax: number | undefined;
}): Record<string, string | number | undefined> {
  const { debouncedSearch, topic, technologyPipe, geographyPipe, responseScalePipe, yearMin, yearMax } =
    opts;
  return {
    q: debouncedSearch.trim() || undefined,
    search: topic ? homeTopicToSearchParam(topic) : undefined,
    category: technologyPipe || undefined,
    country: geographyPipe || undefined,
    response_scale: responseScalePipe || undefined,
    year_min: yearMin,
    year_max: yearMax,
  };
}

function joinPipeSelection(values: Set<string>): string {
  return Array.from(values)
    .sort()
    .join("|");
}

function truncateRawCategory(raw: string, maxLen: number): string {
  const t = raw.trim();
  if (!t) return "";
  return t.length > maxLen ? `${t.slice(0, maxLen)}…` : t;
}

function CategoryTagBadges({
  category,
  wrapClassName,
}: {
  category: unknown;
  wrapClassName: string;
}) {
  const tags = categoryToTags(category);
  const raw = categoryAsString(category).trim();
  const fallback = truncateRawCategory(raw, 30);
  const pillIndigo =
    "rounded-full bg-[#e0e7ff] px-2.5 py-1 text-xs font-medium text-[#4f46e5]";
  const pillGrey = "rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs text-[#6b7280]";

  if (tags.length > 0) {
    return (
      <div className={`flex flex-wrap gap-2 ${wrapClassName}`}>
        {tags.map((tag, ti) => (
          <span key={`${tag}-${ti}`} className={pillIndigo}>
            {tag}
          </span>
        ))}
      </div>
    );
  }
  if (fallback) {
    return (
      <div className={`flex flex-wrap gap-2 ${wrapClassName}`}>
        <span className={pillGrey}>{fallback}</span>
      </div>
    );
  }
  return null;
}

function parseYearField(s: string): number | undefined {
  const t = s.trim();
  if (!t) return undefined;
  const n = parseInt(t, 10);
  return Number.isFinite(n) ? n : undefined;
}

function sampleSizeOf(q: QuestionSummary): number {
  const raw = (q as QuestionSummary & { sample_size?: number | string | null }).sample_size;
  const n = Number(raw);
  return Number.isFinite(n) ? n : -1;
}

function sortQuestions(list: QuestionSummary[], mode: SortMode): QuestionSummary[] {
  const arr = [...list];
  if (mode === "newest") {
    arr.sort((a, b) => (b.year ?? -1) - (a.year ?? -1));
  } else if (mode === "oldest") {
    arr.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  } else if (mode === "sample") {
    arr.sort((a, b) => sampleSizeOf(b) - sampleSizeOf(a));
  }
  return arr;
}

function paperSummaryToGroup(p: PaperSummary): PaperGroup {
  const id = String(p.id ?? "").trim();
  return {
    key: id || `doc:${p.document_id ?? "unknown"}`,
    paperId: id || null,
    title: (p.title || p.document_id || "Untitled").trim(),
    year: p.year != null && Number.isFinite(Number(p.year)) ? Number(p.year) : null,
  };
}

function sortPaperGroups(list: PaperGroup[], mode: SortMode): PaperGroup[] {
  const arr = [...list];
  if (mode === "newest") {
    arr.sort((a, b) => (b.year ?? -1) - (a.year ?? -1));
  } else if (mode === "oldest") {
    arr.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  } else if (mode === "relevance") {
    arr.sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
    );
  }
  return arr;
}

/**
 * Accessible custom listbox for the sort control (matches the Figma design;
 * a native <select> cannot style its open menu consistently).
 */
function SortSelect({
  value,
  onChange,
}: {
  value: SortMode;
  onChange: (mode: SortMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, SORT_OPTIONS.findIndex((o) => o.value === value))
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selectedIndex = Math.max(0, SORT_OPTIONS.findIndex((o) => o.value === value));
  const selected = SORT_OPTIONS[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setActiveIndex(selectedIndex);
      listRef.current?.focus();
    }
  }, [open, selectedIndex]);

  const choose = (index: number) => {
    onChange(SORT_OPTIONS[index].value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, SORT_OPTIONS.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(SORT_OPTIONS.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(activeIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Sort by"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="flex h-11 min-w-[190px] items-center justify-between gap-3 rounded-xl bg-white px-4 text-left text-base font-medium text-[#1e2a4a] shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[#5e5ce6]"
      >
        <span className="truncate">{selected.label}</span>
        <svg
          className={`h-4 w-4 shrink-0 text-[#1e2a4a] transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-label="Sort by"
          aria-activedescendant={`sort-option-${SORT_OPTIONS[activeIndex].value}`}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
          className="absolute right-0 z-30 mt-2 w-full min-w-[190px] rounded-xl border border-[#eceef3] bg-white p-1.5 shadow-lg outline-none"
        >
          {SORT_OPTIONS.map((opt, i) => {
            const isSelected = opt.value === value;
            const isActive = i === activeIndex;
            return (
              <li
                key={opt.value}
                id={`sort-option-${opt.value}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-base font-medium transition-colors ${
                  isSelected
                    ? "bg-[#4f46e5] text-white"
                    : isActive
                      ? "bg-[#f2f1fb] text-[#1e2a4a]"
                      : "text-[#1e2a4a]"
                } ${isActive && !isSelected ? "ring-1 ring-inset ring-[#c7d2fe]" : ""}`}
              >
                <span>{opt.label}</span>
                {isSelected && (
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="m5 13 4 4L19 7" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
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

function ChevronDown({ className, open }: { className?: string; open?: boolean }) {
  return (
    <svg
      className={`${className ?? ""} transition-transform ${open ? "rotate-180" : ""}`}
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
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SlidersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M9 21H5M15 15h-4M19 9h-4" strokeLinecap="round" />
    </svg>
  );
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <path d="M16 2v4M8 2v4M3 10h18" strokeLinecap="round" />
    </svg>
  );
}

function GridViewIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z" opacity=".9" />
    </svg>
  );
}

function ListViewIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
    </svg>
  );
}

function QuestionCard({ q, listMode }: { q: QuestionSummary; listMode?: boolean }) {
  const id = String(q.id ?? "").trim();
  const text = (q.question_text_snippet || "").trim() || "—";
  const resolvedSource = (q.paper_title || q.source_title || "").trim();
  const source = resolvedSource || "Source unavailable";
  const sourceHref = resolvedSource && q.paper_id ? `/papers/${encodeURIComponent(q.paper_id)}` : null;
  const displayYear = q.display_year ?? q.year;
  const year = displayYear != null ? String(displayYear) : "Year unavailable";
  const cat = (q as QuestionSummary & { category?: unknown }).category;

  const pad = listMode ? "p-4" : "p-5";
  const rounded = listMode ? "rounded-xl" : "rounded-2xl";
  const tagWrap = listMode ? "mb-2" : "mb-3";

  return (
    <li className={`${rounded} border border-[#e5e7eb] bg-white ${pad} shadow-sm transition hover:shadow-md`}>
      {listMode ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <CategoryTagBadges category={cat} wrapClassName={tagWrap} />
            <p className="text-[15px] font-semibold leading-snug text-[#111827]">{text}</p>
            {sourceHref ? (
              <Link href={sourceHref} className="mt-2 line-clamp-1 block text-sm text-[#4f46e5] hover:underline">
                {source}
              </Link>
            ) : (
              <p className="mt-2 line-clamp-1 text-sm text-[#6b7280]">{source}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-4 text-sm text-[#6b7280]">
            <span className="inline-flex items-center gap-1">
              <CalendarIcon className="text-[#9ca3af]" />
              {year}
            </span>
            {id ? (
              <Link
                href={`/questions/${encodeURIComponent(id)}`}
                className="font-semibold text-[#4f46e5] hover:underline"
              >
                View
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <CategoryTagBadges category={cat} wrapClassName={tagWrap} />
          <p className="text-[15px] font-semibold leading-snug text-[#111827]">{text}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-[#6b7280]">
            <span className="inline-flex items-center gap-1">
              <CalendarIcon className="text-[#9ca3af]" />
              {year}
            </span>
          </div>
          <div className="mt-4 border-t border-[#f3f4f6] pt-3">
            <p className="text-xs text-[#6b7280]">Source / paper</p>
            {sourceHref ? (
              <Link href={sourceHref} className="mt-1 line-clamp-2 block text-sm font-medium text-[#4f46e5] hover:underline">
                {source}
              </Link>
            ) : (
              <p className="mt-1 line-clamp-2 text-sm font-medium text-[#111827]">{source}</p>
            )}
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
        </>
      )}
    </li>
  );
}

function PaperCard({ paper, listMode }: { paper: PaperGroup; listMode?: boolean }) {
  const href = paper.paperId ? `/papers/${encodeURIComponent(paper.paperId)}` : null;
  const year = paper.year != null ? String(paper.year) : "—";
  const pad = listMode ? "p-4" : "p-5";
  const rounded = listMode ? "rounded-xl" : "rounded-2xl";

  const meta = (
    <div className={`flex flex-wrap items-center gap-3 text-sm text-[#6b7280] ${listMode ? "" : "mt-3"}`}>
      <span className="inline-flex items-center gap-1">
        <CalendarIcon className="text-[#9ca3af]" />
        {year}
      </span>
      {paper.questionCount != null ? (
        <span>
          {paper.questionCount} question{paper.questionCount === 1 ? "" : "s"}
        </span>
      ) : null}
    </div>
  );

  if (listMode) {
    return (
      <li className={`${rounded} border border-[#e5e7eb] bg-white ${pad} shadow-sm transition hover:shadow-md`}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[#111827]">
            {href ? (
              <Link href={href} className="hover:text-[#4f46e5] hover:underline">
                {paper.title}
              </Link>
            ) : (
              paper.title
            )}
          </p>
          {meta}
          {href ? (
            <Link
              href={href}
              className="shrink-0 text-sm font-semibold text-[#4f46e5] hover:underline sm:ml-2"
            >
              View
            </Link>
          ) : null}
        </div>
        {!href ? (
          <p className="mt-2 text-xs text-[#9ca3af]">No paper record id linked.</p>
        ) : null}
      </li>
    );
  }

  const inner = (
    <>
      <p className="text-[15px] font-semibold leading-snug text-[#111827]">{paper.title}</p>
      {meta}
    </>
  );

  return (
    <li className={`${rounded} border border-[#e5e7eb] bg-white ${pad} shadow-sm transition hover:shadow-md`}>
      {href ? (
        <Link href={href} className="block hover:opacity-95">
          {inner}
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#4f46e5]">
            View paper
            <ChevronRight className="h-4 w-4" />
          </span>
        </Link>
      ) : (
        <div>
          {inner}
          <p className="mt-2 text-xs text-[#9ca3af]">No paper record id — open a question to find the study.</p>
        </div>
      )}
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

function PaperCardSkeleton() {
  return (
    <li className="animate-pulse rounded-2xl border border-[#e5e7eb] bg-white p-5">
      <div className="space-y-2">
        <div className="h-5 w-[85%] rounded bg-[#e5e7eb]" />
        <div className="h-4 w-40 rounded bg-[#e5e7eb]" />
      </div>
    </li>
  );
}

function CollapsibleFilterSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[#e5e7eb] py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={open}
      >
        <h3 className="text-sm font-semibold text-[#111827]">{title}</h3>
        <ChevronDown className="shrink-0 text-[#6b7280]" open={open} />
      </button>
      {open ? <div className="mt-3 space-y-2">{children}</div> : null}
    </div>
  );
}

function FilterCheckboxesWithMore({
  options,
  selected,
  onToggle,
  initialVisible = FILTER_CHECKBOX_INITIAL,
}: {
  options: readonly string[];
  selected: Set<string>;
  onToggle: (value: string) => void;
  initialVisible?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const cap = Math.min(initialVisible, options.length);
  const hiddenCount = options.length - cap;
  const visibleOpts = expanded ? options : options.slice(0, cap);

  return (
    <>
      {visibleOpts.map((opt) => (
        <label key={opt} className="flex cursor-pointer items-start gap-2 text-sm text-[#374151]">
          <input
            type="checkbox"
            checked={selected.has(opt)}
            onChange={() => onToggle(opt)}
            className="mt-0.5 rounded border-[#d1d5db] text-[#4f46e5] focus:ring-[#4f46e5]"
          />
          <span className="leading-snug">{opt}</span>
        </label>
      ))}
      {!expanded && hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="text-xs font-medium text-[#4f46e5] hover:underline"
        >
          Show more ({hiddenCount})
        </button>
      ) : null}
    </>
  );
}

export default function DatabaseExplorer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fetchGenerationRef = useRef(0);

  const topicParam = searchParams.get("topic");
  const topicFromUrl: HomeTopic | null =
    topicParam && isHomeTopic(topicParam) ? topicParam : null;

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [selectedTechnologies, setSelectedTechnologies] = useState<Set<string>>(() => new Set());
  const [selectedGeography, setSelectedGeography] = useState<Set<string>>(() => new Set());
  const [selectedResponseTypes, setSelectedResponseTypes] = useState<Set<string>>(() => new Set());
  const [yearMinInput, setYearMinInput] = useState("");
  const [yearMaxInput, setYearMaxInput] = useState("");

  const technologyPipe = useMemo(() => joinPipeSelection(selectedTechnologies), [selectedTechnologies]);
  const geographyPipe = useMemo(() => joinPipeSelection(selectedGeography), [selectedGeography]);
  const responseScalePipe = useMemo(
    () => joinPipeSelection(selectedResponseTypes),
    [selectedResponseTypes]
  );

  const [page, setPage] = useState(1);
  const [mainTab, setMainTab] = useState<MainTab>("questions");
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>("relevance");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [questionRows, setQuestionRows] = useState<QuestionSummary[]>([]);
  const [questionsTotal, setQuestionsTotal] = useState(0);
  const [paperRows, setPaperRows] = useState<PaperGroup[]>([]);
  const [papersTotal, setPapersTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const qParam = searchParams.get("q");
  useEffect(() => {
    if (qParam != null && qParam !== "") {
      setSearchInput(qParam);
      setDebouncedSearch(qParam.trim());
    }
  }, [qParam]);

  const yearMinParsed = useMemo(() => parseYearField(yearMinInput), [yearMinInput]);
  const yearMaxParsed = useMemo(() => parseYearField(yearMaxInput), [yearMaxInput]);

  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearch,
    topicParam,
    technologyPipe,
    geographyPipe,
    responseScalePipe,
    yearMinInput,
    yearMaxInput,
    mainTab,
  ]);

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
            if (mainTab === "questions") {
              const res = await fetchQuestions(
                {
                  q: debouncedSearch || undefined,
                  search: topicFromUrl ? homeTopicToSearchParam(topicFromUrl) : undefined,
                  country: geographyPipe || undefined,
                  category: technologyPipe || undefined,
                  response_scale: responseScalePipe || undefined,
                  year_min: yearMinParsed,
                  year_max: yearMaxParsed,
                  page,
                  page_size: PAGE_SIZE,
                },
                { signal: ac.signal, timeoutMs: FETCH_TIMEOUT_MS }
              );
              if (gen !== fetchGenerationRef.current) return;
              const rows = Array.isArray(res?.questions) ? res.questions : [];
              const total = typeof res?.total === "number" ? res.total : rows.length;
              setQuestionRows(rows);
              setQuestionsTotal(total);
            } else {
              const res = await fetchPapers(
                {
                  q: debouncedSearch || undefined,
                  country: geographyPipe || undefined,
                  year_min: yearMinParsed,
                  year_max: yearMaxParsed,
                  page,
                  page_size: PAGE_SIZE,
                },
                { signal: ac.signal, timeoutMs: FETCH_TIMEOUT_MS }
              );
              if (gen !== fetchGenerationRef.current) return;
              const papers = Array.isArray(res?.papers) ? res.papers : [];
              const total = typeof res?.total === "number" ? res.total : papers.length;
              setPaperRows(papers.map(paperSummaryToGroup));
              setPapersTotal(total);
            }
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
        setQuestionRows([]);
        setPaperRows([]);
        setError(isApiTimeoutError(lastError) ? API_TIMEOUT_MESSAGE : API_ERROR_MESSAGE);
      } finally {
        if (gen === fetchGenerationRef.current) setLoading(false);
      }
    })();

    return () => ac.abort();
  }, [
    mainTab,
    page,
    debouncedSearch,
    topicParam,
    technologyPipe,
    geographyPipe,
    responseScalePipe,
    yearMinParsed,
    yearMaxParsed,
  ]);

  const setTopicInUrl = useCallback(
    (next: HomeTopic | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next) params.set("topic", next);
      else params.delete("topic");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      setPage(1);
    },
    [pathname, router, searchParams]
  );

  const clearFilters = () => {
    setSelectedTechnologies(new Set());
    setSelectedGeography(new Set());
    setSelectedResponseTypes(new Set());
    setYearMinInput("");
    setYearMaxInput("");
    setTopicInUrl(null);
    setPage(1);
  };

  const toggleTechnology = (value: string) => {
    setSelectedTechnologies((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const toggleGeography = (value: string) => {
    setSelectedGeography((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const toggleResponseType = (value: string) => {
    setSelectedResponseTypes((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const hasActiveFilters =
    topicFromUrl != null ||
    selectedTechnologies.size > 0 ||
    selectedGeography.size > 0 ||
    selectedResponseTypes.size > 0 ||
    yearMinInput.trim() !== "" ||
    yearMaxInput.trim() !== "";

  const sortedQuestions = useMemo(
    () => sortQuestions(questionRows, sortMode),
    [questionRows, sortMode]
  );

  const sortedPapers = useMemo(
    () => sortPaperGroups(paperRows, sortMode),
    [paperRows, sortMode]
  );

  const questionTotalPages = Math.max(1, Math.ceil(questionsTotal / PAGE_SIZE));
  const paperTotalPages = Math.max(1, Math.ceil(papersTotal / PAGE_SIZE));
  const activeTotalPages = mainTab === "questions" ? questionTotalPages : paperTotalPages;
  const pageClamped = Math.min(page, activeTotalPages);

  useEffect(() => {
    if (page !== pageClamped) setPage(pageClamped);
  }, [page, pageClamped]);

  const listMode = viewMode === "list";
  const gridClass =
    listMode ? "grid list-none grid-cols-1 gap-4" : "grid list-none grid-cols-1 gap-5 md:grid-cols-2";

  const exportQueryParams = useMemo(
    () =>
      buildExportParams({
        debouncedSearch,
        topic: topicFromUrl,
        technologyPipe,
        geographyPipe,
        responseScalePipe,
        yearMin: yearMinParsed,
        yearMax: yearMaxParsed,
      }),
    [
      debouncedSearch,
      topicFromUrl,
      technologyPipe,
      geographyPipe,
      responseScalePipe,
      yearMinParsed,
      yearMaxParsed,
    ]
  );

  const headerCountLabel =
    mainTab === "questions"
      ? `${questionsTotal.toLocaleString()} questions`
      : `${papersTotal.toLocaleString()} papers`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="border-b border-[#e5e7eb] pb-8">
        <h1 className="text-3xl font-bold tracking-tight text-[#111827]">Search Database</h1>
        <p className="mt-2 text-[#6b7280]">
          Explore 1,000+ survey questions about AI research, ethics, and governance
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setFiltersVisible((v) => !v)}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 py-2 text-sm font-medium text-[#374151] shadow-sm transition hover:bg-[#f9fafb]"
          >
            <SlidersIcon className="text-[#6b7280]" />
            {filtersVisible ? "Hide filters" : "Show filters"}
          </button>
          <p className="text-sm text-[#6b7280]">
            {!loading && !error ? (
              <span className="font-semibold text-[#111827]">{headerCountLabel}</span>
            ) : (
              <span>Loading…</span>
            )}
          </p>
        </div>
      </header>

      {error ? (
        <p className="mt-6 text-sm text-[#b45309]" role="alert">
          {error}
        </p>
      ) : null}

      <div className={`mt-8 flex flex-col gap-8 ${filtersVisible ? "lg:flex-row lg:items-start" : ""}`}>
        {filtersVisible ? (
          <aside className="w-full shrink-0 lg:w-[250px]">
            <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:rounded-xl lg:border lg:border-[#e5e7eb] lg:bg-[#fafafa] lg:p-4">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <SlidersIcon className="text-[#6b7280]" />
                  Filters
                </h2>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-semibold text-[#4f46e5] hover:underline"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
              <p className="mb-4 text-xs text-[#6b7280]">
                Multi-select options are combined with OR and sent to the API (pipe-separated). Topic uses the{" "}
                <code className="rounded bg-[#e5e7eb] px-1">search</code> param; technologies use{" "}
                <code className="rounded bg-[#e5e7eb] px-1">category</code>; geography uses{" "}
                <code className="rounded bg-[#e5e7eb] px-1">country</code>; response types use{" "}
                <code className="rounded bg-[#e5e7eb] px-1">response_scale</code>.
              </p>

              <CollapsibleFilterSection title="Topic">
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#374151]">
                    <input
                      type="radio"
                      name="db-topic"
                      checked={topicFromUrl == null}
                      onChange={() => setTopicInUrl(null)}
                      className="border-[#d1d5db] text-[#4f46e5] focus:ring-[#4f46e5]"
                    />
                    <span>All Topics</span>
                  </label>
                  {SIDEBAR_TOPICS.map((t) => (
                    <label key={t} className="flex cursor-pointer items-center gap-2 text-sm text-[#374151]">
                      <input
                        type="radio"
                        name="db-topic"
                        checked={topicFromUrl === t}
                        onChange={() => setTopicInUrl(t)}
                        className="border-[#d1d5db] text-[#4f46e5] focus:ring-[#4f46e5]"
                      />
                      <span>{t}</span>
                    </label>
                  ))}
                </div>
              </CollapsibleFilterSection>

              <CollapsibleFilterSection title="Technologies">
                <FilterCheckboxesWithMore
                  options={TECHNOLOGY_OPTIONS}
                  selected={selectedTechnologies}
                  onToggle={toggleTechnology}
                />
              </CollapsibleFilterSection>

              <CollapsibleFilterSection title="Geography">
                <FilterCheckboxesWithMore
                  options={GEOGRAPHY_OPTIONS}
                  selected={selectedGeography}
                  onToggle={toggleGeography}
                />
              </CollapsibleFilterSection>

              <CollapsibleFilterSection title="Year range">
                <div className="flex gap-2">
                  <label className="flex flex-1 flex-col text-xs font-medium text-[#374151]">
                    From
                    <input
                      type="number"
                      inputMode="numeric"
                      value={yearMinInput}
                      onChange={(e) => setYearMinInput(e.target.value)}
                      placeholder="YYYY"
                      className="mt-1 rounded-lg border border-[#e5e7eb] px-2 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                  <label className="flex flex-1 flex-col text-xs font-medium text-[#374151]">
                    To
                    <input
                      type="number"
                      inputMode="numeric"
                      value={yearMaxInput}
                      onChange={(e) => setYearMaxInput(e.target.value)}
                      placeholder="YYYY"
                      className="mt-1 rounded-lg border border-[#e5e7eb] px-2 py-1.5 text-sm text-[#111827]"
                    />
                  </label>
                </div>
              </CollapsibleFilterSection>

              <CollapsibleFilterSection title="Response types">
                <FilterCheckboxesWithMore
                  options={RESPONSE_TYPE_OPTIONS}
                  selected={selectedResponseTypes}
                  onToggle={toggleResponseType}
                  initialVisible={RESPONSE_TYPE_OPTIONS.length}
                />
              </CollapsibleFilterSection>
            </div>
          </aside>
        ) : null}

        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="db-search">
            Search questions, studies, or topics
          </label>
          <input
            id="db-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search questions, studies, or topics…"
            className="mb-6 w-full rounded-full border border-[#e5e7eb] bg-[#f9fafb] py-3.5 pl-5 pr-4 text-[#111827] placeholder:text-[#9ca3af] focus:border-[#5e5ce6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5e5ce6]/20"
          />

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-full border border-[#e5e7eb] bg-[#f3f4f6] p-1">
              <button
                type="button"
                onClick={() => {
                  setMainTab("questions");
                  setPage(1);
                }}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  mainTab === "questions"
                    ? "bg-white text-[#111827] shadow-sm"
                    : "text-[#6b7280] hover:text-[#111827]"
                }`}
              >
                Questions
              </button>
              <button
                type="button"
                onClick={() => {
                  setMainTab("papers");
                  setPage(1);
                }}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  mainTab === "papers"
                    ? "bg-white text-[#111827] shadow-sm"
                    : "text-[#6b7280] hover:text-[#111827]"
                }`}
              >
                Papers
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-[#9ca3af] max-sm:w-full">
                Sort applies to the current page only.
              </p>
              <SortSelect
                value={sortMode}
                onChange={(mode) => {
                  setSortMode(mode);
                  setPage(1);
                }}
              />
              <div
                className="flex rounded-lg border border-[#e5e7eb] bg-white p-0.5"
                role="group"
                aria-label="View layout"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  className={`rounded-md p-2 ${viewMode === "grid" ? "bg-[#e9e8fd] text-[#5e5ce6]" : "text-[#6b7280]"}`}
                  title="Grid view"
                >
                  <GridViewIcon />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  className={`rounded-md p-2 ${viewMode === "list" ? "bg-[#e9e8fd] text-[#5e5ce6]" : "text-[#6b7280]"}`}
                  title="List view"
                >
                  <ListViewIcon />
                </button>
              </div>
            </div>
          </div>

          {mainTab === "questions" ? (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={exportQuestionsCsv(exportQueryParams)}
                  download="questions.csv"
                  className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb]"
                >
                  Export CSV
                </a>
                <a
                  href={exportQuestionsJsonUrl(exportQueryParams)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb]"
                >
                  Export JSON
                </a>
              </div>

              <h2 className="mt-6 text-lg font-semibold text-[#111827]">
                {loading ? "Loading questions…" : `${questionsTotal.toLocaleString()} questions`}
              </h2>

              {loading ? (
                <ul className={`mt-6 ${gridClass}`}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <CardSkeleton key={i} />
                  ))}
                </ul>
              ) : sortedQuestions.length === 0 ? (
                <p className="mt-8 text-center text-[#6b7280]">
                  {error ? "Try again later." : "No questions match your filters."}
                </p>
              ) : (
                <ul className={`mt-6 ${gridClass}`}>
                  {sortedQuestions.map((q) => (
                    <QuestionCard key={q.id} q={q} listMode={listMode} />
                  ))}
                </ul>
              )}

              {!loading && !error && questionTotalPages > 1 ? (
                <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#e5e7eb] pt-6 text-sm">
                  <span className="text-[#6b7280]">
                    Page {pageClamped} of {questionTotalPages}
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
                      disabled={pageClamped >= questionTotalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-lg border border-[#e5e7eb] px-4 py-2 font-medium text-[#374151] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <p className="mt-4 text-xs text-[#6b7280]">
                Papers are listed from <code className="rounded bg-[#f3f4f6] px-1">/api/papers</code>. Topic, technologies,
                and response-type filters apply to the Questions tab only; geography and year range apply here too.
              </p>

              <h2 className="mt-4 text-lg font-semibold text-[#111827]">
                {loading ? "Loading papers…" : `${papersTotal.toLocaleString()} papers`}
              </h2>

              {loading ? (
                <ul className={`mt-6 ${gridClass}`}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <PaperCardSkeleton key={i} />
                  ))}
                </ul>
              ) : sortedPapers.length === 0 ? (
                <p className="mt-8 text-center text-[#6b7280]">
                  {error ? "Try again later." : "No papers match your filters."}
                </p>
              ) : (
                <ul className={`mt-6 ${gridClass}`}>
                  {sortedPapers.map((paper) => (
                    <PaperCard key={paper.key} paper={paper} listMode={listMode} />
                  ))}
                </ul>
              )}

              {!loading && !error && paperTotalPages > 1 ? (
                <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#e5e7eb] pt-6 text-sm">
                  <span className="text-[#6b7280]">
                    Page {pageClamped} of {paperTotalPages}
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
                      disabled={pageClamped >= paperTotalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-lg border border-[#e5e7eb] px-4 py-2 font-medium text-[#374151] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
