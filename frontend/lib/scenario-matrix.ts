/**
 * AI SHARE Scenario & Stakeholder Trade-Off Matrix Engine
 *
 * Pure TypeScript (zero DOM/Node dependencies). Grounded strictly in the
 * portal's verified AI SHARE metadata schema (`docs/schema.md`), five core
 * themes (`topicMapping.ts`), Airtable technology/response taxonomies, and
 * curated sample records (`CURATED_SAMPLE_QUESTIONS`).
 *
 * No fabricated empirical survey percentages or invented study outcomes.
 */

import type { CodebookQuestionInput } from "./codebook-markdown.ts";
import { CURATED_SAMPLE_QUESTIONS } from "./export-parser.ts";
import { questionHomeTopics, type HomeTopic } from "./topicMapping.ts";

export type ScenarioProvenance =
  | "curated-sample"
  | "schema-case"
  | "imported-export";

export interface ScenarioCase {
  id: string;
  code: string;
  title: string;
  domain: string;
  technology: string[];
  themes: HomeTopic[];
  respondentGroup: string;
  affectedStakeholders: string[];
  governanceDimensions: string[];
  riskFactors: string[];
  surveyConstruct: string;
  responseType: string;
  responseScale: string;
  dontKnowOption: string;
  country: string | null;
  year: number | null;
  sampleSize: number | null;
  questionText: string;
  deliberationPrompts: string[];
  provenance: ScenarioProvenance;
  sourceQuestion: CodebookQuestionInput;
}

export interface ScenarioMatrixFilters {
  query?: string;
  theme?: HomeTopic | "All";
  domain?: string;
  construct?: string;
}

export interface MatrixComparisonSummary {
  caseCount: number;
  domains: string[];
  allThemes: HomeTopic[];
  sharedThemes: HomeTopic[];
  distinctThemes: HomeTopic[];
  constructs: string[];
  responseTypes: string[];
  sharedStakeholders: string[];
  uniqueStakeholders: string[];
  governanceDimensions: string[];
}

export const MATRIX_MIN_SELECTION = 2;
export const MATRIX_MAX_SELECTION = 6;

export const ALL_CORE_THEMES: HomeTopic[] = [
  "Ethics",
  "Privacy",
  "Bias",
  "Governance",
  "Safety",
];

function uniquePreservingOrder(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Eight curated AI SHARE scenario cases.
 *
 * Cases 1 through 5 map directly to `CURATED_SAMPLE_QUESTIONS` (from
 * `frontend/lib/export-parser.ts`). Cases 6 through 8 are schema-grounded
 * discussion templates built directly from AI SHARE's Airtable technology and
 * topic taxonomies (`Medical AI`, `Image and facial recognition`, and
 * `Government welfare, hiring, housing, financial, insurance, or AI-assisted
 * decision-making in relation to government`) with no fabricated study DOIs
 * or survey percentages.
 */
export const CURATED_SCENARIO_CASES: ScenarioCase[] = [
  {
    id: CURATED_SAMPLE_QUESTIONS[0].id,
    code: "CASE-AV-SAFETY",
    title: "Automated Vehicles and Perceived Societal Threat",
    domain: "Transportation",
    technology: ["Autonomous vehicles and self-driving cars"],
    themes: ["Safety"],
    respondentGroup: "General adult population",
    affectedStakeholders: [
      "Road users and pedestrians",
      "Vehicle buyers and passengers",
      "Automakers and AV developers",
      "Transportation safety regulators",
    ],
    governanceDimensions: [
      "Pre-deployment safety testing",
      "Public risk disclosure",
      "Cross-national regulatory harmonization",
    ],
    riskFactors: [
      "Physical safety hazards in mixed human and automated traffic",
      "Divergent public risk tolerance across national contexts",
      "Broad threat framing without distinguishing specific driving environments",
    ],
    surveyConstruct: "Attitude",
    responseType: "Likert scale",
    responseScale:
      "1 Totally disagree, 2 Disagree, 3 Neutral, 4 Agree, 5 Totally agree",
    dontKnowOption: "No Don't Know / Not Applicable option",
    country: "United States, Germany",
    year: 2021,
    sampleSize: 1640,
    questionText:
      CURATED_SAMPLE_QUESTIONS[0].question_text ?? "",
    deliberationPrompts: [
      "How might omitting a 'Don't Know' option shape measured public threat perceptions for an emerging transport technology?",
      "Which safety benchmarks should transportation regulators require automakers to publish before allowing driverless fleets on mixed roads?",
      "What institutional or cultural factors could lead general adult respondents in the United States and Germany to interpret 'threatening to our society' differently?",
    ],
    provenance: "curated-sample",
    sourceQuestion: CURATED_SAMPLE_QUESTIONS[0],
  },
  {
    id: CURATED_SAMPLE_QUESTIONS[1].id,
    code: "CASE-SOCIAL-MISINFO",
    title: "Algorithmic Amplification and User Action on Misinformation",
    domain: "Online platforms",
    technology: [
      "Recommendation systems, ad targeting, or user-tailored algorithmic suggestions",
    ],
    themes: ["Governance"],
    respondentGroup: "Adult social media users",
    affectedStakeholders: [
      "Social media users",
      "Platform trust and safety teams",
      "Fact-checking organizations",
      "Public communications regulators",
    ],
    governanceDimensions: [
      "Platform content governance",
      "User reporting and corrective workflows",
      "Ranking transparency and auditability",
    ],
    riskFactors: [
      "Shifting moderation burdens from platforms onto individual users",
      "Gap between stated behavioral intention and real-world sharing behavior",
      "Algorithmic ranking amplifying unverified claims faster than corrections",
    ],
    surveyConstruct: "Behaviors (or Behavioral intentions)",
    responseType: "Likert scale",
    responseScale:
      "Extremely unlikely, Unlikely, Neither likely nor unlikely, Likely, Extremely likely",
    dontKnowOption: "No Don't Know / Not Applicable option",
    country: "United States",
    year: 2023,
    sampleSize: 2150,
    questionText:
      CURATED_SAMPLE_QUESTIONS[1].question_text ?? "",
    deliberationPrompts: [
      "Where should responsibility for countering algorithmically amplified misinformation sit between platform engineers and individual users?",
      "What limitations arise when researchers infer real-world platform behavior from self-reported behavioral intention scales?",
      "Which platform design interventions would reduce user reliance on ad-hoc corrective sharing?",
    ],
    provenance: "curated-sample",
    sourceQuestion: CURATED_SAMPLE_QUESTIONS[1],
  },
  {
    id: CURATED_SAMPLE_QUESTIONS[2].id,
    code: "CASE-NEWS-BIAS",
    title: "Algorithmic News Curation and Perceived Journalism Quality",
    domain: "Journalism",
    technology: ["Recommendation systems"],
    themes: ["Bias"],
    respondentGroup: "Online news consumers",
    affectedStakeholders: [
      "News readers and citizens",
      "Journalists and newsroom editors",
      "News aggregator platforms",
      "Media standards bodies",
    ],
    governanceDimensions: [
      "Editorial accountability",
      "Algorithmic fairness and source diversity",
      "Disclosure of automated curation criteria",
    ],
    riskFactors: [
      "Systematic under-distribution of local or investigative reporting",
      "Amplification of sensational or low-quality sources through engagement ranking",
      "Opacity around how news platforms define and weight source quality",
    ],
    surveyConstruct: "Knowledge, understanding, or awareness",
    responseType: "Likert scale",
    responseScale: "1 Strongly disagree ... 7 Strongly agree",
    dontKnowOption: "No Don't Know / Not Applicable option",
    country: "United Kingdom",
    year: 2022,
    sampleSize: 1200,
    questionText:
      CURATED_SAMPLE_QUESTIONS[2].question_text ?? "",
    deliberationPrompts: [
      "How does using a 7-point agreement scale versus a 5-point scale change how researchers capture consumer uncertainty about algorithmic news quality?",
      "Who should define 'quality journalism' when recommendation systems rank news stories for broad audiences?",
      "What audit records should news aggregators disclose so researchers can check whether ranking systems disadvantage independent outlets?",
    ],
    provenance: "curated-sample",
    sourceQuestion: CURATED_SAMPLE_QUESTIONS[2],
  },
  {
    id: CURATED_SAMPLE_QUESTIONS[3].id,
    code: "CASE-EDU-GENAI",
    title: "Generative AI Learning Support in Higher Education",
    domain: "Academia",
    technology: ["Large Language Models (LLMs)", "Chatbots"],
    themes: ["Ethics"],
    respondentGroup: "University students and instructors",
    affectedStakeholders: [
      "University students",
      "Course instructors and faculty",
      "Academic integrity offices",
      "Educational technology vendors",
    ],
    governanceDimensions: [
      "Academic integrity policy",
      "Equitable access to learning tools",
      "Transparent disclosure of AI assistance",
    ],
    riskFactors: [
      "Benefit-framed question wording omitting integrity or dependency trade-offs",
      "Unequal access to paid LLM tiers across student groups",
      "Over-reliance on automated explanations that contain factual errors",
    ],
    surveyConstruct: "Belief",
    responseType: "Likert scale",
    responseScale:
      "Strongly disagree, Disagree, Neutral, Agree, Strongly agree",
    dontKnowOption: "No Don't Know / Not Applicable option",
    country: "Canada, United States",
    year: 2024,
    sampleSize: 980,
    questionText:
      CURATED_SAMPLE_QUESTIONS[3].question_text ?? "",
    deliberationPrompts: [
      "When a survey pools university students and instructors under one question, why might aggregate agreement scores obscure policy disagreements between those two groups?",
      "How does framing an item around 'potential educational benefits' affect respondent answers compared with neutral or risk-paired wording?",
      "Which classroom policies distinguish legitimate AI tutoring support from unauthorized delegation of graded work?",
    ],
    provenance: "curated-sample",
    sourceQuestion: CURATED_SAMPLE_QUESTIONS[3],
  },
  {
    id: CURATED_SAMPLE_QUESTIONS[4].id,
    code: "CASE-AV-LIAB",
    title: "Crash Liability Attribution for Autonomous Vehicles",
    domain: "Transportation",
    technology: ["Autonomous vehicles and self-driving cars"],
    themes: ["Governance", "Safety"],
    respondentGroup: "Licensed adult drivers",
    affectedStakeholders: [
      "Licensed drivers and vehicle owners",
      "Automakers and software suppliers",
      "Auto insurers",
      "Courts and transport lawmakers",
    ],
    governanceDimensions: [
      "Legal liability allocation",
      "Incident data logging and forensics",
      "Consumer protection and insurance rules",
    ],
    riskFactors: [
      "Ambiguous fault between human supervisors and automated driving software",
      "Delayed compensation for injured parties during multi-party liability disputes",
      "Proprietary telemetry access barriers for independent crash investigators",
    ],
    surveyConstruct: "Belief",
    responseType: "Likert scale",
    responseScale:
      "Not at all concerned, Slightly concerned, Somewhat concerned, Moderately concerned, Extremely concerned",
    dontKnowOption: "No Don't Know / Not Applicable option",
    country: "Australia",
    year: 2023,
    sampleSize: 1450,
    questionText:
      CURATED_SAMPLE_QUESTIONS[4].question_text ?? "",
    deliberationPrompts: [
      "How does sampling licensed adult drivers instead of the general public narrow or sharpen what policymakers can infer about crash liability expectations?",
      "How should lawmakers divide legal liability among vehicle owners, automakers, and third-party software vendors after an automated crash?",
      "What mandatory event-data recording rules are needed so regulators and insurers can audit crash causes without exposing unnecessary driver data?",
    ],
    provenance: "curated-sample",
    sourceQuestion: CURATED_SAMPLE_QUESTIONS[4],
  },
  {
    id: "schemaCaseMedAi",
    code: "CASE-MED-AI",
    title: "Medical AI Diagnostic Support and Clinical Oversight",
    domain: "Healthcare",
    technology: ["Medical AI"],
    themes: ["Safety", "Privacy", "Ethics"],
    respondentGroup: "Patients and clinical staff",
    affectedStakeholders: [
      "Patients",
      "Physicians and clinical teams",
      "Hospital administrators",
      "Health data regulators",
    ],
    governanceDimensions: [
      "Informed patient consent",
      "Human-in-the-loop clinical accountability",
      "Health record privacy and data minimization",
    ],
    riskFactors: [
      "Automation bias when clinicians defer to inaccurate model predictions",
      "Secondary use of sensitive clinical records for model retraining",
      "Uneven diagnostic performance across demographic subgroups",
    ],
    surveyConstruct: "Attitude",
    responseType: "Likert scale",
    responseScale:
      "1 Strongly disagree, 2 Disagree, 3 Neither agree nor disagree, 4 Agree, 5 Strongly agree (plus Don't know)",
    dontKnowOption: "Includes Don't Know / Not Sure option",
    country: null,
    year: null,
    sampleSize: null,
    questionText:
      "Schema discussion prompt: Should hospitals be required to notify patients and obtain consent when Medical AI tools assist with diagnostic triage?",
    deliberationPrompts: [
      "What information do patients need about a Medical AI tool to give meaningful consent without overloading clinical visits?",
      "When a clinician overrides or follows a Medical AI recommendation that leads to harm, how should hospital governance assign review responsibility?",
      "Why does including an explicit 'Don't know' option matter in medical AI surveys compared with forced-choice Likert items?",
    ],
    provenance: "schema-case",
    sourceQuestion: {
      id: "schemaCaseMedAi",
      question_id: "SCHEMA_MED_AI_1",
      question_text:
        "Schema discussion prompt: Should hospitals be required to notify patients and obtain consent when Medical AI tools assist with diagnostic triage?",
      response_type: "Likert scale",
      response_scale:
        "1 Strongly disagree, 2 Disagree, 3 Neither agree nor disagree, 4 Agree, 5 Strongly agree",
      dont_know_option: "Includes Don't Know / Not Sure option",
      construct: "Attitude",
      respondent_group: "Patients and clinical staff",
      setting_target: ["Healthcare"],
      category: '"Narrow" AI, or Domain Artificial Intelligence',
      topics: ["Safety", "Privacy", "Ethics"],
      technology: ["Medical AI"],
      paper_id: "aiShareSchemaRef",
      document_id: "AI-SHARE-SCHEMA",
      paper_title: "AI SHARE Metadata Schema and Taxonomy Reference",
      paper_authors: "Governance and Responsible AI Lab (GRAIL)",
      source_organization:
        "Governance and Responsible AI Lab (GRAIL), Purdue University",
      paper_link: "https://github.com/GRAIL-center/ai-share-web-portal",
      paper_type: "Technical report",
      year: 2026,
    },
  },
  {
    id: "schemaCaseFacePrivacy",
    code: "CASE-FACE-PRIVACY",
    title: "Facial Recognition in Public Spaces and Surveillance Limits",
    domain: "Public spaces",
    technology: ["Image and facial recognition"],
    themes: ["Privacy", "Governance", "Bias"],
    respondentGroup: "General adult population",
    affectedStakeholders: [
      "Residents and passersby",
      "Municipal agencies and police departments",
      "Biometric system vendors",
      "Civil liberties oversight boards",
    ],
    governanceDimensions: [
      "Biometric privacy limits",
      "Public procurement oversight",
      "Demographic accuracy auditing",
    ],
    riskFactors: [
      "Non-consensual biometric capture in everyday civic spaces",
      "False-match disparities across racial and age groups",
      "Scope creep from narrow security uses to routine tracking",
    ],
    surveyConstruct: "Attitude",
    responseType: "Binary choice",
    responseScale: "Support / Oppose (with Don't know / Unsure option)",
    dontKnowOption: "Includes Don't Know / Not Sure option",
    country: null,
    year: null,
    sampleSize: null,
    questionText:
      "Schema discussion prompt: Do you support or oppose municipal agencies using live facial recognition in public transit spaces?",
    deliberationPrompts: [
      "What trade-offs do researchers accept when they use a binary support/oppose item instead of a graded Likert scale for surveillance policy?",
      "Which independent accuracy and privacy audits should a city council require before approving biometric procurement contracts?",
      "How might public support shift when survey questions specify the enforcing agency, retention period, and legal warrant standard?",
    ],
    provenance: "schema-case",
    sourceQuestion: {
      id: "schemaCaseFacePrivacy",
      question_id: "SCHEMA_FACE_PRIVACY_1",
      question_text:
        "Schema discussion prompt: Do you support or oppose municipal agencies using live facial recognition in public transit spaces?",
      response_type: "Binary choice",
      response_scale: "Support / Oppose",
      dont_know_option: "Includes Don't Know / Not Sure option",
      construct: "Attitude",
      respondent_group: "General adult population",
      setting_target: ["Public spaces"],
      category: '"Narrow" AI, or Domain Artificial Intelligence',
      topics: ["Privacy", "Governance", "Bias"],
      technology: ["Image and facial recognition"],
      paper_id: "aiShareSchemaRef",
      document_id: "AI-SHARE-SCHEMA",
      paper_title: "AI SHARE Metadata Schema and Taxonomy Reference",
      paper_authors: "Governance and Responsible AI Lab (GRAIL)",
      source_organization:
        "Governance and Responsible AI Lab (GRAIL), Purdue University",
      paper_link: "https://github.com/GRAIL-center/ai-share-web-portal",
      paper_type: "Technical report",
      year: 2026,
    },
  },
  {
    id: "schemaCaseGovDecision",
    code: "CASE-GOV-DECISION",
    title: "AI-Assisted Government Eligibility and Hiring Decisions",
    domain: "Public administration",
    technology: [
      "Government welfare, hiring, housing, financial, insurance, or AI-assisted decision-making in relation to government",
    ],
    themes: ["Bias", "Governance", "Ethics"],
    respondentGroup: "Residents and public-service applicants",
    affectedStakeholders: [
      "Benefit applicants and job seekers",
      "Public-sector caseworkers",
      "Agency procurement officials",
      "Administrative courts and ombudsmen",
    ],
    governanceDimensions: [
      "Due process and right to appeal",
      "Disparate impact auditing",
      "Algorithmic impact assessments",
    ],
    riskFactors: [
      "Automated denials without intelligible explanations for applicants",
      "Historical administrative bias encoded into risk-scoring training data",
      "Contractual vendor secrecy blocking public-interest inspection",
    ],
    surveyConstruct: "Belief",
    responseType: "Multiple choice",
    responseScale:
      "Full automation, AI recommendation with human review, Human-only decision, Unsure",
    dontKnowOption: "Includes Don't Know / Not Sure option",
    country: null,
    year: null,
    sampleSize: null,
    questionText:
      "Schema discussion prompt: Which level of human oversight should public agencies require when AI tools score welfare eligibility or public-sector job applications?",
    deliberationPrompts: [
      "Why can a multiple-choice governance design question reveal policy preferences that a simple trust rating misses?",
      "What procedural safeguards make human review of an agency risk score meaningful rather than a rubber stamp?",
      "How should public agencies balance administrative speed against an applicant's right to contest an algorithmic eligibility determination?",
    ],
    provenance: "schema-case",
    sourceQuestion: {
      id: "schemaCaseGovDecision",
      question_id: "SCHEMA_GOV_DECISION_1",
      question_text:
        "Schema discussion prompt: Which level of human oversight should public agencies require when AI tools score welfare eligibility or public-sector job applications?",
      response_type: "Multiple choice",
      response_scale:
        "Full automation, AI recommendation with human review, Human-only decision, Unsure",
      dont_know_option: "Includes Don't Know / Not Sure option",
      construct: "Belief",
      respondent_group: "Residents and public-service applicants",
      setting_target: ["Public administration"],
      category: '"Narrow" AI, or Domain Artificial Intelligence',
      topics: ["Bias", "Governance", "Ethics"],
      technology: [
        "Government welfare, hiring, housing, financial, insurance, or AI-assisted decision-making in relation to government",
      ],
      paper_id: "aiShareSchemaRef",
      document_id: "AI-SHARE-SCHEMA",
      paper_title: "AI SHARE Metadata Schema and Taxonomy Reference",
      paper_authors: "Governance and Responsible AI Lab (GRAIL)",
      source_organization:
        "Governance and Responsible AI Lab (GRAIL), Purdue University",
      paper_link: "https://github.com/GRAIL-center/ai-share-web-portal",
      paper_type: "Technical report",
      year: 2026,
    },
  },
];

export const DEFAULT_SELECTED_CASE_IDS: string[] = [
  CURATED_SCENARIO_CASES[0].id,
  CURATED_SCENARIO_CASES[3].id,
  CURATED_SCENARIO_CASES[6].id,
];

function inferDomainFromQuestion(q: CodebookQuestionInput): string {
  const settings = Array.isArray(q.setting_target)
    ? q.setting_target
    : q.setting_target
      ? [q.setting_target]
      : [];
  if (settings.length > 0 && settings[0].trim()) {
    const first = settings[0].trim();
    const parenIdx = first.indexOf(" (");
    return parenIdx > 0 ? first.slice(0, parenIdx).trim() : first;
  }
  const techList = Array.isArray(q.technology)
    ? q.technology
    : q.technology
      ? [q.technology]
      : [];
  const joined = `${techList.join(" ")} ${q.category ?? ""} ${q.question_text ?? ""}`.toLowerCase();
  if (joined.includes("vehicle") || joined.includes("driving")) return "Transportation";
  if (joined.includes("medical") || joined.includes("health") || joined.includes("patient")) {
    return "Healthcare";
  }
  if (joined.includes("student") || joined.includes("education") || joined.includes("academia")) {
    return "Academia";
  }
  if (joined.includes("news") || joined.includes("journalism")) return "Journalism";
  if (joined.includes("social media") || joined.includes("platform")) return "Online platforms";
  if (joined.includes("government") || joined.includes("welfare") || joined.includes("hiring")) {
    return "Public administration";
  }
  return "General AI";
}

function inferStakeholdersForImported(
  domain: string,
  respondentGroup: string
): string[] {
  const base = respondentGroup ? [respondentGroup] : ["Survey respondents"];
  const lower = domain.toLowerCase();
  if (lower.includes("transport")) {
    return uniquePreservingOrder([
      ...base,
      "Road users and pedestrians",
      "Vehicle manufacturers",
      "Transportation regulators",
    ]);
  }
  if (lower.includes("health")) {
    return uniquePreservingOrder([
      ...base,
      "Patients",
      "Clinicians",
      "Health regulators",
    ]);
  }
  if (lower.includes("academia") || lower.includes("education")) {
    return uniquePreservingOrder([
      ...base,
      "Students and faculty",
      "University administrators",
      "EdTech vendors",
    ]);
  }
  if (lower.includes("public") || lower.includes("government")) {
    return uniquePreservingOrder([
      ...base,
      "Residents and applicants",
      "Public agencies",
      "Oversight bodies",
    ]);
  }
  return uniquePreservingOrder([
    ...base,
    "Affected end users",
    "AI system deployers",
    "Policy and oversight bodies",
  ]);
}

function inferGovernanceDimensions(themes: HomeTopic[]): string[] {
  const dims: string[] = [];
  if (themes.includes("Governance")) {
    dims.push("Regulatory oversight and institutional accountability");
  }
  if (themes.includes("Safety")) {
    dims.push("Risk assessment and pre-deployment safety checks");
  }
  if (themes.includes("Privacy")) {
    dims.push("Data minimization and informed consent");
  }
  if (themes.includes("Bias")) {
    dims.push("Fairness evaluation and disparate-impact testing");
  }
  if (themes.includes("Ethics")) {
    dims.push("Normative transparency and stakeholder alignment");
  }
  if (dims.length === 0) {
    dims.push("Public accountability and survey construct clarity");
  }
  return dims;
}

/**
 * Convert imported or live AI SHARE `CodebookQuestionInput` records into
 * structured `ScenarioCase` items for side-by-side matrix comparison.
 */
export function buildScenarioCasesFromQuestions(
  questions: CodebookQuestionInput[]
): ScenarioCase[] {
  return questions.map((q, idx) => {
    const themes = questionHomeTopics(q.topics);
    const resolvedThemes: HomeTopic[] = themes.length > 0 ? themes : ["Ethics"];
    const domain = inferDomainFromQuestion(q);
    const techList = Array.isArray(q.technology)
      ? q.technology.filter((t) => Boolean(t && t.trim()))
      : q.technology && q.technology.trim()
        ? [q.technology.trim()]
        : q.category && q.category.trim()
          ? [q.category.trim()]
          : ["General AI"];
    const respondentGroup =
      (q.respondent_group && q.respondent_group.trim()) ||
      "Respondent group not specified";
    const questionText =
      (q.question_text && q.question_text.trim()) ||
      (q.question_text_snippet && q.question_text_snippet.trim()) ||
      "Question wording not provided";
    const code =
      (q.question_id && String(q.question_id).trim()) ||
      `IMP-CASE-${idx + 1}`;
    const shortTitle =
      questionText.length > 72
        ? `${questionText.slice(0, 69).trimEnd()}...`
        : questionText;
    const rawYear =
      q.display_year ?? q.survey_year ?? q.question_year ?? q.year ?? q.paper_year ?? null;
    const parsedYear =
      typeof rawYear === "number" && Number.isFinite(rawYear)
        ? Math.trunc(rawYear)
        : typeof rawYear === "string" && /^\d{4}$/.test(rawYear.trim())
          ? Number.parseInt(rawYear.trim(), 10)
          : null;
    const parsedSample =
      typeof q.sample_size === "number" && Number.isFinite(q.sample_size)
        ? Math.trunc(q.sample_size)
        : typeof q.sample_size === "string" && /^\d+$/.test(q.sample_size.replace(/,/g, "").trim())
          ? Number.parseInt(q.sample_size.replace(/,/g, "").trim(), 10)
          : null;
    const riskFactors = uniquePreservingOrder([
      ...(q.topics ?? []).filter((t) => Boolean(t && t.trim())),
      `Survey measurement framing (${q.response_type || "response format unspecified"})`,
    ]);

    return {
      id: q.id,
      code,
      title: q.paper_title ? `${domain}: ${q.paper_title.slice(0, 64)}` : shortTitle,
      domain,
      technology: techList,
      themes: resolvedThemes,
      respondentGroup,
      affectedStakeholders: inferStakeholdersForImported(domain, respondentGroup),
      governanceDimensions: inferGovernanceDimensions(resolvedThemes),
      riskFactors,
      surveyConstruct: (q.construct && q.construct.trim()) || "Not specified",
      responseType: (q.response_type && q.response_type.trim()) || "Not specified",
      responseScale: (q.response_scale && q.response_scale.trim()) || "Not specified",
      dontKnowOption:
        (q.dont_know_option && q.dont_know_option.trim()) || "Not specified",
      country: q.country && q.country.trim() ? q.country.trim() : null,
      year: parsedYear,
      sampleSize: parsedSample,
      questionText,
      deliberationPrompts: [
        `How does the wording of ${code} frame trade-offs for ${respondentGroup.toLowerCase()} in ${domain.toLowerCase()}?`,
        `Which institutional actors hold decision authority over ${techList[0]} in this setting, and how could affected groups contest an adverse outcome?`,
      ],
      provenance: "imported-export",
      sourceQuestion: q,
    };
  });
}

/**
 * Filter scenario cases by keyword query, core AI SHARE theme, domain, and
 * survey construct.
 */
export function filterScenarioCases(
  cases: ScenarioCase[],
  filters: ScenarioMatrixFilters
): ScenarioCase[] {
  const query = (filters.query ?? "").trim().toLowerCase();
  const theme = filters.theme && filters.theme !== "All" ? filters.theme : null;
  const domain =
    filters.domain && filters.domain !== "All" ? filters.domain.trim().toLowerCase() : null;
  const construct =
    filters.construct && filters.construct !== "All"
      ? filters.construct.trim().toLowerCase()
      : null;

  return cases.filter((c) => {
    if (theme && !c.themes.includes(theme)) {
      return false;
    }
    if (domain && c.domain.toLowerCase() !== domain) {
      return false;
    }
    if (construct && c.surveyConstruct.toLowerCase() !== construct) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      c.code,
      c.title,
      c.domain,
      ...c.technology,
      ...c.themes,
      c.respondentGroup,
      ...c.affectedStakeholders,
      ...c.governanceDimensions,
      ...c.riskFactors,
      c.surveyConstruct,
      c.responseType,
      c.responseScale,
      c.country ?? "",
      c.questionText,
      c.sourceQuestion.paper_title ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function getAvailableDomains(cases: ScenarioCase[]): string[] {
  return uniquePreservingOrder(cases.map((c) => c.domain)).sort((a, b) =>
    a.localeCompare(b)
  );
}

export function getAvailableConstructs(cases: ScenarioCase[]): string[] {
  return uniquePreservingOrder(cases.map((c) => c.surveyConstruct)).sort((a, b) =>
    a.localeCompare(b)
  );
}

/**
 * Toggle a scenario case ID while enforcing the maximum selection limit (6).
 * Returns the updated ID list plus a status reason for polite live-region feedback.
 */
export function toggleScenarioSelection(
  currentIds: string[],
  targetId: string,
  maxSelection: number = MATRIX_MAX_SELECTION
): { nextIds: string[]; action: "added" | "removed" | "limit-reached" } {
  const exists = currentIds.includes(targetId);
  if (exists) {
    return {
      nextIds: currentIds.filter((id) => id !== targetId),
      action: "removed",
    };
  }
  if (currentIds.length >= maxSelection) {
    return {
      nextIds: currentIds,
      action: "limit-reached",
    };
  }
  return {
    nextIds: [...currentIds, targetId],
    action: "added",
  };
}

/**
 * Resolve selected case IDs against the active case catalog, preserving order
 * and capping to `maxSelection`.
 */
export function resolveSelectedCases(
  selectedIds: string[],
  allCases: ScenarioCase[],
  maxSelection: number = MATRIX_MAX_SELECTION
): ScenarioCase[] {
  const byId = new Map(allCases.map((c) => [c.id, c]));
  const out: ScenarioCase[] = [];
  const seen = new Set<string>();
  for (const id of selectedIds) {
    if (seen.has(id)) continue;
    const found = byId.get(id);
    if (found) {
      seen.add(id);
      out.push(found);
      if (out.length >= maxSelection) break;
    }
  }
  return out;
}

/**
 * Compute comparative overlap and contrast across the selected 2 to 6 cases.
 */
export function computeMatrixComparisonSummary(
  selectedCases: ScenarioCase[]
): MatrixComparisonSummary {
  const domains = uniquePreservingOrder(selectedCases.map((c) => c.domain));
  const constructs = uniquePreservingOrder(
    selectedCases.map((c) => c.surveyConstruct)
  );
  const responseTypes = uniquePreservingOrder(
    selectedCases.map((c) => c.responseType)
  );
  const governanceDimensions = uniquePreservingOrder(
    selectedCases.flatMap((c) => c.governanceDimensions)
  );

  const themeCounts = new Map<HomeTopic, number>();
  for (const c of selectedCases) {
    for (const t of c.themes) {
      themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
    }
  }

  const allThemes = ALL_CORE_THEMES.filter((t) => (themeCounts.get(t) ?? 0) > 0);
  const sharedThemes = allThemes.filter(
    (t) => selectedCases.length >= 2 && (themeCounts.get(t) ?? 0) >= 2
  );
  const distinctThemes = allThemes.filter(
    (t) => (themeCounts.get(t) ?? 0) === 1
  );

  const stakeholderCounts = new Map<string, { label: string; count: number }>();
  for (const c of selectedCases) {
    const perCase = uniquePreservingOrder(c.affectedStakeholders);
    for (const st of perCase) {
      const key = st.toLowerCase();
      const prev = stakeholderCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        stakeholderCounts.set(key, { label: st, count: 1 });
      }
    }
  }

  const sharedStakeholders: string[] = [];
  const uniqueStakeholders: string[] = [];
  for (const entry of Array.from(stakeholderCounts.values())) {
    if (selectedCases.length >= 2 && entry.count >= 2) {
      sharedStakeholders.push(entry.label);
    } else {
      uniqueStakeholders.push(entry.label);
    }
  }

  return {
    caseCount: selectedCases.length,
    domains,
    allThemes,
    sharedThemes,
    distinctThemes,
    constructs,
    responseTypes,
    sharedStakeholders,
    uniqueStakeholders,
    governanceDimensions,
  };
}
