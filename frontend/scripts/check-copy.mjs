import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(FRONTEND_ROOT, "src");
const COPY_FILE = path.join(SRC_DIR, "lib", "copy.ts");

/**
 * Allowlist of permitted exceptions to the banned-word scanner.
 * Every entry MUST include a non-empty `reason` explaining why the match is
 * scientifically honest and safe.
 *
 * @type {Array<{ file: string; pattern: RegExp; reason: string }>}
 */
const ALLOWLIST = [
  // Add entries here only with a clear justification, e.g.:
  // {
  //   file: "src/components/Example.tsx",
  //   pattern: /\bread\b/i,
  //   reason: "Refers to reading a file/stream, not mind-reading.",
  // },
];

for (const entry of ALLOWLIST) {
  if (!entry.reason || typeof entry.reason !== "string" || !entry.reason.trim()) {
    console.error(`ALLOWLIST entry for ${entry.file} is missing a required reason.`);
    process.exit(1);
  }
}

const BANNED_PATTERNS = [
  { label: "attention", regex: /\battention\b/i },
  { label: "emotion", regex: /\bemotion\b/i },
  { label: "boredom", regex: /\bboredom\b/i },
  { label: "engagement", regex: /\bengagement\b/i },
  { label: "retention", regex: /\bretention\b/i },
  { label: "viral", regex: /\bviral\b/i },
  { label: "score", regex: /\bscore\b/i },
  { label: "reads?", regex: /\breads?\b/i },
  { label: "mind", regex: /\bmind\b/i },
  { label: "live brain", regex: /\blive\s+brain\b/i },
  { label: "brain activity", regex: /\bbrain\s+activity\b/i },
  { label: "guarantee", regex: /\bguarantee\b/i },
];

const REQUIRED_COPY_KEYS = [
  { name: "brainAlwaysOnLabel", pattern: /\bbrainAlwaysOnLabel\s*:/ },
  { name: "offsetNotes", pattern: /\boffsetNotes\s*:/ },
  { name: 'offsetNotes["none-verified"]', pattern: /["']none-verified["']\s*:/ },
  { name: "offsetNotes.model", pattern: /\bmodel\s*:/ },
  { name: "offsetNotes.cutwise", pattern: /\bcutwise\s*:/ },
  { name: "experimentLine", pattern: /\bexperimentLine\s*:/ },
  { name: "licenceLine", pattern: /\blicenceLine\s*:/ },
  { name: "vertexOrderAssumption", pattern: /\bvertexOrderAssumption\s*:/ },
];

function checkRequiredCopyKeys() {
  if (!fs.existsSync(COPY_FILE)) {
    console.error(`Missing required copy file: ${path.relative(FRONTEND_ROOT, COPY_FILE)}`);
    return false;
  }
  const content = fs.readFileSync(COPY_FILE, "utf8");
  const missing = REQUIRED_COPY_KEYS.filter((k) => !k.pattern.test(content));
  if (missing.length > 0) {
    for (const m of missing) {
      console.error(`src/lib/copy.ts is missing required key: ${m.name}`);
    }
    return false;
  }
  return true;
}

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "fixtures" || entry.name === "node_modules") {
        continue;
      }
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      if (!/\.(ts|tsx|css)$/.test(entry.name)) continue;
      if (/\.test\.(ts|tsx)$/.test(entry.name)) continue;
      if (path.resolve(fullPath) === path.resolve(COPY_FILE)) continue;
      results.push(fullPath);
    }
  }
  return results;
}

function isAllowlisted(relPath, line, patternLabel) {
  return ALLOWLIST.some(
    (entry) =>
      entry.file === relPath &&
      entry.pattern.test(line) &&
      entry.pattern.test(patternLabel)
  );
}

function scanFiles() {
  const files = walkFiles(SRC_DIR);
  const hits = [];

  for (const file of files) {
    const relPath = path.relative(FRONTEND_ROOT, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const { label, regex } of BANNED_PATTERNS) {
        if (regex.test(line) && !isAllowlisted(relPath, line, label)) {
          hits.push({
            file: relPath,
            line: i + 1,
            label,
            text: line.trim(),
          });
        }
      }
    }
  }

  return hits;
}

const copyOk = checkRequiredCopyKeys();
const hits = scanFiles();

if (hits.length > 0) {
  for (const hit of hits) {
    console.error(`${hit.file}:${hit.line}: banned word "${hit.label}" -> ${hit.text}`);
  }
}

if (!copyOk || hits.length > 0) {
  process.exit(1);
}

console.log("check:copy passed: all required copy keys present and no banned words found.");
