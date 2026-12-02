export const ENGINE_VERSION = "0.2.0";

export type Confidence = "reference" | "arithmetic" | "assumed";

export interface Metric {
  id: string;
  label: string;
  value: number;
  unit?: string;
  /** max fraction digits when formatting */
  decimals?: number;
  /** show as the headline number */
  primary?: boolean;
}

export interface CalcSuccess {
  ok: true;
  metrics: Metric[];
  /** short plain-language reading of the result */
  note: string;
  /** equation(s) in plain text with units */
  formula: string[];
  assumptions: string[];
  /** where the equation or thresholds come from */
  source: string;
  confidence: Confidence;
  warnings: string[];
  engineVersion: string;
  /** optional tool specific payload (e.g. soil layers) */
  extra?: unknown;
}

export interface CalcFailure {
  ok: false;
  /** field id -> message */
  errors: Record<string, string>;
}

export type CalcOutcome = CalcSuccess | CalcFailure;

export interface Rule {
  id: string;
  label: string;
  /** value must be > gt */
  gt?: number;
  /** value must be >= min */
  min?: number;
  /** value must be <= max */
  max?: number;
  /** value must be < lt */
  lt?: number;
  integer?: boolean;
}
