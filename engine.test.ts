import { describe, it, expect } from "vitest";
import {
  parseNumber, formatNumber, normalizeDigits,
  calcPalms, calcIrrigation, calcSalinity, classifyEcw, calcSoil,
  calcBeetSeed, calcBeetDensity, calcBeetYield, calcBeetProfit,
  ENGINE_VERSION, type CalcOutcome, type CalcSuccess,
} from "../src/engine";

const ok = (r: CalcOutcome): CalcSuccess => {
  if (!r.ok) throw new Error("expected success, got errors: " + JSON.stringify(r.errors));
  return r;
};
const m = (r: CalcSuccess, id: string) => r.metrics.find((x) => x.id === id)!.value;

describe("parseNumber", () => {
  it("rejects empty and whitespace (B1: empty must never become 0)", () => {
    for (const s of ["", " ", "\n", undefined, null]) expect(parseNumber(s as any)).toBeNaN();
  });
  it("parses plain numbers", () => {
    expect(parseNumber("2.5")).toBe(2.5);
    expect(parseNumber("  10 ")).toBe(10);
    expect(parseNumber(7)).toBe(7);
  });
  it("converts Arabic-Indic and Persian digits", () => {
    expect(normalizeDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(parseNumber("٤٢٠٠")).toBe(4200);
    expect(parseNumber("۱۲٫۵")).toBe(12.5);
  });
  it("handles thousands separators and decimal commas safely", () => {
    expect(parseNumber("1,500")).toBe(1500);
    expect(parseNumber("42,000")).toBe(42000);
    expect(parseNumber("1,234.5")).toBe(1234.5);
    expect(parseNumber("2,5")).toBe(2.5);
    expect(parseNumber("0,500")).toBe(0.5);
    expect(parseNumber("1٬500")).toBe(1500);
  });
  it("rejects garbage and ambiguous input", () => {
    for (const s of ["abc", "1.2.3", "1,2,3", "12abc", "--5", "1,23,4", "NaN", "Infinity"]) expect(parseNumber(s)).toBeNaN();
  });
});

describe("formatNumber", () => {
  it("uses Latin digits (B5)", () => {
    expect(formatNumber(42000)).toBe("42,000");
    expect(formatNumber(3.14159)).toBe("3.14");
    expect(/[٠-٩]/.test(formatNumber(1234567.891))).toBe(false);
    expect(formatNumber(-0)).toBe("0");
    expect(formatNumber(NaN)).toBe("—");
  });
});

describe("palms", () => {
  it("5x5 m, 1 feddan, 10% services = 151 palms (3780 m2 net)", () => {
    const r = ok(calcPalms({ area: "1", spacingX: "5", spacingY: "5", service: "10" }));
    expect(m(r, "gross")).toBe(4200);
    expect(m(r, "net")).toBeCloseTo(3780, 9);
    expect(m(r, "trees")).toBe(151);
  });
  it("8x8 m example = 59 palms", () => {
    expect(m(ok(calcPalms({ area: "1", spacingX: "8", spacingY: "8", service: "10" })), "trees")).toBe(59);
  });
  it("scales with area and carries engine version/source/formula", () => {
    const r = ok(calcPalms({ area: "10", spacingX: "8", spacingY: "8", service: "0" }));
    expect(m(r, "trees")).toBe(656);
    expect(r.engineVersion).toBe(ENGINE_VERSION);
    expect(r.formula.length).toBeGreaterThan(0);
    expect(r.source.length).toBeGreaterThan(0);
  });
  it("rejects empty and invalid inputs", () => {
    const e = calcPalms({ area: "", spacingX: "5", spacingY: "0", service: "95" });
    expect(e.ok).toBe(false);
    if (!e.ok) { expect(Object.keys(e.errors).sort()).toEqual(["area", "service", "spacingY"]); }
  });
  it("warns when spacing is below 6 m and when nothing fits", () => {
    expect(ok(calcPalms({ area: "1", spacingX: "5", spacingY: "5", service: "10" })).warnings.length).toBe(1);
    expect(ok(calcPalms({ area: "0.01", spacingX: "60", spacingY: "60", service: "0" })).warnings.some((w) => w.includes("لا تتسع"))).toBe(true);
  });
});

describe("irrigation", () => {
  it("nominal flow arithmetic", () => {
    const r = ok(calcIrrigation({ treeCount: "150", emitters: "8", emitterFlow: "8", hours: "4" }));
    expect(m(r, "perTree")).toBe(64);
    expect(m(r, "farm")).toBeCloseTo(9.6, 9);
    expect(m(r, "daily")).toBeCloseTo(38.4, 9);
  });
  it("rejects fractional tree count, empty hours and >24 h", () => {
    expect(calcIrrigation({ treeCount: "10.5", emitters: "8", emitterFlow: "8", hours: "4" }).ok).toBe(false);
    expect(calcIrrigation({ treeCount: "10", emitters: "8", emitterFlow: "8", hours: "" }).ok).toBe(false);
    expect(calcIrrigation({ treeCount: "10", emitters: "8", emitterFlow: "8", hours: "25" }).ok).toBe(false);
  });
});

describe("salinity (B1, B2, B10)", () => {
  it("empty ECw is an error, not 'low salinity'", () => {
    const e = calcSalinity({ ecw: "" });
    expect(e.ok).toBe(false);
  });
  it("garbage and negative are errors", () => {
    expect(calcSalinity({ ecw: "abc" }).ok).toBe(false);
    expect(calcSalinity({ ecw: "-1" }).ok).toBe(false);
  });
  it("FAO 29 boundaries: <0.7, 0.7-3.0, >3.0", () => {
    expect(classifyEcw(0)).toBe("none");
    expect(classifyEcw(0.69)).toBe("none");
    expect(classifyEcw(0.7)).toBe("moderate");
    expect(classifyEcw(3.0)).toBe("moderate");
    expect(classifyEcw(3.01)).toBe("severe");
    expect(classifyEcw(5)).toBe("severe");
  });
  it("0 is a legitimate explicit value; converts to uS/cm; no 5 dS/m tier", () => {
    const r = ok(calcSalinity({ ecw: "0" }));
    expect((r.extra as any).class).toBe("none");
    expect(m(ok(calcSalinity({ ecw: "1.5" })), "us")).toBe(1500);
    expect(ok(calcSalinity({ ecw: "6" })).note).toContain("شديدة");
  });
  it("accepts Arabic digits", () => {
    expect((ok(calcSalinity({ ecw: "٢٫٥" })).extra as any).class).toBe("moderate");
  });
  it("states that the classification is crop-agnostic and cites FAO 29", () => {
    const r = ok(calcSalinity({ ecw: "2" }));
    expect(r.source).toContain("FAO");
    expect(r.assumptions.join(" ")).toContain("النخيل");
  });
});

describe("soil profile (B3)", () => {
  it("layer shares are proportional to thickness and sum to 100", () => {
    const r = ok(calcSoil({ layer1: "90", layer2: "60", type1: "sand", type2: "clay", soilNote: "" }));
    const layers = (r.extra as any).layers;
    expect(layers[0].sharePct).toBeCloseTo(60, 9);
    expect(layers[1].sharePct).toBeCloseTo(40, 9);
    expect(layers[0].sharePct + layers[1].sharePct).toBeCloseTo(100, 9);
    expect(layers[1].fromCm).toBe(90);
    expect(layers[1].toCm).toBe(150);
    expect(m(r, "total")).toBe(150);
  });
  it("validates types, thickness and note length", () => {
    expect(calcSoil({ layer1: "0", layer2: "10", type1: "sand", type2: "clay" }).ok).toBe(false);
    expect(calcSoil({ layer1: "10", layer2: "10", type1: "water", type2: "clay" }).ok).toBe(false);
    expect(calcSoil({ layer1: "10", layer2: "10", type1: "loam", type2: "clay", soilNote: "x".repeat(301) }).ok).toBe(false);
  });
});

describe("beet seed", () => {
  it("60,000 plants at 75% establishment = 80,000 seeds", () => {
    const r = ok(calcBeetSeed({ beetSeedArea: "1", beetTarget: "60000", beetEstablishment: "75" }));
    expect(m(r, "seeds")).toBe(80000);
  });
  it("rounds up and scales with area", () => {
    const r = ok(calcBeetSeed({ beetSeedArea: "2.5", beetTarget: "42000", beetEstablishment: "70" }));
    expect(m(r, "seeds")).toBe(150000);
  });
  it("rejects establishment above 100 or empty", () => {
    expect(calcBeetSeed({ beetSeedArea: "1", beetTarget: "1", beetEstablishment: "101" }).ok).toBe(false);
    expect(calcBeetSeed({ beetSeedArea: "1", beetTarget: "", beetEstablishment: "50" }).ok).toBe(false);
  });
});

describe("beet density", () => {
  it("50 x 20 cm = 42,000 plants per feddan (floating point safe)", () => {
    const r = ok(calcBeetDensity({ beetRow: "50", beetPlant: "20", beetService: "0", beetDensityArea: "1" }));
    expect(m(r, "perFeddan")).toBe(42000);
    expect(m(r, "total")).toBe(42000);
  });
  it("service area reduces count", () => {
    const r = ok(calcBeetDensity({ beetRow: "50", beetPlant: "20", beetService: "10", beetDensityArea: "2" }));
    expect(m(r, "perFeddan")).toBe(37800);
    expect(m(r, "total")).toBe(75600);
  });
});

describe("beet yield", () => {
  it("42,000 plants x 0.6 kg = 25.2 t/feddan", () => {
    const r = ok(calcBeetYield({ beetPlants: "42000", beetRootWeight: "0.6", beetYieldArea: "3" }));
    expect(m(r, "perFeddan")).toBeCloseTo(25.2, 9);
    expect(m(r, "total")).toBeCloseTo(75.6, 9);
  });
  it("rejects zero weight", () => {
    expect(calcBeetYield({ beetPlants: "1", beetRootWeight: "0", beetYieldArea: "1" }).ok).toBe(false);
  });
});

describe("beet profit (B7: no hidden market assumptions)", () => {
  it("requires price, yield and cost — no silent zeros", () => {
    const e = calcBeetProfit({ beetProfitArea: "1", beetTons: "", beetPrice: "", beetCost: "" });
    expect(e.ok).toBe(false);
    if (!e.ok) expect(Object.keys(e.errors).sort()).toEqual(["beetCost", "beetPrice", "beetTons"]);
  });
  it("computes revenue, net and breakevens", () => {
    const r = ok(calcBeetProfit({ beetProfitArea: "2", beetTons: "25", beetPrice: "2000", beetCost: "25000" }));
    expect(m(r, "revenue")).toBe(100000);
    expect(m(r, "cost")).toBe(50000);
    expect(m(r, "net")).toBe(50000);
    expect(m(r, "netPerFeddan")).toBe(25000);
    expect(m(r, "bePrice")).toBe(1000);
    expect(m(r, "beYield")).toBe(12.5);
  });
  it("flags losses and omits impossible breakevens", () => {
    const r = ok(calcBeetProfit({ beetProfitArea: "1", beetTons: "0", beetPrice: "0", beetCost: "100" }));
    expect(r.warnings.length).toBe(3);
    expect(r.metrics.some((x) => x.id === "bePrice")).toBe(false);
    expect(r.metrics.some((x) => x.id === "beYield")).toBe(false);
  });
});
