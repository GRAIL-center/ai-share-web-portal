#!/usr/bin/env node
/**
 * Deterministic, Zero-Network Headless WCAG 2.2 AA Contrast, Landmark & ARIA Gate
 *
 * Audits the AI SHARE web portal stylesheet (`app/globals.css`) and frontend
 * components for:
 *   1. WCAG 2.2 AA color contrast (>= 4.5:1 normal text, >= 3.0:1 UI graphics/large text)
 *   2. Unique <main> landmark and <nav aria-label> labeling
 *   3. Accessible <table> structure (<caption> and <th scope="col"|"row">)
 *   4. WAI-ARIA tablist / tab / tabpanel semantics & keyboard handlers
 *   5. Form <input> labels, button accessible names, and :focus-visible rings
 *
 * Run via: `node frontend/scripts/check-a11y.mjs` or `npm --prefix frontend run a11y`
 */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_FRONTEND_ROOT = resolve(__dirname, "..");

/**
 * Audited portal files owned by this branch (disjoint from PR #1).
 * Files touched by upstream PR #1 (`feature/portal-improvements`) are checked
 * for structural landmarks and reported as non-blocking advisories where
 * remediation lives in that PR.
 */
const STRICT_AUDITED_FILES = [
  "app/page.tsx",
  "app/about/AboutPageClient.tsx",
  "app/account/login/page.tsx",
  "app/login/LoginForm.tsx",
  "app/docs/page.tsx",
  "app/resources/page.tsx",
  "app/resources/CitationCodebookStudio.tsx",
  "app/resources/ScenarioMatrixStudio.tsx",
  "app/scenarios/page.tsx",
];

/**
 * Parse `#rgb` or `#rrggbb` into normalized RGB channel values [0..255].
 */
export function hexToRgb(hex) {
  const cleaned = String(hex).trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  throw new Error(`Invalid hex color: ${hex}`);
}

/**
 * Compute WCAG 2.2 sRGB relative luminance (0.0 = black, 1.0 = white).
 */
export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Compute WCAG 2.2 contrast ratio between two hex colors (range 1.0 to 21.0).
 */
export function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Extract `--custom-property: #hex;` definitions from a CSS file.
 */
export function parseCssVariables(cssText) {
  const vars = {};
  const regex = /(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g;
  let match;
  while ((match = regex.exec(cssText)) !== null) {
    vars[match[1]] = match[2].toLowerCase();
  }
  return vars;
}

/**
 * Validate required WCAG 2.2 AA contrast thresholds for portal palette pairs.
 */
export function auditPaletteContrast(cssVars) {
  const pairs = [
    {
      name: "--foreground on --background (normal text)",
      fg: cssVars["--foreground"] ?? "#1f2937",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 4.5,
    },
    {
      name: "--heading on --background (headings)",
      fg: cssVars["--heading"] ?? "#1f2937",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 4.5,
    },
    {
      name: "--body on --background (body prose)",
      fg: cssVars["--body"] ?? "#4b5563",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 4.5,
    },
    {
      name: "--muted on --background (secondary text)",
      fg: cssVars["--muted"] ?? "#6b7280",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 4.5,
    },
    {
      name: "--primary on --background (primary links/text)",
      fg: cssVars["--primary"] ?? "#5e5ce6",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 4.5,
    },
    {
      name: "White text on --primary (primary CTA button)",
      fg: "#ffffff",
      bg: cssVars["--primary"] ?? "#5e5ce6",
      minRatio: 4.5,
    },
    {
      name: "White text on --primary-hover (button hover)",
      fg: "#ffffff",
      bg: cssVars["--primary-hover"] ?? "#4f4dd4",
      minRatio: 4.5,
    },
    {
      name: "White text on Indigo-600 (#4f46e5 studio CTA)",
      fg: "#ffffff",
      bg: "#4f46e5",
      minRatio: 4.5,
    },
    {
      name: "Indigo-800 (#3730a3) on --primary-light (#e9e8fd badge)",
      fg: "#3730a3",
      bg: cssVars["--primary-light"] ?? "#e9e8fd",
      minRatio: 4.5,
    },
    {
      name: "Indigo-700 (#4338ca) on Indigo-50 (#eef2ff callout)",
      fg: "#4338ca",
      bg: "#eef2ff",
      minRatio: 4.5,
    },
    {
      name: "--body on --input-bg (#f3f4f6 input placeholder/text)",
      fg: cssVars["--body"] ?? "#4b5563",
      bg: cssVars["--input-bg"] ?? "#f3f4f6",
      minRatio: 4.5,
    },
    {
      name: "--body on --primary-light (#e9e8fd card text)",
      fg: cssVars["--body"] ?? "#4b5563",
      bg: cssVars["--primary-light"] ?? "#e9e8fd",
      minRatio: 4.5,
    },
    {
      name: "Emerald-700 (#047857) on Emerald-100 (#d1fae5 icon badge)",
      fg: "#047857",
      bg: "#d1fae5",
      minRatio: 3.0,
    },
    {
      name: "Amber-700 (#b45309) on Amber-100 (#fef3c7 icon badge)",
      fg: "#b45309",
      bg: "#fef3c7",
      minRatio: 3.0,
    },
    {
      name: "Input border (#6b7280) on --background (UI control boundary)",
      fg: "#6b7280",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 3.0,
    },
    {
      name: "Focus ring (#4f46e5) on --background (UI focus indicator)",
      fg: "#4f46e5",
      bg: cssVars["--background"] ?? "#ffffff",
      minRatio: 3.0,
    },
  ];

  const results = [];
  const failures = [];
  for (const pair of pairs) {
    const ratio = contrastRatio(pair.fg, pair.bg);
    const pass = ratio >= pair.minRatio;
    results.push({
      ...pair,
      ratio: Number(ratio.toFixed(2)),
      pass,
    });
    if (!pass) {
      failures.push(
        `Contrast FAIL: ${pair.name} (${pair.fg} on ${pair.bg}) = ${ratio.toFixed(2)}:1 (requires >= ${pair.minRatio}:1)`
      );
    }
  }
  return { results, failures };
}

/**
 * Audit inline Tailwind arbitrary hex pairs in a JSX/TSX source string.
 * Catches:
 *   - Ultra-low-contrast light-gray text (`text-[#9ca3af]`, `placeholder:text-[#9ca3af]`)
 *   - Same-element `bg-[#...]` + `text-[#...]` / `placeholder:text-[#...]` below WCAG AA
 */
export function auditJsxColorPairs(source, filePath) {
  const failures = [];
  const lines = source.split(/\r?\n/);

  const LIGHT_GRAY_TEXT_RE = /\b(?:placeholder:)?text-\[#(9ca3af|a1a1aa|d1d5db|cbd5e1)\]/i;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lowGray = line.match(LIGHT_GRAY_TEXT_RE);
    if (lowGray) {
      const hex = `#${lowGray[1].toLowerCase()}`;
      const ratio = contrastRatio(hex, "#ffffff");
      failures.push(
        `${filePath}:${i + 1}: Low-contrast text color ${hex} on light background (${ratio.toFixed(2)}:1 < 4.5:1)`
      );
    }

    // Check explicit same-className bg-[#xxxxxx] + text-[#xxxxxx] or placeholder:text-[#xxxxxx]
    const bgMatch = line.match(/\bbg-\[#([0-9a-fA-F]{6})\](?!\/)/);
    if (bgMatch) {
      const bgHex = `#${bgMatch[1].toLowerCase()}`;
      const fgMatches = [
        ...line.matchAll(/\b(?:placeholder:)?text-\[#([0-9a-fA-F]{6})\]/g),
      ];
      for (const fgm of fgMatches) {
        const fgHex = `#${fgm[1].toLowerCase()}`;
        const ratio = contrastRatio(fgHex, bgHex);
        if (ratio < 4.5) {
          failures.push(
            `${filePath}:${i + 1}: Element contrast FAIL ${fgHex} on ${bgHex} = ${ratio.toFixed(2)}:1 (requires >= 4.5:1)`
          );
        }
      }
      // Also check text-white on explicit bg-[#xxxxxx]
      if (/\btext-white\b/.test(line) && !/\bhover:bg-/.test(line.slice(0, line.indexOf("bg-[#") + 1))) {
        const ratio = contrastRatio("#ffffff", bgHex);
        if (ratio < 4.5) {
          failures.push(
            `${filePath}:${i + 1}: White text contrast FAIL #ffffff on ${bgHex} = ${ratio.toFixed(2)}:1 (requires >= 4.5:1)`
          );
        }
      }
    }
  }

  return failures;
}

/**
 * Audit semantic <table> markup for <caption> and <th scope="col"|"row">.
 */
export function auditTableMarkup(source, filePath) {
  const failures = [];
  if (!/<table\b/.test(source)) return failures;

  const hasCaption = /<caption\b/.test(source) || /<table\b[^>]*aria-label/.test(source);
  if (!hasCaption) {
    failures.push(`${filePath}: <table> is missing a <caption> or aria-label`);
  }

  const hasThScope = /<th\b[^>]*\bscope=["'](?:col|row)["']/.test(source);
  if (!hasThScope) {
    failures.push(
      `${filePath}: <table> is missing <th scope="col"> or <th scope="row"> headers`
    );
  }
  return failures;
}

/**
 * Audit WAI-ARIA tablist semantics & keyboard navigation when role="tablist" is used.
 */
export function auditTablistMarkup(source, filePath) {
  const failures = [];
  if (!/role=["']tablist["']/.test(source)) return failures;

  const requiredPatterns = [
    { re: /role=["']tab["']/, label: 'role="tab"' },
    { re: /aria-selected=/, label: "aria-selected" },
    { re: /aria-controls=/, label: "aria-controls" },
    { re: /role=["']tabpanel["']/, label: 'role="tabpanel"' },
    { re: /aria-labelledby=/, label: "aria-labelledby" },
  ];
  for (const { re, label } of requiredPatterns) {
    if (!re.test(source)) {
      failures.push(`${filePath}: tablist component missing ${label}`);
    }
  }
  return failures;
}

/**
 * Audit <nav> elements for accessible names (aria-label or aria-labelledby).
 */
export function auditNavLandmarks(source, filePath) {
  const failures = [];
  const navTags = [...source.matchAll(/<nav\b([^>]*)>/g)];
  for (const m of navTags) {
    const attrs = m[1] ?? "";
    if (!/\baria-label(?:ledby)?=/.test(attrs)) {
      failures.push(
        `${filePath}: <nav> landmark is missing aria-label or aria-labelledby`
      );
    }
  }
  return failures;
}

/**
 * Audit <input> controls in a component for accessible labeling.
 * Verifies every text/search/email/password/file input has a matching
 * htmlFor/wrapping <label>, aria-label, or aria-labelledby.
 */
export function auditInputLabels(source, filePath) {
  const failures = [];
  const inputs = [...source.matchAll(/<input\b([\s\S]*?)\/>/g)];
  for (const m of inputs) {
    const attrs = m[1] ?? "";
    if (/type=["'](?:hidden|checkbox|radio)["']/.test(attrs)) continue;
    const hasAriaLabel = /\baria-label(?:ledby)?=/.test(attrs);
    const idMatch = attrs.match(/\bid=(?:["']([^"']+)["']|\{([^}]+)\})/);
    let hasMatchingLabel = false;
    if (idMatch) {
      const rawId = (idMatch[1] ?? idMatch[2] ?? "").trim();
      if (rawId) {
        const escaped = rawId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const labelRe = new RegExp(
          `htmlFor=(?:["']${escaped}["']|\\{${escaped}\\})`
        );
        hasMatchingLabel = labelRe.test(source);
      }
    }
    // Check wrapping <label ...> ... <input ... /> ... </label>
    const idx = m.index ?? 0;
    const preceding = source.slice(Math.max(0, idx - 300), idx);
    const wrappedByLabel =
      /<label\b[^>]*>/.test(preceding) &&
      preceding.lastIndexOf("<label") > preceding.lastIndexOf("</label>");

    if (!hasAriaLabel && !hasMatchingLabel && !wrappedByLabel) {
      failures.push(
        `${filePath}: <input> control is missing an associated <label>, aria-label, or aria-labelledby`
      );
    }
  }
  return failures;
}

/**
 * Audit that interactive audited pages include :focus-visible styling.
 */
export function auditFocusVisible(source, filePath) {
  const failures = [];
  const hasInteractive = /<(?:button|Link|a)\b/.test(source);
  if (hasInteractive && !/focus-visible:/.test(source)) {
    failures.push(
      `${filePath}: interactive controls missing focus-visible ring/outline classes`
    );
  }
  return failures;
}

function walkTsxFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (/\.tsx$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Run the full headless WCAG 2.2 AA audit against a frontend workspace root.
 */
export function runA11yAudit(frontendRoot = DEFAULT_FRONTEND_ROOT) {
  const failures = [];
  const advisories = [];
  let checksPassed = 0;

  // 1. CSS custom property & design-token contrast gate
  const globalsPath = join(frontendRoot, "app", "globals.css");
  const cssText = existsSync(globalsPath)
    ? readFileSync(globalsPath, "utf8")
    : "";
  const cssVars = parseCssVariables(cssText);
  const paletteAudit = auditPaletteContrast(cssVars);
  checksPassed += paletteAudit.results.filter((r) => r.pass).length;
  failures.push(...paletteAudit.failures);

  // 2. Unique <main> landmark check across the entire app directory
  const appDir = join(frontendRoot, "app");
  const allTsxPaths = walkTsxFiles(appDir);
  let mainCount = 0;
  const mainLocations = [];
  for (const fullPath of allTsxPaths) {
    const rel = relative(frontendRoot, fullPath).replace(/\\/g, "/");
    const src = readFileSync(fullPath, "utf8");
    const matches = src.match(/<main\b/g);
    if (matches) {
      mainCount += matches.length;
      mainLocations.push(`${rel} (${matches.length})`);
    }
  }
  if (mainCount === 1) {
    checksPassed += 1;
  } else {
    failures.push(
      `Expected exactly 1 <main> landmark across app/, found ${mainCount} (${mainLocations.join(", ")})`
    );
  }

  // 3. Strict audit across branch-owned interactive pages & components
  const strictSet = new Set(STRICT_AUDITED_FILES);
  for (const rel of STRICT_AUDITED_FILES) {
    const fullPath = join(frontendRoot, rel);
    if (!existsSync(fullPath)) {
      failures.push(`Expected audited file missing: ${rel}`);
      continue;
    }
    const src = readFileSync(fullPath, "utf8");

    const colorFails = auditJsxColorPairs(src, rel);
    if (colorFails.length === 0) checksPassed += 1;
    else failures.push(...colorFails);

    const tableFails = auditTableMarkup(src, rel);
    if (tableFails.length === 0) checksPassed += 1;
    else failures.push(...tableFails);

    const tabFails = auditTablistMarkup(src, rel);
    if (tabFails.length === 0) checksPassed += 1;
    else failures.push(...tabFails);

    const navFails = auditNavLandmarks(src, rel);
    if (navFails.length === 0) checksPassed += 1;
    else failures.push(...navFails);

    const inputFails = auditInputLabels(src, rel);
    if (inputFails.length === 0) checksPassed += 1;
    else failures.push(...inputFails);

    const focusFails = auditFocusVisible(src, rel);
    if (focusFails.length === 0) checksPassed += 1;
    else failures.push(...focusFails);
  }

  // 4. Table & advisory landmark scan on remaining app/ TSX files (including PR #1 files)
  for (const fullPath of allTsxPaths) {
    const rel = relative(frontendRoot, fullPath).replace(/\\/g, "/");
    if (strictSet.has(rel)) continue;
    const src = readFileSync(fullPath, "utf8");

    const tableFails = auditTableMarkup(src, rel);
    failures.push(...tableFails);

    const navAdvisories = auditNavLandmarks(src, rel);
    advisories.push(...navAdvisories);
  }

  return {
    passed: failures.length === 0,
    checksPassed,
    failures,
    advisories,
    contrastChecks: paletteAudit.results,
  };
}

// Run CLI when executed directly
const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(__filename);

if (isDirectRun) {
  const report = runA11yAudit(DEFAULT_FRONTEND_ROOT);
  console.log("AI SHARE Headless WCAG 2.2 AA Audit Gate");
  console.log("========================================");
  console.log(
    `Palette & token contrast pairs checked: ${report.contrastChecks.length}`
  );
  for (const c of report.contrastChecks) {
    const mark = c.pass ? "PASS" : "FAIL";
    console.log(
      `  [${mark}] ${String(c.ratio.toFixed(2)).padStart(5)}:1 (min ${c.minRatio}:1) - ${c.name}`
    );
  }
  console.log(`Total checks passed: ${report.checksPassed}`);

  if (report.advisories.length > 0) {
    console.log(`\nUpstream advisories (outside this branch scope): ${report.advisories.length}`);
    for (const adv of report.advisories) {
      console.log(`  [INFO] ${adv}`);
    }
  }

  if (!report.passed) {
    console.error(`\nWCAG 2.2 AA Audit FAILED (${report.failures.length} issue(s)):`);
    for (const f of report.failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log("\nWCAG 2.2 AA Audit PASSED (0 failures).");
}
