export type RiskLevel = "LOW" | "ATTENTION" | "HIGH";

export type AddressChange = {
  id: string;
  label: string;
  before: string;
  after: string;
};

export type WordSegment = {
  text: string;
  changed: boolean;
};

export type AnalysisResult = {
  original: string;
  corrected: string;
  lineSegments: WordSegment[][];
  changes: AddressChange[];
  riskLevel: RiskLevel;
  confidence: number;
  notes: string[];
  /** Populated when result comes from the verify API */
  source?: "gemini" | "local";
  /** When true, do not show corrected address, diffs, or shipping label (e.g. unverified suburb). */
  withholdCorrection?: boolean;
};

const WORKFLOW_STEPS = [
  "Parsing address structure...",
  "Checking postcode consistency...",
  "Detecting delivery risks...",
  "Validating shipping format...",
  "Generating corrected shipping label...",
] as const;

export { WORKFLOW_STEPS };

function tokenize(line: string): string[] {
  return line.trim().split(/\s+/).filter(Boolean);
}

function linesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

export function applyShippingRules(line: string): string {
  let out = line.trim().replace(/\s+/gu, " ");
  out = out.toUpperCase();
  const abbrevs: [RegExp, string][] = [
    [/\bAVENUE\b/g, "AVE"],
    [/\bSTREET\b/g, "ST"],
    [/\bROAD\b/g, "RD"],
    [/\bDRIVE\b/g, "DR"],
    [/\bCOURT\b/g, "CT"],
    [/\bPLACE\b/g, "PL"],
    [/\bBOULEVARD\b/g, "BLVD"],
    [/\bPARADE\b/g, "PDE"],
  ];
  for (const [re, rep] of abbrevs) {
    out = out.replace(re, rep);
  }
  return out;
}

function buildLineSegments(originalLine: string, correctedLine: string): WordSegment[] {
  const fromUser = tokenize(originalLine);
  const toShip = tokenize(correctedLine);
  return toShip.map((word, i) => {
    const orig = fromUser[i];
    const changed = orig === undefined || orig !== word;
    return { text: word, changed };
  });
}

function uniquePush(changes: AddressChange[], item: AddressChange) {
  if (!changes.some((c) => c.id === item.id)) changes.push(item);
}

function collectChanges(raw: string, corrected: string): AddressChange[] {
  const changes: AddressChange[] = [];

  if (raw.trim() !== corrected && /[a-z]/u.test(raw)) {
    uniquePush(changes, {
      id: "case",
      label: "Character case",
      before: "Mixed / lowercase",
      after: "UPPERCASE (carrier-safe)",
    });
  }

  if (/\bavenue\b/i.test(raw)) {
    uniquePush(changes, {
      id: "ave",
      label: "Street type",
      before: "avenue",
      after: "AVE",
    });
  }

  if (/\bstreet\b/i.test(raw)) {
    uniquePush(changes, {
      id: "st",
      label: "Street type",
      before: "street",
      after: "ST",
    });
  }

  if (/\s{2,}/u.test(raw)) {
    uniquePush(changes, {
      id: "space",
      label: "Whitespace",
      before: "Irregular spacing",
      after: "Normalized single spaces",
    });
  }

  return changes;
}

function coerceRiskLevel(value: unknown): RiskLevel {
  if (value === "LOW" || value === "ATTENTION" || value === "HIGH") return value;
  return "ATTENTION";
}

/** When suburb/locality cannot be verified — no speculative “corrected” output. */
export function buildWithheldAnalysisResult(
  originalInput: string,
  notes: unknown,
  riskLevel: unknown,
  confidence: unknown,
  source: "gemini" | "local",
): AnalysisResult {
  const original = originalInput.trimEnd();
  const noteList = Array.isArray(notes)
    ? notes.map((x) => String(x)).filter(Boolean)
    : typeof notes === "string" && notes
      ? [notes]
      : [];

  const finalNotes =
    noteList.length > 0
      ? noteList
      : ["Address could not be verified enough to suggest a corrected label."];

  const conf =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Math.min(100, Math.max(0, Math.round(confidence)))
      : 35;

  return {
    original,
    corrected: "",
    lineSegments: [],
    changes: [],
    riskLevel: coerceRiskLevel(riskLevel),
    confidence: conf,
    notes: finalNotes,
    source,
    withholdCorrection: true,
  };
}

export function buildAnalysisResultFromModel(
  originalInput: string,
  correctedMultiline: string,
  modelChanges: { label: string; before: string; after: string }[],
  riskLevel: unknown,
  confidence: unknown,
  notes: unknown,
  source: "gemini" | "local" = "gemini",
): AnalysisResult {
  const original = originalInput.trimEnd();
  const rawLines = linesOf(originalInput);
  const corrLines = linesOf(correctedMultiline);
  const n = Math.max(rawLines.length, corrLines.length);
  const lineSegments: WordSegment[][] = [];
  for (let i = 0; i < n; i++) {
    lineSegments.push(buildLineSegments(rawLines[i] ?? "", corrLines[i] ?? ""));
  }
  const corrected = corrLines.join("\n");

  const changes: AddressChange[] = Array.isArray(modelChanges)
    ? modelChanges.map((c, i) => ({
        id: `model-${i}`,
        label: String(c.label ?? "Change"),
        before: String(c.before ?? ""),
        after: String(c.after ?? ""),
      }))
    : [];

  const noteList = Array.isArray(notes)
    ? notes.map((x) => String(x)).filter(Boolean)
    : typeof notes === "string" && notes
      ? [notes]
      : [];

  const conf =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Math.min(100, Math.max(0, Math.round(confidence)))
      : 80;

  return {
    original,
    corrected,
    lineSegments,
    changes,
    riskLevel: coerceRiskLevel(riskLevel),
    confidence: conf,
    notes: noteList.length > 0 ? noteList : ["Model returned no notes."],
    source,
    withholdCorrection: false,
  };
}

function addNote(notes: string[], line: string) {
  if (!notes.includes(line)) notes.push(line);
}

export function analyzeAddress(rawInput: string): AnalysisResult {
  const original = rawInput.trimEnd();
  const rawLines = linesOf(rawInput);

  const correctedLines = rawLines.map((l) => applyShippingRules(l));
  const corrected = correctedLines.join("\n");

  const lineSegments: WordSegment[][] = rawLines.map((line, i) =>
    buildLineSegments(line, correctedLines[i] ?? ""),
  );

  const changes = collectChanges(rawInput, corrected);

  const notes: string[] = [];
  let riskLevel: RiskLevel = "LOW";
  let confidence = 90;

  const hasPostcode = /\b\d{4}\b/u.test(rawInput);
  const parcelCollect = /parcel\s+collect/i.test(rawInput);
  const poBox = /\bP\.?\s*O\.?\s*BOX\b/i.test(rawInput);
  const incompleteSingleLine = rawLines.length === 1 && !hasPostcode;

  if (incompleteSingleLine) {
    riskLevel = "HIGH";
    confidence = Math.min(confidence, 56);
    addNote(notes, "Critical gaps — no clear postcode or multi-line structure");
  }

  if (parcelCollect && riskLevel !== "HIGH") {
    riskLevel = "ATTENTION";
    confidence = 82;
    addNote(notes, "Parcel Collect address detected");
    addNote(notes, "Verify customer eligibility before dispatch");
  }

  if (poBox) {
    if (riskLevel === "LOW") {
      riskLevel = "ATTENTION";
    }
    confidence = Math.min(confidence, 79);
    addNote(notes, "PO Box — confirm carrier size and weight limits");
  }

  if (rawLines.length < 2 && !incompleteSingleLine) {
    riskLevel = riskLevel === "LOW" ? "ATTENTION" : riskLevel;
    confidence = Math.min(confidence, 76);
    addNote(notes, "Limited address lines — confirm unit or level if applicable");
  }

  if (!hasPostcode && !incompleteSingleLine) {
    confidence = Math.min(confidence, 74);
    addNote(notes, "Postcode pattern not clearly detected on input");
  }

  if (notes.length === 0) {
    addNote(notes, "No specialty delivery flags detected");
    confidence = Math.max(confidence, 92);
  }

  addNote(notes, "Formatting normalized for shipping safety");

  return {
    original,
    corrected,
    lineSegments,
    changes,
    riskLevel,
    confidence,
    notes,
    source: "local",
    withholdCorrection: false,
  };
}

export function fakeTraceEntry(stepIndex: number, detail: string): string {
  const t = new Date().toLocaleTimeString("en-GB", { hour12: false });
  return `[${t}] Step ${stepIndex + 1}: ${detail}`;
}

export const TRACE_DETAILS: string[] = [
  "segmented multi-line payload; normalized delimiters",
  "compared suburb vs postcode tier-2 index (demo corpus)",
  "scanned for locker / collect / hub patterns",
  "applied carrier-safe casing + token abbreviations",
  "rendered label preview + audit trail snapshot",
];
