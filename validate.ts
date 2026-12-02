import { parseNumber, formatNumber } from "./parse";
import type { Rule } from "./types";

export type RawValues = Record<string, string | number | undefined>;

export function validate(
  raw: RawValues,
  rules: Rule[],
): { ok: true; n: Record<string, number> } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const n: Record<string, number> = {};
  for (const r of rules) {
    const v = parseNumber(raw[r.id]);
    if (Number.isNaN(v)) {
      const given = raw[r.id];
      errors[r.id] =
        given === undefined || String(given).trim() === ""
          ? `أدخل قيمة في «${r.label}».`
          : `«${r.label}»: لم أفهم القيمة المدخلة، اكتب رقمًا فقط (مثال: 2.5).`;
      continue;
    }
    if (r.gt !== undefined && !(v > r.gt)) { errors[r.id] = `«${r.label}» يجب أن تكون أكبر من ${formatNumber(r.gt)}.`; continue; }
    if (r.min !== undefined && !(v >= r.min)) { errors[r.id] = `«${r.label}» يجب ألا تقل عن ${formatNumber(r.min)}.`; continue; }
    if (r.max !== undefined && !(v <= r.max)) { errors[r.id] = `«${r.label}» يجب ألا تزيد عن ${formatNumber(r.max)}.`; continue; }
    if (r.lt !== undefined && !(v < r.lt)) { errors[r.id] = `«${r.label}» يجب أن تكون أقل من ${formatNumber(r.lt)}.`; continue; }
    if (r.integer && !Number.isInteger(v)) { errors[r.id] = `«${r.label}» يجب أن تكون عددًا صحيحًا.`; continue; }
    n[r.id] = v;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, n };
}
