# Linking strategy: Paper ↔ Survey ↔ Question

## Model

- **Paper** (study/document): top-level. Has optional link from Survey and Question.
- **Survey**: belongs to one Paper (linked record in Airtable). Has country, fieldwork date, sample size.
- **Question**: belongs to one Paper (and optionally one Survey). Linked via Airtable “Paper” or “Document ID” field.

We do **not** do N+1 Airtable calls. Strategy:

1. **Batch fetch**  
   All list and detail endpoints that need related data load full tables once (papers, surveys, questions) and use in-memory join. Results are cached (in-memory or Redis) so subsequent requests reuse the same data.

2. **Denormalized IDs in Airtable**  
   - Survey has a “Paper” (or “Document ID”) link field → we normalize to `paper_id` (single id or first of list).  
   - Question has “Paper” / “Document” / “Survey” link field → we normalize to `paper_id`.  
   No extra Airtable requests are made to resolve links: we always have papers/surveys/questions in memory (from the batch load) and resolve by id.

3. **Paper detail**  
   Loads one paper by id (or from cache). Surveys and questions for that paper are found by filtering the cached “surveys:all” and “questions:all” lists where `paper_id` (or raw link field) matches the paper id.

4. **Question detail**  
   Loads one question by id (or from cache). Paper title/DOI come from the cached “papers:all” map by `paper_id`, not from a separate `fetch_record_by_id(paper)` call.

## Env-based views

Optional Airtable views per table (`AIRTABLE_VIEW_PAPERS`, `AIRTABLE_VIEW_SURVEYS`, `AIRTABLE_VIEW_QUESTIONS`) are passed as the `view=` query parameter. Views can pre-filter or sort in Airtable; we still paginate through all records in that view and then filter/sort in the API as needed.
