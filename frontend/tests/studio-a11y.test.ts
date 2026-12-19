import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FRONTEND_ROOT = join(import.meta.dirname, "..");

function readFrontendFile(relPath: string): string {
  return readFileSync(join(FRONTEND_ROOT, relPath), "utf8");
}

test("CitationCodebookStudio implements WAI-ARIA tablist, live regions, keyboard navigation, and offline mode clarity", () => {
  const src = readFrontendFile("app/resources/CitationCodebookStudio.tsx");

  // Accessible tablist semantics for BibTeX / RIS / APA / Codebook
  assert.ok(src.includes('role="tablist"'));
  assert.ok(src.includes('role="tab"'));
  assert.ok(src.includes("aria-selected={isSelected}"));
  assert.ok(src.includes("aria-controls={panelId}"));
  assert.ok(src.includes('role="tabpanel"'));
  assert.ok(src.includes("aria-labelledby="));

  // Keyboard tab navigation (ArrowLeft / ArrowRight / Home / End)
  assert.ok(src.includes('"ArrowRight"'));
  assert.ok(src.includes('"ArrowLeft"'));
  assert.ok(src.includes('"Home"'));
  assert.ok(src.includes('"End"'));

  // Polite live region for copy/download/import confirmation & alert for errors
  assert.ok(src.includes('role="status"'));
  assert.ok(src.includes('aria-live="polite"'));
  assert.ok(src.includes('role="alert"'));

  // Clear offline sample badge & JSON/CSV import support
  assert.ok(src.includes("Offline Sample Mode"));
  assert.ok(src.includes('accept=".json,.csv,application/json,text/csv"'));

  // Focus-visible outlines and overflow safety for 360px mobile screens
  assert.ok(src.includes("focus-visible:ring-2"));
  assert.ok(src.includes("overflow-auto"));
  assert.ok(src.includes("min-w-0"));
});

test("Resources page integrates CitationCodebookStudio with accessible tabs and preserves Guides & Export routes", () => {
  const src = readFrontendFile("app/resources/page.tsx");

  assert.ok(src.includes("CitationCodebookStudio"));
  assert.ok(src.includes('role="tablist"'));
  assert.ok(src.includes('role="tabpanel"'));
  assert.ok(src.includes('"citations"'));
  assert.ok(src.includes('"guides"'));
  assert.ok(src.includes('"export"'));
  assert.ok(src.includes("Apache License 2.0"));
});

test("Docs page links to Citation & Codebook Studio and preserves Apache-2.0 vs original-rights distinction", () => {
  const src = readFrontendFile("app/docs/page.tsx").replace(/\s+/g, " ");

  assert.ok(src.includes("/resources?tab=citations"));
  assert.ok(src.includes("BibTeX"));
  assert.ok(src.includes("RIS"));
  assert.ok(src.includes("APA 7th"));
  assert.ok(src.includes("Apache License 2.0"));
  assert.ok(
    src.includes("grant rights to indexed survey instruments or question wording")
  );
});
