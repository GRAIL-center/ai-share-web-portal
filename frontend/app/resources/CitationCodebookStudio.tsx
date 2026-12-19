"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  fetchPapers,
  fetchQuestions,
  type PaperSummary,
  type QuestionSummary,
} from "@/lib/api";
import {
  AI_SHARE_DATA_RIGHTS_NOTICE,
  AI_SHARE_PORTAL_ATTRIBUTION,
  extractUniquePapersFromQuestions,
  formatAPABibliography,
  formatBibTeXBibliography,
  formatRISBibliography,
  type PaperCitationInput,
} from "@/lib/citations";
import {
  generateMarkdownCodebook,
  type CodebookQuestionInput,
} from "@/lib/codebook-markdown";
import {
  CURATED_SAMPLE_QUESTIONS,
  SAMPLE_CSV_SNIPPET,
  parseAiShareExport,
} from "@/lib/export-parser";

type DataSourceMode = "live" | "import" | "sample";
type ExportFormatTab = "bibtex" | "ris" | "apa" | "codebook";

const FORMAT_TABS: Array<{
  id: ExportFormatTab;
  label: string;
  shortLabel: string;
  extension: string;
  mimeType: string;
  filename: string;
  description: string;
}> = [
  {
    id: "bibtex",
    label: "BibTeX (.bib)",
    shortLabel: "BibTeX",
    extension: ".bib",
    mimeType: "application/x-bibtex;charset=utf-8",
    filename: "ai-share-citations.bib",
    description:
      "LaTeX, Overleaf, Quarto, Pandoc, and Zotero-ready @article / @techreport entries with deterministic keys.",
  },
  {
    id: "ris",
    label: "RIS (.ris)",
    shortLabel: "RIS",
    extension: ".ris",
    mimeType: "application/x-research-info-systems;charset=utf-8",
    filename: "ai-share-citations.ris",
    description:
      "Standard RIS bibliographic records (JOUR / RPRT) for EndNote, Zotero, Mendeley, Covidence, and Rayyan.",
  },
  {
    id: "apa",
    label: "APA 7th (.txt)",
    shortLabel: "APA 7th",
    extension: ".txt",
    mimeType: "text/plain;charset=utf-8",
    filename: "ai-share-references-apa7.txt",
    description:
      "Plain-text APA 7th edition references with the standard AI SHARE portal attribution and data-rights footer.",
  },
  {
    id: "codebook",
    label: "Markdown Codebook (.md)",
    shortLabel: "Codebook",
    extension: ".md",
    mimeType: "text/markdown;charset=utf-8",
    filename: "ai-share-survey-codebook.md",
    description:
      "GitHub-Flavored Markdown data dictionary and per-item blocks formatted for pre-analysis plan appendices.",
  },
];

function mergeLiveQuestionsWithPapers(
  questions: QuestionSummary[],
  papers: PaperSummary[]
): CodebookQuestionInput[] {
  const byId = new Map<string, PaperSummary>();
  const byDocId = new Map<string, PaperSummary>();
  for (const p of papers) {
    byId.set(p.id, p);
    if (p.document_id) {
      byDocId.set(p.document_id.trim(), p);
    }
  }

  return questions.map((q) => {
    const paper =
      (q.paper_id ? byId.get(q.paper_id) ?? byDocId.get(q.paper_id) : undefined) ??
      undefined;
    return {
      id: q.id,
      question_text: q.question_text_snippet ?? null,
      question_text_snippet: q.question_text_snippet ?? null,
      country: q.country ?? paper?.country ?? null,
      year: q.display_year ?? q.survey_year ?? q.question_year ?? q.year ?? paper?.year ?? null,
      question_year: q.question_year ?? null,
      survey_year: q.survey_year ?? null,
      paper_year: q.paper_year ?? paper?.year ?? null,
      display_year: q.display_year ?? null,
      category: q.category ?? null,
      topics: q.topics ?? null,
      paper_id: q.paper_id ?? paper?.id ?? null,
      document_id: paper?.document_id ?? null,
      paper_title: q.paper_title ?? paper?.title ?? null,
      paper_authors: paper?.authors ?? null,
      source_title: q.source_title ?? paper?.source_title ?? null,
      source_organization: paper?.source_organization ?? null,
      paper_doi: q.paper_doi ?? paper?.doi ?? null,
      paper_link: q.paper_link ?? paper?.link ?? null,
    };
  });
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

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function CitationCodebookStudio() {
  const headingId = useId();
  const formatTabPrefix = useId();
  const searchInputId = useId();
  const importTextareaId = useId();
  const fileInputId = useId();
  const codebookTitleId = useId();

  const [sourceMode, setSourceMode] = useState<DataSourceMode>("sample");
  const [liveStatus, setLiveStatus] = useState<
    "idle" | "loading" | "connected" | "fallback"
  >("idle");
  const [liveStatusNote, setLiveStatusNote] = useState<string>("");
  const [liveQuery, setLiveQuery] = useState<string>("");

  const [questions, setQuestions] = useState<CodebookQuestionInput[]>(
    CURATED_SAMPLE_QUESTIONS
  );
  const [standalonePapers, setStandalonePapers] = useState<PaperCitationInput[]>(
    []
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(CURATED_SAMPLE_QUESTIONS.map((q) => q.id))
  );
  const [filterText, setFilterText] = useState<string>("");

  // Import panel state
  const [importText, setImportText] = useState<string>("");
  const [importFilename, setImportFilename] = useState<string>("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  // Output format & customization state
  const [activeFormat, setActiveFormat] = useState<ExportFormatTab>("bibtex");
  const [includeAttribution, setIncludeAttribution] = useState<boolean>(true);
  const [sortEntries, setSortEntries] = useState<boolean>(false);
  const [includeSummaryTable, setIncludeSummaryTable] = useState<boolean>(true);
  const [includeItemBlocks, setIncludeItemBlocks] = useState<boolean>(true);
  const [codebookTitle, setCodebookTitle] = useState<string>(
    "AI SHARE Survey Question Codebook"
  );

  // Copy/Download feedback (announced via aria-live="polite")
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [copiedFormat, setCopiedFormat] = useState<ExportFormatTab | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formatTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const loadLivePortalData = useCallback(async (query?: string) => {
    setLiveStatus("loading");
    setLiveStatusNote("Connecting to AI SHARE portal API…");
    try {
      const [qRes, pRes] = await Promise.all([
        fetchQuestions(
          { q: query?.trim() || undefined, page: 1, page_size: 25 },
          { timeoutMs: 6_000 }
        ),
        fetchPapers(
          { q: query?.trim() || undefined, page: 1, page_size: 25 },
          { timeoutMs: 6_000 }
        ),
      ]);

      const merged = mergeLiveQuestionsWithPapers(
        qRes.questions ?? [],
        pRes.papers ?? []
      );
      if (merged.length > 0) {
        setQuestions(merged);
        setStandalonePapers([]);
        setSelectedIds(new Set(merged.map((q) => q.id)));
        setSourceMode("live");
        setLiveStatus("connected");
        setLiveStatusNote(
          `Loaded ${merged.length} live question${merged.length === 1 ? "" : "s"} from the AI SHARE API.`
        );
        setLiveAnnouncement(
          `Loaded ${merged.length} live questions from the AI SHARE portal.`
        );
      } else if ((pRes.papers ?? []).length > 0) {
        setQuestions([]);
        setStandalonePapers(pRes.papers);
        setSelectedIds(new Set());
        setSourceMode("live");
        setLiveStatus("connected");
        setLiveStatusNote(
          `Loaded ${pRes.papers.length} live study records from the AI SHARE API.`
        );
      } else {
        setLiveStatus("fallback");
        setSourceMode("sample");
        setQuestions(CURATED_SAMPLE_QUESTIONS);
        setStandalonePapers([]);
        setSelectedIds(new Set(CURATED_SAMPLE_QUESTIONS.map((q) => q.id)));
        setLiveStatusNote(
          query?.trim()
            ? `No live records matched "${query.trim()}". Showing curated offline sample records instead.`
            : "Live API returned no records. Showing curated offline sample records."
        );
      }
    } catch {
      setLiveStatus("fallback");
      setSourceMode("sample");
      setQuestions(CURATED_SAMPLE_QUESTIONS);
      setStandalonePapers([]);
      setSelectedIds(new Set(CURATED_SAMPLE_QUESTIONS.map((q) => q.id)));
      setLiveStatusNote(
        "Live backend API is currently offline or warming up. Using curated offline AI SHARE schema samples — or import a downloaded CSV/JSON export below."
      );
    }
  }, []);

  // Attempt live portal connection on mount; cleanly falls back to labeled sample mode
  useEffect(() => {
    void loadLivePortalData();
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [loadLivePortalData]);

  const handleSwitchMode = (mode: DataSourceMode) => {
    setImportError(null);
    if (mode === "sample") {
      setSourceMode("sample");
      setQuestions(CURATED_SAMPLE_QUESTIONS);
      setStandalonePapers([]);
      setSelectedIds(new Set(CURATED_SAMPLE_QUESTIONS.map((q) => q.id)));
      setFilterText("");
      setLiveAnnouncement(
        `Switched to offline sample preview with ${CURATED_SAMPLE_QUESTIONS.length} curated AI SHARE records.`
      );
    } else if (mode === "live") {
      setSourceMode("live");
      void loadLivePortalData(liveQuery);
    } else {
      setSourceMode("import");
      setLiveAnnouncement(
        "Switched to JSON/CSV import mode. Upload or paste an AI SHARE export file."
      );
    }
  };

  const applyParsedExport = useCallback(
    (rawText: string, filename?: string) => {
      setImportError(null);
      setImportWarnings([]);
      try {
        const result = parseAiShareExport(rawText, filename);
        setImportWarnings(result.warnings);
        if (result.questions.length === 0 && result.papers.length === 0) {
          setImportError(
            "No AI SHARE question or paper records were detected. Check that your JSON or CSV export contains question_text, paper_title, or title fields."
          );
          return;
        }
        setQuestions(result.questions);
        setStandalonePapers(result.papers);
        setSelectedIds(new Set(result.questions.map((q) => q.id)));
        setFilterText("");
        const summary =
          result.questions.length > 0
            ? `Imported ${result.questions.length} question${result.questions.length === 1 ? "" : "s"} from ${result.format.toUpperCase()}${filename ? ` (${filename})` : ""}.`
            : `Imported ${result.papers.length} study record${result.papers.length === 1 ? "" : "s"} from ${result.format.toUpperCase()}.`;
        setLiveAnnouncement(summary);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : "Could not parse the provided export."
        );
      }
    },
    []
  );

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setImportText(content);
      applyParsedExport(content, file.name);
    };
    reader.onerror = () => {
      setImportError("Could not read the selected file in your browser.");
    };
    reader.readAsText(file);
  };

  const handleLoadSampleCsv = () => {
    setImportFilename("ai-share-sample-questions.csv");
    setImportText(SAMPLE_CSV_SNIPPET);
    applyParsedExport(SAMPLE_CSV_SNIPPET, "ai-share-sample-questions.csv");
  };

  const visibleQuestions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter((item) => {
      const haystack = [
        item.id,
        item.question_id,
        item.survey_code,
        item.question_text,
        item.question_text_snippet,
        item.paper_title,
        item.paper_authors,
        item.country,
        item.category,
        ...(item.topics ?? []),
        ...(Array.isArray(item.technology)
          ? item.technology
          : item.technology
            ? [item.technology]
            : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [questions, filterText]);

  const selectedQuestions = useMemo(
    () => questions.filter((q) => selectedIds.has(q.id)),
    [questions, selectedIds]
  );

  const extracted = useMemo(
    () => extractUniquePapersFromQuestions(selectedQuestions),
    [selectedQuestions]
  );

  const activePapers: PaperCitationInput[] = useMemo(() => {
    if (extracted.papers.length > 0) return extracted.papers;
    return standalonePapers;
  }, [extracted.papers, standalonePapers]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const sourceLabel = useMemo(() => {
    if (sourceMode === "live" && liveStatus === "connected") {
      return "Live AI SHARE Portal API";
    }
    if (sourceMode === "import") {
      return importFilename
        ? `Imported AI SHARE Export (${importFilename})`
        : "Imported AI SHARE JSON/CSV Export";
    }
    return "Offline Sample Preview (Curated AI SHARE Schema Records)";
  }, [sourceMode, liveStatus, importFilename]);

  const generatedOutput = useMemo(() => {
    if (activeFormat === "bibtex") {
      if (activePapers.length === 0) {
        return "% Select at least one survey question or import study records to generate BibTeX citations.\n";
      }
      return formatBibTeXBibliography(activePapers, {
        includeAttribution,
        sortEntries,
        exportDate: todayIso,
      });
    }
    if (activeFormat === "ris") {
      if (activePapers.length === 0) {
        return "TY  - GEN\nTI  - Select at least one survey question or import study records to generate RIS citations\nER  - \n";
      }
      return formatRISBibliography(activePapers, {
        includeAttribution,
        sortEntries,
        exportDate: todayIso,
      });
    }
    if (activeFormat === "apa") {
      if (activePapers.length === 0) {
        return "Select at least one survey question or import study records to generate APA 7th references.\n";
      }
      return formatAPABibliography(activePapers, {
        includeAttribution,
        sortEntries,
        exportDate: todayIso,
      });
    }
    return generateMarkdownCodebook(selectedQuestions, {
      title: codebookTitle,
      sourceLabel,
      generatedAt: todayIso,
      citationKeysByQuestionId: extracted.citationKeysByQuestionId,
      includeSummaryTable,
      includeItemBlocks,
      includeAttributionFooter: includeAttribution,
    }).markdown;
  }, [
    activeFormat,
    activePapers,
    selectedQuestions,
    includeAttribution,
    sortEntries,
    todayIso,
    codebookTitle,
    sourceLabel,
    extracted.citationKeysByQuestionId,
    includeSummaryTable,
    includeItemBlocks,
  ]);

  const activeFormatMeta =
    FORMAT_TABS.find((t) => t.id === activeFormat) ?? FORMAT_TABS[0];

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(generatedOutput);
      } else {
        const helper = document.createElement("textarea");
        helper.value = generatedOutput;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.left = "-9999px";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopiedFormat(activeFormat);
      setLiveAnnouncement(
        `Copied ${activeFormatMeta.label} (${
          activeFormat === "codebook"
            ? `${selectedQuestions.length} questions`
            : `${activePapers.length} studies`
        }) to clipboard.`
      );
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedFormat(null), 3000);
    } catch {
      setLiveAnnouncement(
        "Clipboard access was blocked by the browser. Select the preview text manually or use Download."
      );
    }
  };

  const handleDownload = () => {
    const blob = new Blob([generatedOutput], {
      type: activeFormatMeta.mimeType,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = activeFormatMeta.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setLiveAnnouncement(`Downloaded ${activeFormatMeta.filename}.`);
  };

  const handleToggleQuestion = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const q of visibleQuestions) next.add(q.id);
      return next;
    });
  };

  const handleClearVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const q of visibleQuestions) next.delete(q.id);
      return next;
    });
  };

  const handleFormatTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % FORMAT_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + FORMAT_TABS.length) % FORMAT_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = FORMAT_TABS.length - 1;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      const target = FORMAT_TABS[nextIndex];
      setActiveFormat(target.id);
      formatTabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-6"
    >
      {/* Polite screen-reader announcement region for copy/download/import */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      {/* Studio Header */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={headingId}
                className="text-xl font-bold text-[#1f2937] sm:text-2xl"
              >
                Citation &amp; Survey Codebook Studio
              </h2>
              {sourceMode === "sample" ? (
                <span className="inline-flex items-center rounded-full border border-[#fcd34d] bg-[#fffbeb] px-2.5 py-0.5 text-xs font-semibold text-[#92400e]">
                  Offline Sample Mode
                </span>
              ) : sourceMode === "live" && liveStatus === "connected" ? (
                <span className="inline-flex items-center rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2.5 py-0.5 text-xs font-semibold text-[#065f46]">
                  Live Portal Data
                </span>
              ) : sourceMode === "import" ? (
                <span className="inline-flex items-center rounded-full border border-[#c7d2fe] bg-[#eef2ff] px-2.5 py-0.5 text-xs font-semibold text-[#3730a3]">
                  Imported Export Mode
                </span>
              ) : null}
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#4b5563]">
              Generate BibTeX, RIS, APA 7th references, and publication-ready
              Markdown Survey Codebooks directly in your browser. Use live
              portal records, test with curated AI SHARE schema samples, or drop
              in any <code className="rounded bg-[#f3f4f6] px-1 py-0.5 font-mono text-xs text-[#1f2937]">.json</code>{" "}
              or <code className="rounded bg-[#f3f4f6] px-1 py-0.5 font-mono text-xs text-[#1f2937]">.csv</code>{" "}
              export downloaded from the{" "}
              <Link
                href="/database"
                className="font-medium text-[#4338ca] underline decoration-[#4338ca]/40 underline-offset-2 hover:text-[#3730a3]"
              >
                Database Explorer
              </Link>
              .
            </p>
          </div>

          {/* Data source switcher */}
          <div
            role="group"
            aria-label="Choose record source"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              onClick={() => handleSwitchMode("live")}
              aria-pressed={sourceMode === "live"}
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm ${
                sourceMode === "live"
                  ? "bg-[#4f46e5] text-white shadow-sm"
                  : "border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f9fafb]"
              }`}
            >
              Live Portal API
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("import")}
              aria-pressed={sourceMode === "import"}
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm ${
                sourceMode === "import"
                  ? "bg-[#4f46e5] text-white shadow-sm"
                  : "border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f9fafb]"
              }`}
            >
              Import JSON / CSV
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("sample")}
              aria-pressed={sourceMode === "sample"}
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm ${
                sourceMode === "sample"
                  ? "bg-[#4f46e5] text-white shadow-sm"
                  : "border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f9fafb]"
              }`}
            >
              Offline Samples
            </button>
          </div>
        </div>

        {/* Status banner when falling back or loading live API */}
        {liveStatusNote && sourceMode !== "import" ? (
          <div
            className={`mt-4 flex flex-col gap-2 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm ${
              liveStatus === "connected"
                ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]"
                : liveStatus === "loading"
                  ? "border-[#c7d2fe] bg-[#eef2ff] text-[#3730a3]"
                  : "border-[#fcd34d] bg-[#fffbeb] text-[#92400e]"
            }`}
          >
            <span>{liveStatusNote}</span>
            {liveStatus === "fallback" ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchMode("import")}
                  className="rounded-lg border border-[#b45309]/40 bg-white px-3 py-1 text-xs font-semibold text-[#92400e] hover:bg-[#fef3c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                >
                  Import CSV / JSON Export
                </button>
                <button
                  type="button"
                  onClick={() => void loadLivePortalData(liveQuery)}
                  className="rounded-lg border border-[#b45309]/40 bg-white px-3 py-1 text-xs font-semibold text-[#92400e] hover:bg-[#fef3c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                >
                  Retry Live API
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Live API quick query bar */}
        {sourceMode === "live" ? (
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              void loadLivePortalData(liveQuery);
            }}
          >
            <label htmlFor="live-api-query" className="sr-only">
              Search live AI SHARE API records
            </label>
            <input
              id="live-api-query"
              type="search"
              value={liveQuery}
              onChange={(e) => setLiveQuery(e.target.value)}
              placeholder="Search live AI SHARE records (e.g., autonomous vehicles, privacy, ChatGPT)…"
              className="min-w-0 flex-1 rounded-xl border border-[#d1d5db] bg-[#f9fafb] px-3.5 py-2 text-sm text-[#1f2937] placeholder-[#6b7280] focus:border-[#4f46e5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30"
            />
            <button
              type="submit"
              disabled={liveStatus === "loading"}
              className="rounded-xl bg-[#4f46e5] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
            >
              {liveStatus === "loading" ? "Loading…" : "Fetch Live Records"}
            </button>
          </form>
        ) : null}

        {/* Import JSON / CSV Panel */}
        {sourceMode === "import" ? (
          <div className="mt-5 space-y-4 rounded-xl border border-[#c7d2fe] bg-[#f5f7ff] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#1f2937]">
                  Upload or Paste an AI SHARE Export (.json or .csv)
                </h3>
                <p className="mt-0.5 text-xs text-[#4b5563]">
                  Runs 100% locally in your browser. Accepts{" "}
                  <code className="font-mono">/api/export/questions.json</code>,{" "}
                  <code className="font-mono">/api/export/questions.csv</code>,
                  or custom survey CSV/JSON files. Internal coder columns are
                  automatically stripped.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor={fileInputId}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#4f46e5] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] focus-within:ring-2 focus-within:ring-[#4f46e5] focus-within:ring-offset-2"
                >
                  <UploadIcon className="h-4 w-4" />
                  Choose File
                  <input
                    id={fileInputId}
                    type="file"
                    accept=".json,.csv,application/json,text/csv"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleLoadSampleCsv}
                  className="rounded-lg border border-[#c7d2fe] bg-white px-3.5 py-2 text-xs font-semibold text-[#3730a3] transition-colors hover:bg-[#eef2ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                >
                  Load Sample CSV
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor={importTextareaId}
                className="block text-xs font-medium text-[#374151]"
              >
                Or paste JSON / CSV export content directly:
              </label>
              <textarea
                id={importTextareaId}
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'{"questions": [{"id": "rec...", "question_text": "...", "paper_title": "...", "year": 2024}]}  or  id,question_text,country,year,paper_title,...'}
                className="mt-1.5 w-full rounded-xl border border-[#d1d5db] bg-white p-3 font-mono text-xs text-[#1f2937] placeholder-[#6b7280] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#4b5563]">
                  {importFilename
                    ? `Active file: ${importFilename}`
                    : "Supports quoted commas, multi-line question wording, and UTF-8 diacritics."}
                </span>
                <button
                  type="button"
                  onClick={() => applyParsedExport(importText, importFilename)}
                  className="rounded-lg bg-[#4f46e5] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
                >
                  Parse &amp; Build Citations
                </button>
              </div>
            </div>

            {importError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs font-medium text-[#991b1b]"
              >
                {importError}
              </div>
            ) : null}

            {importWarnings.length > 0 ? (
              <ul className="list-disc space-y-1 rounded-lg border border-[#fcd34d] bg-[#fffbeb] py-2 pl-7 pr-3 text-xs text-[#92400e]">
                {importWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Main Split Workspace: Record Selector + Live Export Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Record Selection */}
        <div className="min-w-0 rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-sm sm:p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#1f2937]">
                Included Records
              </h3>
              <p className="text-xs text-[#4b5563]">
                {selectedQuestions.length} of {questions.length} question
                {questions.length === 1 ? "" : "s"} · {activePapers.length}{" "}
                unique stud{activePapers.length === 1 ? "y" : "ies"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="rounded-lg border border-[#d1d5db] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#f9fafb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={handleClearVisible}
                className="rounded-lg border border-[#d1d5db] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#f9fafb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="mt-3">
            <label htmlFor={searchInputId} className="sr-only">
              Filter loaded questions
            </label>
            <input
              id={searchInputId}
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter by keyword, country, topic, or study…"
              className="w-full rounded-xl border border-[#d1d5db] bg-[#f9fafb] px-3 py-2 text-sm text-[#1f2937] placeholder-[#6b7280] focus:border-[#4f46e5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30"
            />
          </div>

          {visibleQuestions.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#d1d5db] bg-[#f9fafb] p-5 text-center text-xs text-[#4b5563]">
              {standalonePapers.length > 0
                ? `${standalonePapers.length} standalone study record${standalonePapers.length === 1 ? "" : "s"} loaded for BibTeX / RIS / APA export.`
                : "No loaded questions match your current filter."}
            </div>
          ) : (
            <ul
              aria-label="Survey questions available for citation and codebook export"
              className="mt-4 max-h-[460px] space-y-2.5 overflow-y-auto pr-1"
            >
              {visibleQuestions.map((item) => {
                const checked = selectedIds.has(item.id);
                const citeKey = extracted.citationKeysByQuestionId[item.id];
                const checkboxId = `q-select-${item.id}`;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      checked
                        ? "border-[#c7d2fe] bg-[#f5f7ff]"
                        : "border-[#e5e7eb] bg-white hover:bg-[#f9fafb]"
                    }`}
                  >
                    <label
                      htmlFor={checkboxId}
                      className="flex cursor-pointer items-start gap-3"
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleQuestion(item.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#9ca3af] text-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug text-[#1f2937]">
                          {item.question_text ??
                            item.question_text_snippet ??
                            "Untitled survey question"}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[#4b5563]">
                          {item.country ? (
                            <span className="rounded bg-white px-1.5 py-0.5 font-medium text-[#374151] ring-1 ring-[#e5e7eb]">
                              {item.country}
                            </span>
                          ) : null}
                          {item.year ? (
                            <span className="rounded bg-white px-1.5 py-0.5 font-medium text-[#374151] ring-1 ring-[#e5e7eb]">
                              {item.year}
                            </span>
                          ) : null}
                          {citeKey ? (
                            <span className="rounded bg-[#e9e8fd] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#3730a3]">
                              @{citeKey}
                            </span>
                          ) : null}
                        </span>
                        {item.paper_title ? (
                          <span className="mt-1 block truncate text-xs text-[#4b5563]">
                            {item.paper_title}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right column: Export Format Tabs, Options & Preview */}
        <div className="min-w-0 rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
          {/* Format Tablist */}
          <div className="flex flex-col gap-3 border-b border-[#e5e7eb] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Citation and codebook export formats"
              className="flex flex-wrap gap-1.5"
            >
              {FORMAT_TABS.map((fmt, index) => {
                const isSelected = activeFormat === fmt.id;
                const tabId = `${formatTabPrefix}-tab-${fmt.id}`;
                const panelId = `${formatTabPrefix}-panel-${fmt.id}`;
                return (
                  <button
                    key={fmt.id}
                    ref={(el) => {
                      formatTabRefs.current[index] = el;
                    }}
                    id={tabId}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={panelId}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveFormat(fmt.id)}
                    onKeyDown={(e) => handleFormatTabKeyDown(e, index)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm ${
                      isSelected
                        ? "bg-[#4f46e5] text-white shadow-sm"
                        : "bg-[#f3f4f6] text-[#374151] hover:bg-[#e5e7eb]"
                    }`}
                  >
                    <span className="sm:hidden">{fmt.shortLabel}</span>
                    <span className="hidden sm:inline">{fmt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Copy & Download Actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2937] shadow-sm transition-colors hover:bg-[#f9fafb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm"
              >
                {copiedFormat === activeFormat ? (
                  <>
                    <CheckIcon className="h-4 w-4 text-[#059669]" />
                    Copied
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-4 w-4 text-[#4338ca]" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#4f46e5] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 sm:text-sm"
              >
                <DownloadIcon className="h-4 w-4" />
                Download {activeFormatMeta.extension}
              </button>
            </div>
          </div>

          {/* Active Format Panel */}
          <div
            id={`${formatTabPrefix}-panel-${activeFormat}`}
            role="tabpanel"
            aria-labelledby={`${formatTabPrefix}-tab-${activeFormat}`}
            className="mt-4 space-y-4"
          >
            <p className="text-xs leading-relaxed text-[#4b5563] sm:text-sm">
              {activeFormatMeta.description}
            </p>

            {/* Format-specific options */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#e5e7eb] bg-[#f9fafb] px-3.5 py-2.5 text-xs text-[#374151]">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeAttribution}
                  onChange={(e) => setIncludeAttribution(e.target.checked)}
                  className="h-4 w-4 rounded border-[#9ca3af] text-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]"
                />
                <span>Include AI SHARE attribution &amp; data-rights notice</span>
              </label>

              {activeFormat !== "codebook" ? (
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sortEntries}
                    onChange={(e) => setSortEntries(e.target.checked)}
                    className="h-4 w-4 rounded border-[#9ca3af] text-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]"
                  />
                  <span>Sort alphabetically</span>
                </label>
              ) : (
                <>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeSummaryTable}
                      onChange={(e) => setIncludeSummaryTable(e.target.checked)}
                      className="h-4 w-4 rounded border-[#9ca3af] text-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]"
                    />
                    <span>Data dictionary table</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeItemBlocks}
                      onChange={(e) => setIncludeItemBlocks(e.target.checked)}
                      className="h-4 w-4 rounded border-[#9ca3af] text-[#4f46e5] focus:ring-2 focus:ring-[#4f46e5]"
                    />
                    <span>Per-item appendix blocks</span>
                  </label>
                </>
              )}
            </div>

            {activeFormat === "codebook" ? (
              <div>
                <label
                  htmlFor={codebookTitleId}
                  className="block text-xs font-medium text-[#374151]"
                >
                  Codebook heading title
                </label>
                <input
                  id={codebookTitleId}
                  type="text"
                  value={codebookTitle}
                  onChange={(e) => setCodebookTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#1f2937] focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30"
                />
              </div>
            ) : null}

            {/* Output Preview */}
            <div className="overflow-hidden rounded-xl border border-[#d1d5db] bg-[#111827]">
              <div className="flex items-center justify-between border-b border-[#374151] px-3.5 py-2 text-xs text-[#e5e7eb]">
                <span className="font-mono">{activeFormatMeta.filename}</span>
                <span>
                  {activeFormat === "codebook"
                    ? `${selectedQuestions.length} item${selectedQuestions.length === 1 ? "" : "s"}`
                    : `${activePapers.length} reference${activePapers.length === 1 ? "" : "s"}`}
                </span>
              </div>
              <pre
                tabIndex={0}
                aria-label={`${activeFormatMeta.label} export preview`}
                className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-relaxed text-[#f9fafb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#818cf8]"
              >
                <code>{generatedOutput}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* License & Data Rights Callout (preserving README.md distinction) */}
      <aside
        aria-label="License and data rights notice"
        className="rounded-2xl border border-[#c7d2fe] bg-[#eef2ff] p-5"
      >
        <h3 className="text-sm font-semibold text-[#1f2937]">
          Attribution, License &amp; Data Rights
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[#374151] sm:text-sm">
          {AI_SHARE_PORTAL_ATTRIBUTION} {AI_SHARE_DATA_RIGHTS_NOTICE}
        </p>
      </aside>
    </section>
  );
}
