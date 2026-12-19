import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  auditInputLabels,
  auditJsxColorPairs,
  auditNavLandmarks,
  auditTableMarkup,
  auditTablistMarkup,
  contrastRatio,
  parseCssVariables,
  relativeLuminance,
  runA11yAudit,
} from "../scripts/check-a11y.mjs";

const FRONTEND_ROOT = join(import.meta.dirname, "..");

function readFrontendFile(relPath: string): string {
  return readFileSync(join(FRONTEND_ROOT, relPath), "utf8");
}

test("WCAG 2.2 relativeLuminance and contrastRatio match canonical reference values", () => {
  assert.equal(relativeLuminance("#000000"), 0);
  assert.equal(relativeLuminance("#ffffff"), 1);
  assert.equal(Number(contrastRatio("#000000", "#ffffff").toFixed(2)), 21);
  assert.equal(Number(contrastRatio("#ffffff", "#ffffff").toFixed(2)), 1);
  assert.ok(contrastRatio("#4b5563", "#ffffff") >= 7.5);
  assert.ok(contrastRatio("#9ca3af", "#ffffff") < 3.0);
  assert.ok(contrastRatio("#3730a3", "#e9e8fd") >= 8.0);
});

test("parseCssVariables extracts portal design tokens from app/globals.css", () => {
  const css = readFrontendFile("app/globals.css");
  const vars = parseCssVariables(css);
  assert.equal(vars["--background"], "#ffffff");
  assert.equal(vars["--foreground"], "#1f2937");
  assert.equal(vars["--body"], "#4b5563");
  assert.equal(vars["--primary"], "#5e5ce6");
});

test("auditJsxColorPairs catches low-contrast gray and tinted-surface text while passing accessible pairs", () => {
  const badLowGray = `<span className="text-xs text-[#9ca3af]">or</span>`;
  assert.equal(auditJsxColorPairs(badLowGray, "sample.tsx").length, 1);

  const badTinted = `<span className="bg-[#e9e8fd] text-[#5e5ce6]">Badge</span>`;
  assert.equal(auditJsxColorPairs(badTinted, "sample.tsx").length, 1);

  const badEmerald = `<span className="bg-[#d1fae5] text-[#10b981]">Icon</span>`;
  assert.equal(auditJsxColorPairs(badEmerald, "sample.tsx").length, 1);

  const goodBadge = `<span className="bg-[#e9e8fd] text-[#3730a3]">Badge</span>`;
  assert.equal(auditJsxColorPairs(goodBadge, "sample.tsx").length, 0);
});

test("auditTableMarkup flags tables without caption or th scope", () => {
  const missingBoth = `<table><thead><tr><th>Col</th></tr></thead></table>`;
  assert.equal(auditTableMarkup(missingBoth, "t.tsx").length, 2);

  const accessibleTable = `<table><caption>Matrix</caption><thead><tr><th scope="col">Col</th></tr></thead></table>`;
  assert.equal(auditTableMarkup(accessibleTable, "t.tsx").length, 0);
});

test("auditNavLandmarks, auditInputLabels, and auditTablistMarkup enforce ARIA semantics", () => {
  assert.equal(auditNavLandmarks(`<nav className="flex">Links</nav>`, "n.tsx").length, 1);
  assert.equal(
    auditNavLandmarks(`<nav aria-label="Breadcrumb">Links</nav>`, "n.tsx").length,
    0
  );

  assert.equal(
    auditInputLabels(`<input type="search" placeholder="Find" />`, "i.tsx").length,
    1
  );
  assert.equal(
    auditInputLabels(
      `<label htmlFor="q">Find</label><input id="q" type="search" />`,
      "i.tsx"
    ).length,
    0
  );

  assert.ok(
    auditTablistMarkup(`<div role="tablist"><button>Tab</button></div>`, "tab.tsx")
      .length >= 4
  );
});

test("ScenarioMatrixStudio and /scenarios page implement semantic table, breadcrumb nav, ARIA tabs, and focus-visible rings", () => {
  const studio = readFrontendFile("app/resources/ScenarioMatrixStudio.tsx");
  assert.ok(studio.includes("<table"));
  assert.ok(studio.includes("<caption"));
  assert.ok(studio.includes('scope="col"'));
  assert.ok(studio.includes('scope="row"'));
  assert.ok(studio.includes('role="tablist"'));
  assert.ok(studio.includes('role="tabpanel"'));
  assert.ok(studio.includes('role="status"'));
  assert.ok(studio.includes('aria-live="polite"'));
  assert.ok(studio.includes("focus-visible:ring-2"));

  const page = readFrontendFile("app/scenarios/page.tsx");
  assert.ok(page.includes('aria-label="Breadcrumb"'));
  assert.ok(page.includes("ScenarioMatrixStudio"));
});

test("runA11yAudit passes with zero failures across the AI SHARE frontend workspace", () => {
  const report = runA11yAudit(FRONTEND_ROOT);
  assert.equal(
    report.failures.length,
    0,
    `Unexpected WCAG 2.2 AA audit failures:\n${report.failures.join("\n")}`
  );
  assert.equal(report.passed, true);
  assert.ok(report.checksPassed >= 65);
  assert.ok(report.contrastChecks.length >= 16);
});
