/**
 * API client for AI SHARE backend.
 * Browser: calls same-origin /api/* (Next proxy adds portal token from cookie when gated).
 * Server: calls BACKEND_URL or localhost:8000 and adds X-Portal-Token when PORTAL_PASSWORD is set.
 */

const API_BASE =
  typeof window === "undefined"
    ? (process.env.BACKEND_URL || "http://localhost:8000")
    : "";

/** Default HTTP timeout for portal API calls (browser + server fetch). */
export const DEFAULT_FETCH_TIMEOUT_MS = 20_000;

export const API_TIMEOUT_MESSAGE =
  "This is taking a little longer than expected.";

export const API_WARMING_MESSAGE = "Loading the AI SHARE research database…";

export const API_TEMPORARY_FAILURE_MESSAGE =
  "We’re temporarily unable to load questions.";

export function isApiTimeoutError(e: unknown): boolean {
  return e instanceof Error && e.message === API_TIMEOUT_MESSAGE;
}

/** Generic copy for network/server failures (never technical details). */
export const API_ERROR_MESSAGE = "Something went wrong. Please try again.";

export type CacheStatus = "cold" | "warming" | "ready" | "stale" | "unavailable";

export type ReadyResponse = {
  status: "ready" | "not_ready";
  cache_status: CacheStatus;
  has_data: boolean;
  counts?: { papers?: number; questions?: number; surveys?: number };
  last_successful_sync?: string | null;
  last_error?: string | null;
};

/** HTTP error with status + optional cache_status from warming responses. */
export class ApiHttpError extends Error {
  status: number;
  cacheStatus?: CacheStatus;
  body?: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
    this.body = body;
    if (body && typeof body === "object" && body !== null && "cache_status" in body) {
      this.cacheStatus = (body as { cache_status?: CacheStatus }).cache_status;
    }
  }
}

export function isWarmingError(e: unknown): boolean {
  if (!(e instanceof ApiHttpError)) return false;
  if (e.status === 202) return true;
  if (e.status === 503 && (e.cacheStatus === "warming" || e.cacheStatus === "cold")) {
    return true;
  }
  return false;
}

export function isRetryableApiError(e: unknown): boolean {
  if (e instanceof ApiHttpError) {
    if ([400, 401, 403, 404].includes(e.status)) return false;
    if ([429, 502, 503, 504, 202].includes(e.status)) return true;
    return e.status >= 500;
  }
  if (e instanceof DOMException && e.name === "AbortError") return false;
  if (isApiTimeoutError(e)) return true;
  // Network failures
  return e instanceof TypeError || e instanceof Error;
}
export type PaperSummary = {
  id: string;
  document_id?: string | null;
  title?: string | null;
  year?: number | null;
  doi?: string | null;
  link?: string | null;
  country?: string | null;
  source_organization?: string | null;
  source_title?: string | null;
  authors?: string | null;
};

export type PaperDetail = PaperSummary & {
  authors?: string | null;
  surveys: { id: string; country?: string; fieldwork_date?: string; sample_size?: number }[];
  questions: { id: string; question_text_snippet?: string; category?: string; topics?: string[] | null }[];
};

export type QuestionSummary = {
  id: string;
  question_text_snippet?: string | null;
  country?: string | null;
  year?: number | null; // back-compat alias of display_year
  question_year?: number | null;
  survey_year?: number | null;
  paper_year?: number | null;
  display_year?: number | null;
  category?: string | null;
  topics?: string[] | null;
  paper_id?: string | null;
  paper_title?: string | null;
  source_title?: string | null;
  paper_doi?: string | null;
  paper_link?: string | null;
};

/** Actual shape of GET /api/questions/{id} — matches backend/app/models/questions.py QuestionDetail. */
export type QuestionDetail = {
  id: string;
  question_text?: string | null;
  question_text_snippet?: string | null;
  response_scale?: string | null;
  category?: string | null;
  topics?: string[] | null;
  country?: string | null;
  year?: number | null;
  fieldwork_date?: string | null;
  sample_size?: number | null;
  paper_id?: string | null;
  paper_title?: string | null;
  paper_doi?: string | null;
  percentages?: Record<string, number> | null;
};

/** Public question fields from GET /api/questions/{id} (real Airtable data only). */
export type QuestionPublicDetail = {
  id: string;
  question_id?: string | number | null;
  question_text?: string | null;
  question_text_snippet?: string | null;
  topics?: string[] | null;
  category?: string | null;
  technology?: string[] | string | null;
  themes?: string[] | string | null;
  concept?: string | null;
  setting_target?: string | null;
  response_type?: string | null;
  response_scale?: string | null;
  response_choices?: string | number | null;
  dont_know_option?: string | null;
  composite_index?: number | string | null;
  country?: string | null;
  sample_size?: number | string | null;
  year?: number | string | null;
  question_year?: number | null;
  survey_year?: number | null;
  paper_year?: number | null;
  display_year?: number | null;
  survey_code?: string | null;
  paper_title?: string | null;
  source_title?: string | null;
  paper_doi?: string | null;
  paper_link?: string | null;
};

export type SurveyPublicDetail = {
  id: string;
  survey_code?: string | null;
  document_id?: string | null;
  country?: string | null;
  sample_size?: number | string | null;
  fieldwork_date?: string | null;
  fieldwork_year?: string | number | null;
  mode_of_interview?: string | null;
  sampling?: string | null;
  research_type?: string | null;
  respondent_group?: string | null;
};

export type PaperPublicDetail = {
  id: string;
  document_id?: string | null;
  title?: string | null;
  year?: number | string | null;
  authors?: string | null;
  source_title?: string | null;
  doi?: string | null;
  link?: string | null;
  raw_data_link?: string | null;
  paper_type?: string | null;
  journal_discipline?: string | null;
  keyword?: string | null;
};

export type RelatedQuestion = {
  id: string;
  question_text_snippet?: string | null;
  year?: number | string | null;
  concept?: string | null;
  response_type?: string | null;
};

export type QuestionDetailBundle = {
  question: QuestionPublicDetail;
  survey: SurveyPublicDetail | null;
  paper: PaperPublicDetail | null;
  related_questions: RelatedQuestion[];
  link_method: string;
};

export type PaperListResponse = {
  papers: PaperSummary[];
  total: number;
  page: number;
  page_size: number;
};

export type QuestionListResponse = {
  questions: QuestionSummary[];
  total: number;
  page: number;
  page_size: number;
};

export type Stats = {
  papers: number;
  questions: number;
  countries: number;
};

type QueryParams = Record<string, string | number | undefined>;

function buildUrl(path: string, params?: QueryParams): string {
  const qs = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
  }
  const query = qs.toString();
  const relativeUrl = query ? `${path}?${query}` : path;

  if (typeof window !== "undefined") {
    return relativeUrl;
  }

  // Use absolute URL only when API_BASE is a valid absolute URL.
  let absoluteBase: URL | null = null;
  try {
    absoluteBase = API_BASE ? new URL(API_BASE) : null;
  } catch {
    absoluteBase = null;
  }
  if (!absoluteBase) {
    return relativeUrl;
  }

  const url = new URL(path, absoluteBase);
  if (query) url.search = qs.toString();
  return url.toString();
}

function portalHeaders(): HeadersInit {
  const token =
    typeof window === "undefined" ? process.env.PORTAL_PASSWORD : undefined;
  if (token) return { "X-Portal-Token": token };
  return {};
}

type GetOptions = {
  /**
   * Abort after this many milliseconds. Defaults to `DEFAULT_FETCH_TIMEOUT_MS`.
   * Pass `0` to disable the timeout timer (parent `signal` still applies).
   */
  timeoutMs?: number;
  signal?: AbortSignal;
};

function linkParentAbortSignal(
  controller: AbortController,
  parent: AbortSignal | undefined
): () => void {
  if (!parent) return () => {};
  if (parent.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  parent.addEventListener("abort", onAbort);
  return () => parent.removeEventListener("abort", onAbort);
}

async function get<T>(
  path: string,
  params?: QueryParams,
  options?: GetOptions
): Promise<T> {
  const controller = new AbortController();
  const unlinkParent = linkParentAbortSignal(controller, options?.signal);
  let timedOut = false;
  const ms =
    options?.timeoutMs !== undefined
      ? options.timeoutMs
      : DEFAULT_FETCH_TIMEOUT_MS;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  if (ms > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
  }
  const url = buildUrl(path, params);
  try {
    if (process.env.NODE_ENV === "development") {
      console.info("[api] request", { url, timeoutMs: ms });
    }
    const res = await fetch(url, {
      headers: portalHeaders(),
      signal: controller.signal,
      // The backend already has its own cache (Airtable data, TTL'd + stale-
      // while-revalidate). Next.js's fetch Data Cache would double-cache on
      // top of that with no invalidation hook, silently serving stale paper/
      // question data across dev restarts and deploys. Always ask the
      // backend fresh — it's already fast from its own cache.
      cache: "no-store",
    });
    const text = await res.text();
    if (process.env.NODE_ENV === "development") {
      console.info("[api] response", {
        url,
        status: res.status,
        bodyPreview: text.slice(0, 300),
      });
    }
    if (!res.ok) {
      let body: unknown = undefined;
      try {
        body = text.trim() ? JSON.parse(text) : undefined;
      } catch {
        body = text.slice(0, 500);
      }
      if (process.env.NODE_ENV === "development") {
        console.error("[api] non-OK response", {
          url,
          status: res.status,
          body: text.slice(0, 1000),
        });
      }
      const msg =
        res.status === 503 || res.status === 202
          ? API_WARMING_MESSAGE
          : API_ERROR_MESSAGE;
      throw new ApiHttpError(res.status, msg, body);
    }
    if (!text.trim()) {
      return {} as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch (parseErr) {
      if (process.env.NODE_ENV === "development") {
        console.error("[api] malformed JSON", { url, parseErr, bodyPreview: text.slice(0, 300) });
      }
      throw new Error(API_ERROR_MESSAGE);
    }
  } catch (e: unknown) {
    if (e instanceof DOMException && e.name === "AbortError") {
      if (timedOut) throw new Error(API_TIMEOUT_MESSAGE);
      throw e;
    }
    if (process.env.NODE_ENV === "development") {
      console.error("[api] request failed", { url, error: e });
    }
    throw e;
  } finally {
    unlinkParent();
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function fetchPapers(
  params: {
    q?: string;
    country?: string;
    year_min?: number;
    year_max?: number;
    source?: string;
    page?: number;
    page_size?: number;
  },
  options?: GetOptions
): Promise<PaperListResponse> {
  return get<PaperListResponse>("/api/papers", params as QueryParams, options);
}

export async function fetchPaper(id: string): Promise<PaperDetail> {
  return get<PaperDetail>(`/api/papers/${id}`);
}

export async function fetchQuestions(
  params: {
    q?: string;
    country?: string;
    year_min?: number;
    year_max?: number;
    category?: string;
    source?: string;
    search?: string;
    response_scale?: string;
    limit?: number;
    page?: number;
    page_size?: number;
  },
  options?: GetOptions
): Promise<QuestionListResponse> {
  return get<QuestionListResponse>("/api/questions", params as QueryParams, options);
}

export async function fetchQuestion(id: string): Promise<QuestionDetail> {
  return get<QuestionDetail>(`/api/questions/${encodeURIComponent(id)}`);
}

/** Readiness probe via Next proxy → backend /api/ready (or /ready). */
export async function fetchReady(options?: GetOptions): Promise<ReadyResponse> {
  const controller = new AbortController();
  const unlinkParent = linkParentAbortSignal(controller, options?.signal);
  const ms = options?.timeoutMs !== undefined ? options.timeoutMs : 8_000;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  if (ms > 0) {
    timeoutId = setTimeout(() => controller.abort(), ms);
  }
  try {
    const res = await fetch(buildUrl("/api/ready"), {
      headers: portalHeaders(),
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await res.text();
    let body: ReadyResponse = {
      status: "not_ready",
      cache_status: "cold",
      has_data: false,
    };
    try {
      body = text.trim() ? (JSON.parse(text) as ReadyResponse) : body;
    } catch {
      /* keep defaults */
    }
    // 200 = ready/stale with data; 503 = still warming/unavailable — both return a body
    return {
      status: body.status || (res.ok ? "ready" : "not_ready"),
      cache_status: body.cache_status || (res.ok ? "ready" : "warming"),
      has_data: Boolean(body.has_data),
      counts: body.counts,
      last_successful_sync: body.last_successful_sync ?? null,
      last_error: body.last_error,
    };
  } finally {
    unlinkParent();
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export type SurveySummary = {
  id: string;
  country?: string | null;
  fieldwork_date?: string | null;
  sample_size?: number | null;
  paper_id?: string | null;
};

export async function fetchSurveys(): Promise<SurveySummary[]> {
  return get<SurveySummary[]>("/api/surveys");
}

/** PostgreSQL-backed Database page (after Airtable sync). */
export type DatabaseFilterOption = { id: number; name: string };

export type DatabaseMeta = {
  counts: {
    papers: number;
    surveys?: number;
    questions: number;
    sources: number;
    technologies: number;
    topics: number;
    geography: number;
    respondent_groups: number;
  };
  sources: DatabaseFilterOption[];
  technologies: DatabaseFilterOption[];
  topics: DatabaseFilterOption[];
  geography: DatabaseFilterOption[];
  respondent_groups: DatabaseFilterOption[];
};

export type DatabaseQuestionCard = {
  id: number;
  airtable_record_id: string;
  question_text: string | null;
  year: number | null;
  sample_size: number | null;
  raw_category: string | null;
  paper_airtable_id: string | null;
  paper_title: string | null;
  source_name: string | null;
  geography_name: string | null;
  respondent_group_name: string | null;
  technologies: string[];
  topics: string[];
};

export type DatabaseQuestionListResponse = {
  questions: DatabaseQuestionCard[];
  total: number;
  page: number;
  page_size: number;
};

export type DatabaseStudyCard = {
  id: number;
  airtable_record_id: string;
  title: string | null;
  year: number | null;
  source_name: string | null;
  geography_name: string | null;
  respondent_group_name: string | null;
  question_count: number;
};

export type DatabaseStudyListResponse = {
  studies: DatabaseStudyCard[];
  total: number;
  page: number;
  page_size: number;
};

export type DatabaseStatusResponse = { enabled: boolean };

export async function fetchDatabaseStatus(): Promise<DatabaseStatusResponse> {
  return get<DatabaseStatusResponse>("/api/database/status");
}

export async function fetchDatabaseMeta(): Promise<DatabaseMeta> {
  return get<DatabaseMeta>("/api/database/meta");
}

export async function fetchDatabaseQuestions(params: {
  q?: string;
  source_id?: number;
  technology_id?: number;
  topic_id?: number;
  geography_id?: number;
  respondent_group_id?: number;
  year_min?: number;
  year_max?: number;
  page?: number;
  page_size?: number;
}): Promise<DatabaseQuestionListResponse> {
  return get<DatabaseQuestionListResponse>(
    "/api/database/questions",
    params as QueryParams
  );
}

export async function fetchDatabaseStudies(params: {
  q?: string;
  source_id?: number;
  technology_id?: number;
  topic_id?: number;
  geography_id?: number;
  respondent_group_id?: number;
  year_min?: number;
  year_max?: number;
  page?: number;
  page_size?: number;
}): Promise<DatabaseStudyListResponse> {
  return get<DatabaseStudyListResponse>(
    "/api/database/studies",
    params as QueryParams
  );
}

function exportQuestionsUrl(ext: "csv" | "json", params: QueryParams): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const query = qs.toString();
  // Only ever rendered as a link href in the browser (DatabaseExplorer is a
  // Client Component) — always relative so SSR and hydration markup match;
  // branching on `typeof window` here caused a hydration mismatch warning
  // since Client Components are still rendered server-side on first paint.
  return `/api/export/questions.${ext}${query ? `?${query}` : ""}`;
}

/** Export URL for CSV download (same filters as questions list). Browser uses same-origin `/api/...`. */
export function exportQuestionsCsv(params: QueryParams): string {
  return exportQuestionsUrl("csv", params);
}

export function exportQuestionsJsonUrl(params: QueryParams): string {
  return exportQuestionsUrl("json", params);
}
