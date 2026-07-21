"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  fetchQuestion,
  type QuestionDetailBundle,
  type RelatedQuestion,
} from "@/lib/api";

const NOT_AVAILABLE = "Not available";

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-4 w-36 rounded bg-[#e5e7eb] dark:bg-[#334155]" />
      <div className="h-10 w-72 rounded-full bg-[#e5e7eb] dark:bg-[#334155]" />
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
        <div className="space-y-3">
          {[100, 90, 55].map((w, i) => (
            <div key={i} className="h-5 rounded bg-[#e5e7eb] dark:bg-[#334155]" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
            <div className="space-y-3">
              {[40, 70, 50, 65].map((w, j) => (
                <div key={j} className="h-3 rounded bg-[#e5e7eb] dark:bg-[#334155]" style={{ width: `${w}%` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Coerce list-or-string fields (e.g. Question Topic 2/3 lookups) to display strings. */
function asList(v: string[] | string | null | undefined): string[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter((x) => x && x.toLowerCase() !== "na");
  const s = String(v).trim();
  return s && s.toLowerCase() !== "na" ? [s] : [];
}

function display(v: unknown): string | null {
  if (v == null) return null;
  if (Array.isArray(v)) {
    const parts = v.map((x) => String(x).trim()).filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }
  const s = String(v).trim();
  return s || null;
}

function Field({ label, value, required }: { label: string; value: unknown; required?: boolean }) {
  const v = display(value);
  if (!v && !required) return null;
  return (
    <div>
      <dt className="text-sm text-[#6b7280] dark:text-[#94a3b8]">{label}</dt>
      <dd className={`mt-0.5 text-[15px] ${v ? "text-[#111827] dark:text-[#f1f5f9]" : "italic text-[#9ca3af] dark:text-[#64748b]"}`}>
        {v ?? NOT_AVAILABLE}
      </dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
      <h2 className="text-base font-semibold text-[#111827] dark:text-[#f8fafc]">{title}</h2>
      <dl className="mt-4 space-y-3">{children}</dl>
    </section>
  );
}

function buildExportPayload(bundle: QuestionDetailBundle) {
  const { question, survey, paper } = bundle;
  return {
    question: {
      id: question.id,
      question_text: question.question_text || question.question_text_snippet || null,
      topics: question.topics ?? null,
      technology: question.technology ?? null,
      construct: question.concept ?? null,
      response_type: question.response_type ?? null,
      response_scale: question.response_scale ?? null,
      response_choices: question.response_choices ?? null,
      dont_know_option: question.dont_know_option ?? null,
      country: question.country ?? null,
      sample_size: question.sample_size ?? null,
      year: question.display_year ?? question.year ?? null,
      question_year: question.question_year ?? null,
      survey_year: question.survey_year ?? null,
      paper_year: question.paper_year ?? null,
      survey_code: question.survey_code ?? null,
    },
    survey,
    paper,
  };
}

function downloadFile(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(bundle: QuestionDetailBundle): string {
  const p = buildExportPayload(bundle);
  const flat: Record<string, unknown> = {
    ...Object.fromEntries(Object.entries(p.question).map(([k, v]) => [`question_${k}`, v])),
    ...Object.fromEntries(Object.entries(p.survey ?? {}).map(([k, v]) => [`survey_${k}`, v])),
    ...Object.fromEntries(Object.entries(p.paper ?? {}).map(([k, v]) => [`paper_${k}`, v])),
  };
  const esc = (v: unknown) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  return `${Object.keys(flat).join(",")}\n${Object.values(flat).map(esc).join(",")}`;
}

const SAVED_KEY = "aishare_saved_questions";

export default function QuestionDetailPage({ params }: { params: { id: string } }) {
  const [bundle, setBundle] = useState<QuestionDetailBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"question" | "study">("question");
  const [saved, setSaved] = useState(false);
  const [shared, setShared] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchQuestion(params.id)
      .then((data) => {
        if (cancelled) return;
        if (process.env.NODE_ENV === "development") {
          console.info("[question-detail]", {
            lookup: params.id,
            question: data.question?.id,
            survey: data.survey?.id ?? null,
            paper: data.paper?.id ?? null,
            link_method: data.link_method,
            related: data.related_questions?.length ?? 0,
          });
        }
        setBundle(data);
      })
      .catch((e) => {
        if (cancelled) return;
        if (process.env.NODE_ENV === "development") {
          console.error("[question-detail] load failed", { lookup: params.id, error: e });
        }
        setError("Question not found or unavailable.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  useEffect(() => {
    try {
      const list: string[] = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      setSaved(list.includes(params.id));
    } catch {
      /* ignore */
    }
  }, [params.id]);

  useEffect(() => {
    if (!exportOpen) return;
    const onClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [exportOpen]);

  const question = bundle?.question ?? null;
  const survey = bundle?.survey ?? null;
  const paper = bundle?.paper ?? null;
  const related: RelatedQuestion[] = bundle?.related_questions ?? [];

  const tags = useMemo(() => {
    if (!question) return [];
    const tech = asList(question.technology);
    if (tech.length) return tech.slice(0, 4);
    return asList(question.themes).slice(0, 4);
  }, [question]);

  const contextItems = useMemo(() => {
    if (!question) return [];
    const items: { label: string; value: string }[] = [];
    const setting = display(question.setting_target);
    if (setting) items.push({ label: "Setting / Target / Entity", value: setting });
    const dontKnow = display(question.dont_know_option);
    if (dontKnow) items.push({ label: "\u201cDon\u2019t know\u201d handling", value: dontKnow });
    return items;
  }, [question]);

  const toggleSave = () => {
    try {
      const list: string[] = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      const next = saved ? list.filter((x) => x !== params.id) : [...list, params.id];
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      setSaved(!saved);
    } catch {
      /* ignore */
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const doExport = (kind: "json" | "csv") => {
    if (!bundle) return;
    const base = `aishare-question-${bundle.question.id}`;
    if (kind === "json") {
      downloadFile(`${base}.json`, "application/json", JSON.stringify(buildExportPayload(bundle), null, 2));
    } else {
      downloadFile(`${base}.csv`, "text/csv", toCsv(bundle));
    }
    setExportOpen(false);
  };

  const btn =
    "inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-4 py-1.5 text-sm font-medium text-[#374151] shadow-sm transition hover:bg-[#f9fafb] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#e2e8f0] dark:hover:bg-[#273449]";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/database" className="text-sm text-[#6b7280] hover:underline dark:text-[#94a3b8]">
          ← Back to Database
        </Link>
        {bundle && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleSave} className={btn} aria-pressed={saved}>
              {saved ? "Saved ✓" : "Save"}
            </button>
            <button type="button" onClick={share} className={btn}>
              {shared ? "Link copied!" : "Share"}
            </button>
            <div className="relative" ref={exportRef}>
              <button type="button" onClick={() => setExportOpen((o) => !o)} className={btn} aria-expanded={exportOpen}>
                Export
              </button>
              {exportOpen && (
                <div className="absolute right-0 z-10 mt-1 w-32 overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-lg dark:border-[#334155] dark:bg-[#1e293b]">
                  <button
                    type="button"
                    onClick={() => doExport("json")}
                    className="block w-full px-4 py-2 text-left text-sm text-[#374151] hover:bg-[#f3f4f6] dark:text-[#e2e8f0] dark:hover:bg-[#273449]"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => doExport("csv")}
                    className="block w-full px-4 py-2 text-left text-sm text-[#374151] hover:bg-[#f3f4f6] dark:text-[#e2e8f0] dark:hover:bg-[#273449]"
                  >
                    CSV
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <Skeleton />
      ) : error || !question ? (
        <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-[#b45309] dark:text-[#fbbf24]">{error ?? "Question not found."}</p>
          <Link href="/database" className="mt-3 inline-block text-sm text-[#5e5ce6] hover:underline dark:text-[#7c7af0]">
            Browse all questions
          </Link>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Question detail sections"
            className="inline-flex rounded-full bg-[#eef2ff] p-1 dark:bg-[#1e1b4b]"
          >
            {(
              [
                ["question", "Question Information"],
                ["study", "Study Details"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                  tab === key
                    ? "bg-white text-[#111827] shadow dark:bg-[#334155] dark:text-[#f8fafc]"
                    : "text-[#4b5563] hover:text-[#111827] dark:text-[#94a3b8] dark:hover:text-[#f1f5f9]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "question" && (
            <div className="space-y-5">
              <section className="rounded-2xl border border-[#e5e7eb] bg-[#f8faff] p-6 shadow-sm sm:p-8 dark:border-[#334155] dark:bg-[#1e293b]">
                {tags.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {tags.map((t, i) => (
                      <span
                        key={`${t}-${i}`}
                        className="rounded-full border border-[#c7d2fe] bg-white px-3 py-1 text-xs font-medium text-[#4f46e5] dark:border-[#4338ca] dark:bg-[#1e1b4b] dark:text-[#a5b4fc]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                <h1 className="text-2xl font-semibold leading-snug text-[#111827] sm:text-3xl dark:text-[#f8fafc]">
                  {question.question_text || question.question_text_snippet || NOT_AVAILABLE}
                </h1>
                <p className="mt-4 text-sm text-[#6b7280] dark:text-[#94a3b8]">
                  Source:{" "}
                  {paper?.title || question.paper_title || question.source_title ? (
                    <>
                      {paper ? (
                        <Link href={`/papers/${encodeURIComponent(paper.id)}`} className="text-[#5e5ce6] hover:underline dark:text-[#7c7af0]">
                          {paper.title || question.paper_title || question.source_title}
                        </Link>
                      ) : (
                        question.paper_title || question.source_title
                      )}
                      {display(question.display_year ?? question.year) ? ` (${display(question.display_year ?? question.year)})` : ""}
                    </>
                  ) : (
                    <span className="italic">Source unavailable</span>
                  )}
                  {!display(question.display_year ?? question.year) && (
                    <span className="italic"> — Year unavailable</span>
                  )}
                </p>
              </section>

              <div className="grid gap-5 md:grid-cols-2">
                <Card title="Question Context">
                  <Field label="Topic" value={asList(question.themes).join(", ") || question.category} required />
                  <Field label="Technology" value={asList(question.technology).join(", ")} />
                  <Field label="Concept" value={question.concept} required />
                </Card>
                <Card title="Target Population">
                  <Field label="Participants" value={survey?.respondent_group} required />
                  <Field
                    label="Sample Size"
                    value={
                      display(question.sample_size ?? survey?.sample_size)
                        ? `${Number(question.sample_size ?? survey?.sample_size).toLocaleString()} respondents`
                        : null
                    }
                    required
                  />
                  <Field label="Geography" value={question.country ?? survey?.country} required />
                </Card>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <Card title="Response Format & Scale">
                  <Field label="Response Type" value={question.response_type} required />
                  <Field label="Response Scale" value={question.response_scale} required />
                  <Field label="Responses Elicited" value={question.response_choices} />
                </Card>
                {contextItems.length > 0 && (
                  <Card title="Context">
                    {contextItems.map((it) => (
                      <Field key={it.label} label={it.label} value={it.value} />
                    ))}
                  </Card>
                )}
              </div>

              <section className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
                <h2 className="text-lg font-semibold text-[#111827] dark:text-[#f8fafc]">Related Index Questions</h2>
                <p className="mt-1 text-sm text-[#6b7280] dark:text-[#94a3b8]">
                  Questions from the same survey or study measuring a related concept
                </p>
                {related.length === 0 ? (
                  <p className="mt-4 text-sm italic text-[#9ca3af] dark:text-[#64748b]">
                    No related index questions are available.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {related.map((r) => (
                      <li key={r.id}>
                        <Link
                          href={`/questions/${encodeURIComponent(r.id)}`}
                          className="flex items-center justify-between gap-4 rounded-xl border border-[#e5e7eb] bg-[#f8faff] px-4 py-3 transition hover:border-[#c7d2fe] hover:bg-[#eef2ff] dark:border-[#334155] dark:bg-[#0f172a] dark:hover:bg-[#1e1b4b]"
                        >
                          <span className="text-sm font-medium text-[#111827] dark:text-[#f1f5f9]">
                            {r.question_text_snippet || "View question"}
                          </span>
                          {display(r.year) && (
                            <span className="shrink-0 text-xs text-[#6b7280] dark:text-[#94a3b8]">{display(r.year)}</span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {tab === "study" && (
            <div className="grid gap-5 md:grid-cols-2">
              <Card title="Study / Paper">
                <Field label="Document ID" value={paper?.document_id} required />
                <Field label="Title" value={paper?.title} required />
                <Field label="Authors" value={paper?.authors} required />
                <Field label="Publication Year" value={paper?.year} required />
                <Field label="Outlet / Journal" value={paper?.source_title} required />
                <Field label="Journal Discipline" value={paper?.journal_discipline} />
                <Field label="Publication Type" value={paper?.paper_type} />
                {paper?.link && (
                  <div>
                    <dt className="text-sm text-[#6b7280] dark:text-[#94a3b8]">DOI / Link</dt>
                    <dd className="mt-0.5 break-all text-[15px]">
                      <a href={paper.link} target="_blank" rel="noopener noreferrer" className="text-[#5e5ce6] hover:underline dark:text-[#7c7af0]">
                        {paper.link}
                      </a>
                    </dd>
                  </div>
                )}
                {paper?.raw_data_link && paper.raw_data_link.startsWith("http") && (
                  <div>
                    <dt className="text-sm text-[#6b7280] dark:text-[#94a3b8]">Raw Data</dt>
                    <dd className="mt-0.5 break-all text-[15px]">
                      <a
                        href={paper.raw_data_link.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#5e5ce6] hover:underline dark:text-[#7c7af0]"
                      >
                        {paper.raw_data_link.trim()}
                      </a>
                    </dd>
                  </div>
                )}
                {paper && (
                  <div className="pt-1">
                    <Link href={`/papers/${encodeURIComponent(paper.id)}`} className="text-sm font-medium text-[#5e5ce6] hover:underline dark:text-[#7c7af0]">
                      View full paper details →
                    </Link>
                  </div>
                )}
                {!paper && (
                  <p className="text-sm italic text-[#9ca3af] dark:text-[#64748b]">
                    No linked study record is available for this question.
                  </p>
                )}
              </Card>
              <Card title="Survey Details">
                <Field label="Survey ID" value={survey?.survey_code ?? question.survey_code} required />
                <Field label="Fieldwork Year" value={survey?.fieldwork_year ?? question.survey_year} required />
                <Field label="Fieldwork Dates" value={survey?.fieldwork_date} />
                <Field label="Country" value={survey?.country ?? question.country} required />
                <Field
                  label="Sample Size"
                  value={display(survey?.sample_size) ? Number(survey?.sample_size).toLocaleString() : null}
                  required
                />
                <Field label="Mode of Interview" value={survey?.mode_of_interview} />
                <Field label="Sampling / Methodology" value={survey?.sampling} />
                <Field label="Research Type" value={survey?.research_type} />
                <Field label="Respondent Group" value={survey?.respondent_group} />
                {!survey && (
                  <p className="text-sm italic text-[#9ca3af] dark:text-[#64748b]">
                    No linked survey record is available for this question.
                  </p>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
