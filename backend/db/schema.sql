-- AI SHARE: normalized store for Database page (Airtable -> sync -> PostgreSQL -> API)
-- Apply once: psql $DATABASE_URL -f db/schema.sql

CREATE TABLE IF NOT EXISTS sources (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS technologies (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS topics (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS respondent_groups (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS geography (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS papers (
  id BIGSERIAL PRIMARY KEY,
  airtable_record_id TEXT NOT NULL UNIQUE,
  title TEXT,
  source_id BIGINT REFERENCES sources (id) ON DELETE SET NULL,
  source_name_snapshot TEXT,
  year INT,
  geography_id BIGINT REFERENCES geography (id) ON DELETE SET NULL,
  respondent_group_id BIGINT REFERENCES respondent_groups (id) ON DELETE SET NULL,
  raw_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_papers_source ON papers (source_id);
CREATE INDEX IF NOT EXISTS idx_papers_geo ON papers (geography_id);
CREATE INDEX IF NOT EXISTS idx_papers_year ON papers (year);

CREATE TABLE IF NOT EXISTS surveys (
  id BIGSERIAL PRIMARY KEY,
  airtable_record_id TEXT NOT NULL UNIQUE,
  paper_id BIGINT REFERENCES papers (id) ON DELETE SET NULL,
  year INT,
  sample_size INT,
  geography_id BIGINT REFERENCES geography (id) ON DELETE SET NULL,
  respondent_group_id BIGINT REFERENCES respondent_groups (id) ON DELETE SET NULL,
  raw_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_surveys_paper ON surveys (paper_id);
CREATE INDEX IF NOT EXISTS idx_surveys_geo ON surveys (geography_id);
CREATE INDEX IF NOT EXISTS idx_surveys_year ON surveys (year);

CREATE TABLE IF NOT EXISTS questions (
  id BIGSERIAL PRIMARY KEY,
  airtable_record_id TEXT NOT NULL UNIQUE,
  paper_id BIGINT REFERENCES papers (id) ON DELETE SET NULL,
  survey_id BIGINT REFERENCES surveys (id) ON DELETE SET NULL,
  question_text TEXT,
  year INT,
  sample_size INT,
  raw_category TEXT,
  geography_id BIGINT REFERENCES geography (id) ON DELETE SET NULL,
  respondent_group_id BIGINT REFERENCES respondent_groups (id) ON DELETE SET NULL,
  raw_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_questions_paper ON questions (paper_id);
CREATE INDEX IF NOT EXISTS idx_questions_survey ON questions (survey_id);
CREATE INDEX IF NOT EXISTS idx_questions_geo ON questions (geography_id);
CREATE INDEX IF NOT EXISTS idx_questions_year ON questions (year);

CREATE TABLE IF NOT EXISTS question_technologies (
  question_id BIGINT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  technology_id BIGINT NOT NULL REFERENCES technologies (id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, technology_id)
);

CREATE TABLE IF NOT EXISTS question_topics (
  question_id BIGINT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  topic_id BIGINT NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, topic_id)
);

-- Filter picklists (same as base tables; views allow future joins)
CREATE OR REPLACE VIEW v_database_sources AS
SELECT id, name FROM sources ORDER BY name;

CREATE OR REPLACE VIEW v_database_technologies AS
SELECT id, name FROM technologies ORDER BY name;

CREATE OR REPLACE VIEW v_database_topics AS
SELECT id, name FROM topics ORDER BY name;

CREATE OR REPLACE VIEW v_database_respondent_groups AS
SELECT id, name FROM respondent_groups ORDER BY name;

CREATE OR REPLACE VIEW v_database_geography AS
SELECT id, name FROM geography ORDER BY name;

-- Single-row aggregate for dashboards / health checks
CREATE OR REPLACE VIEW v_database_counts AS
SELECT
  (SELECT COUNT(*)::bigint FROM papers) AS papers,
  (SELECT COUNT(*)::bigint FROM surveys) AS surveys,
  (SELECT COUNT(*)::bigint FROM questions) AS questions,
  (SELECT COUNT(*)::bigint FROM sources) AS sources,
  (SELECT COUNT(*)::bigint FROM technologies) AS technologies,
  (SELECT COUNT(*)::bigint FROM topics) AS topics,
  (SELECT COUNT(*)::bigint FROM geography) AS geography,
  (SELECT COUNT(*)::bigint FROM respondent_groups) AS respondent_groups;
