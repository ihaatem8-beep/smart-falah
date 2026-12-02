/**
 * Number parsing and formatting. Pure functions, no DOM.
 * Accepts Arabic-Indic digits (٠-٩), Persian digits (۰-۹), the Arabic decimal
 * separator (٫) and thousands separators (٬ , space). Returns NaN for anything
 * that is empty or ambiguous so callers never silently treat "" as 0.
 */
const AR_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

export function normalizeDigits(raw: string): string {
  let out = "";
  for (const ch of raw) {
    const a = AR_INDIC.indexOf(ch);
    if (a >= 0) { out += String(a); continue; }
    const p = PERSIAN.indexOf(ch);
    if (p >= 0) { out += String(p); continue; }
    out += ch;
  }
  return out;
}

export function parseNumber(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== "string") return NaN;
  let s = normalizeDigits(raw).trim();
  if (s === "") return NaN;
  s = s.replace(/[\u200e\u200f\u202a-\u202e\s]/g, "").replace(/\u066c/g, ",").replace(/\u066b/g, ".");
  if (!/^[+-]?[0-9.,]+$/.test(s)) return NaN;

  const hasDot = s.includes(".");
  const commaCount = (s.match(/,/g) ?? []).length;
  if (hasDot && commaCount > 0) {
    // "1,234.5": commas are thousands separators only if every group is 3 digits
    if (!/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return NaN;
    s = s.replace(/,/g, "");
  } else if (commaCount > 0) {
    if (/^[+-]?\d{1,3}(,\d{3})+$/.test(s) && !/^[+-]?0,/.test(s)) {
      s = s.replace(/,/g, ""); // 1,500 -> 1500
    } else if (commaCount === 1 && /^[+-]?\d+,\d+$/.test(s)) {
      s = s.replace(",", "."); // 2,5 -> 2.5 ; 0,500 -> 0.5
    } else {
      return NaN;
    }
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Latin digits with comma grouping, so results can be pasted into Excel/reports. */
export function formatNumber(n: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const v = Object.is(n, -0) ? 0 : n;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: maxFractionDigits }).format(v);
}
