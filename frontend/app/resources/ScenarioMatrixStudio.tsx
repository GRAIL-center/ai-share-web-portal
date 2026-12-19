"use client";

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { parseAiShareExport, SAMPLE_CSV_SNIPPET } from "@/lib/export-parser";
import {
  ALL_CORE_THEMES,
  buildScenarioCasesFromQuestions,
  computeMatrixComparisonSummary,
  CURATED_SCENARIO_CASES,
  DEFAULT_SELECTED_CASE_IDS,
  filterScenarioCases,
  getAvailableConstructs,
  getAvailableDomains,
  MATRIX_MAX_SELECTION,
  MATRIX_MIN_SELECTION,
  resolveSelectedCases,
  toggleScenarioSelection,
  type ScenarioCase,
} from "@/lib/scenario-matrix";
import { generateCasePacket } from "@/lib/case-packet-export";
import type { HomeTopic } from "@/lib/topicMapping";

type PreviewTabId = "markdown" | "csv";
type CatalogSource = "curated" | "imported";

const PREVIEW_TABS: Array<{
  id: PreviewTabId;
  label: string;
  filename: string;
  mimeType: string;
}> = [
  {
    id: "markdown",
    label: "Markdown Discussion Guide (.md)",
    filename: "ai-share-classroom-case-packet.md",
    mimeType: "text/markdown;charset=utf-8",
  },
  {
    id: "csv",
    label: "CSV Matrix (.csv)",
    filename: "ai-share-scenario-matrix.csv",
    mimeType: "text/csv;charset=utf-8",
  },
];

const QUICK_PRESETS: Array<{
  id: string;
  label: string;
  caseIds: string[];
}> = [
  {
    id: "cross-domain",
    label: "Cross-domain starter (3)",
    caseIds: DEFAULT_SELECTED_CASE_IDS,
  },
  {
    id: "governance-liability",
    label: "Governance & liability (4)",
    caseIds: [
      CURATED_SCENARIO_CASES[1].id,
      CURATED_SCENARIO_CASES[4].id,
      CURATED_SCENARIO_CASES[6].id,
      CURATED_SCENARIO_CASES[7].id,
    ],
  },
  {
    id: "ethics-privacy-bias",
    label: "Ethics, privacy & bias (4)",
    caseIds: [
      CURATED_SCENARIO_CASES[2].id,
      CURATED_SCENARIO_CASES[3].id,
      CURATED_SCENARIO_CASES[5].id,
      CURATED_SCENARIO_CASES[6].id,
    ],
  },
];

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function CopyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function UploadIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function provenanceBadge(provenance: ScenarioCase["provenance"]): {
  label: string;
  className: string;
} {
  if (provenance === "curated-sample") {
    return {
      label: "AI SHARE sample",
      className: "bg-[#e9e8fd] text-[#3730a3]",
    };
  }
  if (provenance === "imported-export") {
    return {
      label: "Imported record",
      className: "bg-[#d1fae5] text-[#065f46]",
    };
  }
  return {
    label: "Schema template",
    className: "bg-[#fef3c7] text-[#92400e]",
  };
}

export default function ScenarioMatrixStudio() {
  const searchInputId = useId();
  const domainSelectId = useId();
  const constructSelectId = useId();
  const guideTitleId = useId();
  const courseContextId = useId();
  const importFileId = useId();
  const previewTabPrefix = useId();

  const [catalogSource, setCatalogSource] = useState<CatalogSource>("curated");
  const [importedCases, setImportedCases] = useState<ScenarioCase[]>([]);
  const [importError, setImportError] = useState<string | null>(null);

  const activeCatalog = useMemo(
    () =>
      catalogSource === "imported" && importedCases.length > 0
        ? importedCases
        : CURATED_SCENARIO_CASES,
    [catalogSource, importedCases]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(
    DEFAULT_SELECTED_CASE_IDS
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [themeFilter, setThemeFilter] = useState<HomeTopic | "All">("All");
  const [domainFilter, setDomainFilter] = useState<string>("All");
  const [constructFilter, setConstructFilter] = useState<string>("All");

  // Export configuration
  const [guideTitle, setGuideTitle] = useState<string>(
    "AI SHARE Classroom Case-Packet Discussion Guide"
  );
  const [courseContext, setCourseContext] = useState<string>("");
  const [includeCitations, setIncludeCitations] = useState<boolean>(true);
  const [includeDeliberationPrompts, setIncludeDeliberationPrompts] =
    useState<boolean>(true);
  const [includeLicenseNotice, setIncludeLicenseNotice] =
    useState<boolean>(true);

  // Preview tab & live announcements
  const [activePreviewTab, setActivePreviewTab] =
    useState<PreviewTabId>("markdown");
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [copiedTab, setCopiedTab] = useState<PreviewTabId | null>(null);
  const previewTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const domains = useMemo(
    () => getAvailableDomains(activeCatalog),
    [activeCatalog]
  );
  const constructs = useMemo(
    () => getAvailableConstructs(activeCatalog),
    [activeCatalog]
  );

  const filteredCases = useMemo(
    () =>
      filterScenarioCases(activeCatalog, {
        query: searchQuery,
        theme: themeFilter,
        domain: domainFilter,
        construct: constructFilter,
      }),
    [activeCatalog, searchQuery, themeFilter, domainFilter, constructFilter]
  );

  const selectedCases = useMemo(
    () =>
      resolveSelectedCases(selectedIds, activeCatalog, MATRIX_MAX_SELECTION),
    [selectedIds, activeCatalog]
  );

  const comparisonSummary = useMemo(
    () => computeMatrixComparisonSummary(selectedCases),
    [selectedCases]
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const packet = useMemo(
    () =>
      generateCasePacket(selectedCases, {
        guideTitle,
        courseContext,
        generatedAt: todayIso,
        includeCitations,
        includeDeliberationPrompts,
        includeLicenseNotice,
      }),
    [
      selectedCases,
      guideTitle,
      courseContext,
      todayIso,
      includeCitations,
      includeDeliberationPrompts,
      includeLicenseNotice,
    ]
  );

  const handleToggleCase = useCallback((caseItem: ScenarioCase) => {
    setSelectedIds((prev) => {
      const result = toggleScenarioSelection(
        prev,
        caseItem.id,
        MATRIX_MAX_SELECTION
      );
      if (result.action === "added") {
        setLiveStatus(
          `Added ${caseItem.code} (${caseItem.title}). ${result.nextIds.length} of ${MATRIX_MAX_SELECTION} cases selected.`
        );
      } else if (result.action === "removed") {
        setLiveStatus(
          `Removed ${caseItem.code}. ${result.nextIds.length} of ${MATRIX_MAX_SELECTION} cases selected.`
        );
      } else {
        setLiveStatus(
          `Selection limit reached. Remove a case before adding ${caseItem.code} (maximum ${MATRIX_MAX_SELECTION} cases).`
        );
      }
      return result.nextIds;
    });
  }, []);

  const handleApplyPreset = useCallback(
    (presetLabel: string, ids: string[]) => {
      setCatalogSource("curated");
      setSelectedIds(ids);
      setLiveStatus(`Loaded preset "${presetLabel}" with ${ids.length} cases.`);
    },
    []
  );

  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setThemeFilter("All");
    setDomainFilter("All");
    setConstructFilter("All");
    setLiveStatus("Cleared all scenario matrix filters.");
  }, []);

  const handleImportFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === "string" ? reader.result : "";
        const parsed = parseAiShareExport(text, file.name);
        if (parsed.questions.length < MATRIX_MIN_SELECTION) {
          setImportError(
            `Imported file contained ${parsed.questions.length} question record(s). Provide at least ${MATRIX_MIN_SELECTION} questions to compare cases side by side.`
          );
          return;
        }
        const cases = buildScenarioCasesFromQuestions(parsed.questions);
        setImportedCases(cases);
        setCatalogSource("imported");
        const initialSelection = cases
          .slice(0, Math.min(3, MATRIX_MAX_SELECTION))
          .map((c) => c.id);
        setSelectedIds(initialSelection);
        setSearchQuery("");
        setThemeFilter("All");
        setDomainFilter("All");
        setConstructFilter("All");
        setLiveStatus(
          `Imported ${cases.length} AI SHARE questions from ${file.name}. Selected ${initialSelection.length} cases for comparison.`
        );
      } catch (err) {
        setImportError(
          err instanceof Error
            ? err.message
            : "Could not parse the uploaded AI SHARE export."
        );
      }
    };
    reader.onerror = () => {
      setImportError("Could not read the selected file in your browser.");
    };
    reader.readAsText(file);
  }, []);

  const handleLoadSampleCsvImport = useCallback(() => {
    setImportError(null);
    try {
      const parsed = parseAiShareExport(
        SAMPLE_CSV_SNIPPET,
        "ai-share-sample-questions.csv"
      );
      const cases = buildScenarioCasesFromQuestions(parsed.questions);
      setImportedCases(cases);
      setCatalogSource("imported");
      setSelectedIds(cases.map((c) => c.id));
      setLiveStatus(
        `Loaded ${cases.length} cases from the sample CSV export.`
      );
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Could not load sample CSV."
      );
    }
  }, []);

  const handleReturnToCurated = useCallback(() => {
    setCatalogSource("curated");
    setSelectedIds(DEFAULT_SELECTED_CASE_IDS);
    setImportError(null);
    setLiveStatus(
      `Returned to the ${CURATED_SCENARIO_CASES.length} curated AI SHARE scenario cases.`
    );
  }, []);

  const handlePreviewTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % PREVIEW_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = PREVIEW_TABS.length - 1;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      setActivePreviewTab(PREVIEW_TABS[nextIndex].id);
      previewTabRefs.current[nextIndex]?.focus();
    }
  };

  const activeExportText =
    activePreviewTab === "markdown" ? packet.markdown : packet.csv;

  const handleCopy = useCallback(
    async (tabId: PreviewTabId) => {
      const text = tabId === "markdown" ? packet.markdown : packet.csv;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedTab(tabId);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedTab(null), 2500);
        setLiveStatus(
          tabId === "markdown"
            ? "Copied Classroom Case-Packet Markdown discussion guide to clipboard."
            : "Copied Scenario Matrix CSV to clipboard."
        );
      } catch {
        setLiveStatus(
          "Clipboard access was blocked by the browser. Select the preview text to copy manually."
        );
      }
    },
    [packet.markdown, packet.csv]
  );

  const handleDownload = useCallback(
    (tabId: PreviewTabId) => {
      const meta =
        PREVIEW_TABS.find((t) => t.id === tabId) ?? PREVIEW_TABS[0];
      const text = tabId === "markdown" ? packet.markdown : packet.csv;
      const blob = new Blob([text], { type: meta.mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = meta.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setLiveStatus(`Downloaded ${meta.filename}.`);
    },
    [packet.markdown, packet.csv]
  );

  const selectionValid = selectedCases.length >= MATRIX_MIN_SELECTION;
  const atMaxSelection = selectedCases.length >= MATRIX_MAX_SELECTION;

  return (
    <div className="space-y-8">
      {/* Live region for polite screen-reader updates */}
      <div className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </div>

      {/* Intro & Source Controls */}
      <section
        aria-labelledby="scenario-studio-heading"
        className="rounded-2xl border border-[#d1d5db] bg-white p-6 shadow-sm"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#e9e8fd] px-3 py-1 text-xs font-semibold text-[#3730a3]">
                Teaching &amp; Research Matrix
              </span>
              <span className="rounded-full bg-[#eef2ff] px-3 py-1 text-xs font-medium text-[#3730a3]">
                {selectedCases.length} of {MATRIX_MAX_SELECTION} selected (min{" "}
                {MATRIX_MIN_SELECTION})
              </span>
            </div>
            <h2
              id="scenario-studio-heading"
              className="mt-3 text-2xl font-bold text-[#1f2937]"
            >
              AI SHARE Scenario &amp; Stakeholder Trade-Off Matrix
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
              Select between {MATRIX_MIN_SELECTION} and {MATRIX_MAX_SELECTION}{" "}
              AI SHARE scenarios to compare governance dimensions, affected
              stakeholders, risk factors, and survey measurement constructs side
              by side. Export a GitHub-Flavored Markdown classroom discussion
              guide with APA 7th and BibTeX citations or a CSV matrix for
              syllabus planning and coding workshops.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {catalogSource === "imported" ? (
              <button
                type="button"
                onClick={handleReturnToCurated}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#4f46e5] bg-white px-4 py-2 text-xs font-semibold text-[#3730a3] transition hover:bg-[#eef2ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
              >
                Use curated AI SHARE cases
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLoadSampleCsvImport}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#6b7280] bg-white px-4 py-2 text-xs font-semibold text-[#374151] transition hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
              >
                Test CSV import
              </button>
            )}
            <label
              htmlFor={importFileId}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#4f46e5] bg-[#eef2ff] px-4 py-2 text-xs font-semibold text-[#3730a3] transition hover:bg-[#e0e7ff] focus-within:ring-2 focus-within:ring-[#4f46e5] focus-within:ring-offset-2"
            >
              <UploadIcon className="h-3.5 w-3.5" />
              Import JSON/CSV export
              <input
                id={importFileId}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleImportFile}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {importError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#b91c1c] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            {importError}
          </div>
        )}

        {/* Quick presets */}
        {catalogSource === "curated" && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#e5e7eb] pt-4">
            <span className="text-xs font-semibold text-[#374151]">
              Starter comparisons:
            </span>
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.label, preset.caseIds)}
                className="rounded-full border border-[#6b7280] bg-white px-3 py-1.5 text-xs font-medium text-[#1f2937] transition hover:border-[#4f46e5] hover:bg-[#eef2ff] hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Filter & Case Selector */}
      <section
        aria-labelledby="case-selector-heading"
        className="rounded-2xl border border-[#d1d5db] bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3
              id="case-selector-heading"
              className="text-lg font-bold text-[#1f2937]"
            >
              1. Filter and Select Scenarios ({selectedCases.length}/
              {MATRIX_MAX_SELECTION})
            </h3>
            <p className="mt-1 text-sm text-[#4b5563]">
              Filter by AI SHARE theme, domain, survey construct, or keyword,
              then choose {MATRIX_MIN_SELECTION} to {MATRIX_MAX_SELECTION} cases
              to populate the comparison table.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearFilters}
            className="rounded-full border border-[#6b7280] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#374151] transition hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
          >
            Reset filters
          </button>
        </div>

        {/* Filter bar */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor={searchInputId}
              className="block text-xs font-semibold text-[#374151]"
            >
              Keyword search
            </label>
            <input
              id={searchInputId}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search technology, stakeholder, or wording..."
              className="mt-1.5 w-full rounded-xl border border-[#6b7280] bg-white px-3.5 py-2 text-sm text-[#1f2937] placeholder:text-[#4b5563] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            />
          </div>
          <div>
            <label
              htmlFor={domainSelectId}
              className="block text-xs font-semibold text-[#374151]"
            >
              Domain / setting
            </label>
            <select
              id={domainSelectId}
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#6b7280] bg-white px-3.5 py-2 text-sm text-[#1f2937] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            >
              <option value="All">All domains ({domains.length})</option>
              {domains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={constructSelectId}
              className="block text-xs font-semibold text-[#374151]"
            >
              Survey construct
            </label>
            <select
              id={constructSelectId}
              value={constructFilter}
              onChange={(e) => setConstructFilter(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#6b7280] bg-white px-3.5 py-2 text-sm text-[#1f2937] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            >
              <option value="All">All constructs ({constructs.length})</option>
              {constructs.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Theme filter pills */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter scenarios by AI SHARE core theme"
        >
          <span className="text-xs font-semibold text-[#374151]">Theme:</span>
          {(["All", ...ALL_CORE_THEMES] as Array<HomeTopic | "All">).map(
            (theme) => {
              const active = themeFilter === theme;
              return (
                <button
                  key={theme}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemeFilter(theme)}
                  className={
                    active
                      ? "rounded-full bg-[#4f46e5] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                      : "rounded-full border border-[#6b7280] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] transition hover:bg-[#eef2ff] hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                  }
                >
                  {theme}
                </button>
              );
            }
          )}
        </div>

        {/* Case cards */}
        {filteredCases.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#d1d5db] bg-[#f9fafb] p-5 text-center text-sm text-[#4b5563]">
            No scenario cases match your current filter combination. Clear or
            broaden a filter to view available cases.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {filteredCases.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              const disabledAdd = !isSelected && atMaxSelection;
              const badge = provenanceBadge(item.provenance);
              return (
                <div
                  key={item.id}
                  className={`flex flex-col rounded-2xl border p-4 transition ${
                    isSelected
                      ? "border-[#4f46e5] bg-[#eef2ff]/60 shadow-sm"
                      : "border-[#d1d5db] bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-[#1f2937]">
                        {item.code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={disabledAdd}
                      onClick={() => handleToggleCase(item)}
                      className={
                        isSelected
                          ? "rounded-full bg-[#4f46e5] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                          : "rounded-full border border-[#4f46e5] bg-white px-3 py-1 text-xs font-semibold text-[#3730a3] transition hover:bg-[#eef2ff] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                      }
                    >
                      {isSelected ? "Selected" : "Compare"}
                    </button>
                  </div>

                  <h4 className="mt-2.5 text-base font-semibold text-[#1f2937]">
                    {item.title}
                  </h4>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4b5563]">
                    {item.questionText}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-xs font-medium text-[#374151]">
                      {item.domain}
                    </span>
                    {item.themes.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-[#e0e7ff] px-2.5 py-0.5 text-xs font-semibold text-[#3730a3]"
                      >
                        {t}
                      </span>
                    ))}
                    <span className="rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-xs font-medium text-[#374151]">
                      {item.surveyConstruct}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Side-by-side comparison matrix */}
      <section
        aria-labelledby="comparison-matrix-heading"
        className="rounded-2xl border border-[#d1d5db] bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3
              id="comparison-matrix-heading"
              className="text-lg font-bold text-[#1f2937]"
            >
              2. Side-by-Side Trade-Off Matrix
            </h3>
            <p className="mt-1 text-sm text-[#4b5563]">
              Compare ethical and governance dimensions, stakeholder coverage,
              risk factors, and survey instruments across your selected cases.
            </p>
          </div>
          {selectionValid && (
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#3730a3]">
                {comparisonSummary.domains.length} domain
                {comparisonSummary.domains.length === 1 ? "" : "s"}
              </span>
              <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#3730a3]">
                {comparisonSummary.allThemes.length} core theme
                {comparisonSummary.allThemes.length === 1 ? "" : "s"}
              </span>
              <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#3730a3]">
                {comparisonSummary.constructs.length} construct
                {comparisonSummary.constructs.length === 1 ? "" : "s"}
              </span>
            </div>
          )}
        </div>

        {!selectionValid ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#b45309] bg-[#fffbeb] p-4 text-sm text-[#92400e]"
          >
            Select at least {MATRIX_MIN_SELECTION} scenario cases above to
            render the side-by-side comparison matrix and unlock the Classroom
            Case-Packet exporter.
          </div>
        ) : (
          <>
            {/* Overlap summary strip */}
            <div className="mt-4 grid gap-3 rounded-xl border border-[#c7d2fe] bg-[#eef2ff] p-4 text-xs text-[#1f2937] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#3730a3]">
                  Shared themes (2+ cases)
                </p>
                <p className="mt-1 text-[#374151]">
                  {comparisonSummary.sharedThemes.length > 0
                    ? comparisonSummary.sharedThemes.join(", ")
                    : "Each selected case highlights a distinct core theme"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#3730a3]">
                  Contrasting constructs
                </p>
                <p className="mt-1 text-[#374151]">
                  {comparisonSummary.constructs.join(", ")}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#3730a3]">
                  Response formats compared
                </p>
                <p className="mt-1 text-[#374151]">
                  {comparisonSummary.responseTypes.join(", ")}
                </p>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Scenario and stakeholder comparison matrix table"
              className="mt-5 overflow-x-auto rounded-xl border border-[#d1d5db] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
            >
              <table className="min-w-full border-collapse text-left text-sm">
                <caption className="border-b border-[#e5e7eb] bg-[#f9fafb] px-4 py-3 text-left text-xs font-semibold text-[#374151]">
                  Side-by-side comparison of {selectedCases.length} selected AI
                  SHARE scenario cases across governance, stakeholder, risk, and
                  survey measurement dimensions
                </caption>
                <thead>
                  <tr className="border-b border-[#d1d5db] bg-[#f3f4f6]">
                    <th
                      scope="col"
                      className="w-44 min-w-[11rem] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#1f2937]"
                    >
                      Dimension
                    </th>
                    {selectedCases.map((c) => (
                      <th
                        key={c.id}
                        scope="col"
                        className="min-w-[15rem] border-l border-[#e5e7eb] px-4 py-3 align-top text-xs font-bold text-[#1f2937]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span>
                            <span className="block font-mono text-[#3730a3]">
                              {c.code}
                            </span>
                            <span className="mt-0.5 block text-sm font-semibold text-[#1f2937]">
                              {c.title}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleCase(c)}
                            aria-label={`Remove ${c.code} from comparison`}
                            className="shrink-0 rounded-md border border-[#6b7280] bg-white px-2 py-0.5 text-xs font-medium text-[#374151] hover:bg-[#f9fafb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                          >
                            Remove
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Domain &amp; technology
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <p className="font-semibold text-[#1f2937]">
                          {c.domain}
                        </p>
                        <p className="mt-1">{c.technology.join("; ")}</p>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Core AI SHARE themes
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top"
                      >
                        <div className="flex flex-wrap gap-1.5">
                          {c.themes.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-[#e0e7ff] px-2.5 py-0.5 text-xs font-semibold text-[#3730a3]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Respondent group
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        {c.respondentGroup}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Affected stakeholders
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <ul className="list-disc space-y-1 pl-4">
                          {c.affectedStakeholders.map((st) => (
                            <li key={st}>{st}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Governance dimensions
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <ul className="list-disc space-y-1 pl-4">
                          {c.governanceDimensions.map((dim) => (
                            <li key={dim}>{dim}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Key risk factors
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <ul className="list-disc space-y-1 pl-4">
                          {c.riskFactors.map((risk) => (
                            <li key={risk}>{risk}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Survey construct &amp; scale
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <p className="font-semibold text-[#1f2937]">
                          {c.surveyConstruct}
                        </p>
                        <p className="mt-1">
                          {c.responseType}: {c.responseScale}
                        </p>
                        <p className="mt-1 text-[#4b5563]">
                          {c.dontKnowOption}
                        </p>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Geography, year &amp; sample
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        {c.country || c.year !== null || c.sampleSize !== null ? (
                          <div className="space-y-0.5">
                            <p>{c.country ?? "Country not specified"}</p>
                            <p>
                              {c.year !== null ? `Year: ${c.year}` : "Year not specified"}
                              {c.sampleSize !== null
                                ? ` | n=${c.sampleSize.toLocaleString("en-US")}`
                                : ""}
                            </p>
                          </div>
                        ) : (
                          <span>Schema template (no empirical wave)</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Question wording
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs leading-relaxed text-[#1f2937]"
                      >
                        {c.questionText}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="bg-[#f9fafb] px-4 py-3 align-top text-xs font-semibold text-[#1f2937]"
                    >
                      Source &amp; citation key
                    </th>
                    {selectedCases.map((c) => (
                      <td
                        key={c.id}
                        className="border-l border-[#e5e7eb] px-4 py-3 align-top text-xs text-[#374151]"
                      >
                        <p className="font-medium text-[#1f2937]">
                          {c.sourceQuestion.paper_title ?? "Not specified"}
                        </p>
                        {packet.citationKeysByCaseId[c.id] && (
                          <p className="mt-1 font-mono text-[#3730a3]">
                            @{packet.citationKeysByCaseId[c.id]}
                          </p>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Classroom Case-Packet & CSV Exporter */}
      <section
        aria-labelledby="case-packet-exporter-heading"
        className="rounded-2xl border border-[#d1d5db] bg-white p-6 shadow-sm"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h3
              id="case-packet-exporter-heading"
              className="text-lg font-bold text-[#1f2937]"
            >
              3. Classroom Case-Packet Export &amp; CSV Matrix
            </h3>
            <p className="mt-1 text-sm text-[#4b5563]">
              Download a self-contained GitHub-Flavored Markdown seminar guide
              with structured deliberation prompts and APA 7th / BibTeX
              citations, or export the side-by-side matrix as RFC 4180 CSV.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!selectionValid}
              onClick={() => handleDownload("markdown")}
              className="inline-flex items-center gap-2 rounded-full bg-[#4f46e5] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              <DownloadIcon className="h-4 w-4" />
              Classroom Case-Packet Export (.md)
            </button>
            <button
              type="button"
              disabled={!selectionValid}
              onClick={() => handleDownload("csv")}
              className="inline-flex items-center gap-2 rounded-full border border-[#4f46e5] bg-white px-4 py-2 text-xs font-semibold text-[#3730a3] transition hover:bg-[#eef2ff] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              <DownloadIcon className="h-4 w-4" />
              CSV Matrix Export (.csv)
            </button>
          </div>
        </div>

        {/* Customization inputs */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor={guideTitleId}
              className="block text-xs font-semibold text-[#374151]"
            >
              Discussion guide title
            </label>
            <input
              id={guideTitleId}
              type="text"
              value={guideTitle}
              onChange={(e) => setGuideTitle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#6b7280] bg-white px-3.5 py-2 text-sm text-[#1f2937] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            />
          </div>
          <div>
            <label
              htmlFor={courseContextId}
              className="block text-xs font-semibold text-[#374151]"
            >
              Course or seminar label (optional)
            </label>
            <input
              id={courseContextId}
              type="text"
              value={courseContext}
              onChange={(e) => setCourseContext(e.target.value)}
              placeholder="e.g. POL 429: AI Governance Seminar, Week 6"
              className="mt-1.5 w-full rounded-xl border border-[#6b7280] bg-white px-3.5 py-2 text-sm text-[#1f2937] placeholder:text-[#4b5563] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]"
            />
          </div>
        </div>

        <fieldset className="mt-4 flex flex-wrap gap-4 text-xs text-[#374151]">
          <legend className="sr-only">Discussion guide sections</legend>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeDeliberationPrompts}
              onChange={(e) => setIncludeDeliberationPrompts(e.target.checked)}
              className="h-4 w-4 rounded border-[#6b7280] text-[#4f46e5] focus:ring-[#4f46e5]"
            />
            <span>Include classroom deliberation prompts</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeCitations}
              onChange={(e) => setIncludeCitations(e.target.checked)}
              className="h-4 w-4 rounded border-[#6b7280] text-[#4f46e5] focus:ring-[#4f46e5]"
            />
            <span>Include APA 7th and BibTeX citation block</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeLicenseNotice}
              onChange={(e) => setIncludeLicenseNotice(e.target.checked)}
              className="h-4 w-4 rounded border-[#6b7280] text-[#4f46e5] focus:ring-[#4f46e5]"
            />
            <span>Include portal attribution and data-rights notice</span>
          </label>
        </fieldset>

        {/* Accessible Preview Tabs */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Case-packet export preview formats"
            className="inline-flex flex-wrap gap-1 rounded-full border border-[#d1d5db] bg-[#eef0f3] p-1"
          >
            {PREVIEW_TABS.map((t, idx) => {
              const isSelected = activePreviewTab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    previewTabRefs.current[idx] = el;
                  }}
                  id={`${previewTabPrefix}-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`${previewTabPrefix}-panel-${t.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActivePreviewTab(t.id)}
                  onKeyDown={(e) => handlePreviewTabKeyDown(e, idx)}
                  className={
                    isSelected
                      ? "rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#1f2937] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                      : "rounded-full px-4 py-1.5 text-xs font-medium text-[#374151] hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!selectionValid}
            onClick={() => void handleCopy(activePreviewTab)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#6b7280] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f2937] transition hover:bg-[#f3f4f6] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
          >
            <CopyIcon className="h-3.5 w-3.5" />
            {copiedTab === activePreviewTab ? "Copied" : "Copy preview"}
          </button>
        </div>

        <div
          id={`${previewTabPrefix}-panel-${activePreviewTab}`}
          role="tabpanel"
          aria-labelledby={`${previewTabPrefix}-tab-${activePreviewTab}`}
          className="mt-3"
        >
          <pre className="max-h-96 overflow-auto rounded-xl border border-[#d1d5db] bg-[#f9fafb] p-4 font-mono text-xs leading-relaxed text-[#1f2937]">
            {activeExportText}
          </pre>
        </div>

        <p className="mt-4 text-xs text-[#4b5563]">
          Need full RIS or Survey Codebook exports? Open the{" "}
          <Link
            href="/resources?tab=citations"
            className="font-semibold text-[#4338ca] underline underline-offset-2 hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          >
            Citation &amp; Codebook Studio
          </Link>{" "}
          or browse filtered items in the{" "}
          <Link
            href="/database"
            className="font-semibold text-[#4338ca] underline underline-offset-2 hover:text-[#3730a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          >
            Database Explorer
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
