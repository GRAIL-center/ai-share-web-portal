# AI SHARE — Metadata Schema (Codebook)

This document describes the conceptual data model and API field definitions used by the AI SHARE web portal. The portal reads from Airtable and normalizes column names into the stable fields below.

## Data levels

- **Paper / Study**: One record per document (paper or survey report).
- **Survey**: One record per survey wave or study context (country, date, sample), linked to a paper.
- **Question**: One record per survey question, linked to a survey or paper.

## Paper-level fields (AI SHARE: Paper-level Information)

| API field | Airtable column(s) | Description |
|-----------|--------------------|-------------|
| `id` | (record id) | Airtable record ID (recXXX) |
| `document_id` | Document ID | AI SHARE document id (e.g. D0989) |
| `title` | Title | Document title |
| `year` | Publication Year | Integer |
| `doi` | DOI, Link | Digital Object Identifier |
| `link` | Link, URL | Optional URL |
| `authors` | Authors | Author list |
| `source_title` | Source Title | Source publication name |
| `source_organization` | Source Title, Source Organization | Alias for source |
| `country` | Country, Region | If at paper level |

Internal-only (not exposed on portal): coder assignments, status, deadlines, internal notes.

## Survey-level fields (AI SHARE: Survey-level Information)

| API field | Airtable column(s) | Description |
|-----------|--------------------|-------------|
| `id` | (record id) | Airtable record ID |
| `paper_id` | Document ID, Paper (linked) | Link to paper (record id or document id) |
| `country` | Country | Country of fieldwork |
| `fieldwork_date` | Fieldwork Date, Date | Date or range of fieldwork |
| `sample_size` | Sample Size, N | Sample size |

## Question-level fields (AI SHARE: Question-level Information)

| API field | Airtable column(s) | Description |
|-----------|--------------------|-------------|
| `id` | (record id) | Airtable record ID |
| `paper_id` | Document ID, Paper (linked), Survey | Link to paper (record id or document id) |
| `survey_id` | Survey (linked) | Optional link to survey |
| `question_text` | Question Text, Question, Question Wording | Full question wording |
| `question_text_snippet` | (derived) | First 200 chars for list views |
| `response_scale` | Response Scale, Scale, Options | Response options |
| `category` | Category, Topic, Topics | Topic or category tag |
| `country` | Country | From question or survey/paper |
| `fieldwork_date` | Fieldwork Date | From survey if linked |
| `sample_size` | Sample Size, N | From survey if linked |
| `percentages` | (if present) | Agreement/neutral/disagreement etc. |

## API responses

- **List endpoints** return `{ items, total, page, page_size }` with pagination.
- **Detail endpoints** return a single object with the fields above plus related refs (e.g. paper detail includes `surveys` and `questions` arrays).
- Export (CSV/JSON) uses the same filters as the questions list and returns normalized question rows.

## Airtable mapping

The backend maps common Airtable column names to these API fields. If your base uses different names, configure `AIRTABLE_TABLE_*` and extend `backend/app/utils/normalize.py` to include your column names in the mapping lists.
