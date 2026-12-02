import { ENGINE_VERSION, type CalcOutcome, type Rule } from "./types";
import { validate, type RawValues } from "./validate";

/** Egyptian feddan in square metres (1 feddan = 24 qirat = 4200 m2). */
export const FEDDAN_M2 = 4200;

/** floor that tolerates binary floating point noise (e.g. 41999.99999999999 -> 42000) */
export const floorTol = (x: number): number => Math.floor(x + 1e-9);

const ARITH_SOURCE = "حساب هندسي مباشر (مساحة ÷ مساحة الوحدة)؛ لا يعتمد على معامل تجريبي.";

// ---------------------------------------------------------------- palms
export const palmRules: Rule[] = [
  { id: "area", label: "مساحة الأرض (فدان)", gt: 0, max: 100000 },
  { id: "spacingX", label: "المسافة بين الصفوف (م)", gt: 0, max: 100 },
  { id: "spacingY", label: "المسافة بين النخيل داخل الصف (م)", gt: 0, max: 100 },
  { id: "service", label: "نسبة الطرق والخدمات (%)", min: 0, lt: 90 },
];

export function calcPalms(raw: RawValues): CalcOutcome {
  const v = validate(raw, palmRules);
  if (!v.ok) return v;
  const { area, spacingX: x, spacingY: y, service: s } = v.n;
  const gross = area * FEDDAN_M2;
  const net = gross * (1 - s / 100);
  const perTree = x * y;
  const trees = floorTol(net / perTree);
  const warnings: string[] = [];
  if (trees === 0) warnings.push("المسافات المدخلة أكبر من المساحة الصافية، فلا تتسع لأي نخلة بهذا التوزيع.");
  if (Math.min(x, y) < 6)
    warnings.push("مسافة أقل من 6 م قد لا تناسب نخيلًا بالغًا؛ مسافات النخيل تختلف بالصنف وقوة النمو (يُراجع مع مصدر الصنف أو المهندس).");
  return {
    ok: true,
    metrics: [
      { id: "gross", label: "المساحة الإجمالية", value: gross, unit: "م²" },
      { id: "net", label: "المساحة الصافية التقديرية", value: net, unit: "م²" },
      { id: "trees", label: "عدد النخيل النظري", value: trees, unit: "نخلة", decimals: 0, primary: true },
    ],
    note: `مساحة الشجرة وفق المسافات المدخلة: ${perTree} م². العدد تقدير شبكي أولي وليس مخطط توزيع تنفيذي.`,
    formula: [
      "المساحة الإجمالية (م²) = المساحة (فدان) × 4200",
      "المساحة الصافية (م²) = الإجمالية × (1 − نسبة الخدمات ÷ 100)",
      "عدد النخيل = ⌊ الصافية ÷ (مسافة الصفوف × مسافة النخلة داخل الصف) ⌋",
    ],
    assumptions: ["الفدان المصري = 4200 م²", "توزيع شبكي منتظم (مربع/مستطيل)", "لا خصم لحواف القطعة أو شكلها أو مواقع المنشآت"],
    source: ARITH_SOURCE,
    confidence: "arithmetic",
    warnings,
    engineVersion: ENGINE_VERSION,
  };
}

// ------------------------------------------------------------ irrigation
export const irrigationRules: Rule[] = [
  { id: "treeCount", label: "عدد النخيل", gt: 0, integer: true, max: 10000000 },
  { id: "emitters", label: "عدد النقاطات لكل نخلة", gt: 0, integer: true, max: 1000 },
  { id: "emitterFlow", label: "تصرف النقاطة (لتر/ساعة)", gt: 0, max: 10000 },
  { id: "hours", label: "ساعات التشغيل يوميًا", min: 0, max: 24 },
];

export function calcIrrigation(raw: RawValues): CalcOutcome {
  const v = validate(raw, irrigationRules);
  if (!v.ok) return v;
  const { treeCount: n, emitters: e, emitterFlow: q, hours: h } = v.n;
  const perTree = e * q;
  const totalLph = n * perTree;
  const dailyLitres = totalLph * h;
  return {
    ok: true,
    metrics: [
      { id: "perTree", label: "تصرف النخلة", value: perTree, unit: "لتر/ساعة" },
      { id: "farm", label: "تصرف المزرعة", value: totalLph / 1000, unit: "م³/ساعة" },
      { id: "daily", label: "حجم المياه اليومي", value: dailyLitres / 1000, unit: "م³", primary: true },
    ],
    note: "هذا تصرف اسمي للنقاطات وليس احتياجًا مائيًا ولا توصية بمدة ري.",
    formula: [
      "تصرف النخلة (لتر/ساعة) = عدد النقاطات × تصرف النقاطة",
      "تصرف المزرعة (م³/ساعة) = عدد النخيل × تصرف النخلة ÷ 1000",
      "الحجم اليومي (م³) = تصرف المزرعة × ساعات التشغيل",
    ],
    assumptions: ["كل النقاطات بنفس التصرف الاسمي", "لا تأثير لفروق الضغط أو الانسداد أو الكفاءة"],
    source: "ضرب مباشر (معادلة الاستمرارية للتدفق)؛ الاحتياج المائي الفعلي يتطلب ET₀×Kc وكفاءة النظام (غير مُنفَّذ بعد).",
    confidence: "arithmetic",
    warnings: h === 0 ? ["ساعات التشغيل = 0 فحجم المياه اليومي صفر."] : [],
    engineVersion: ENGINE_VERSION,
  };
}

// -------------------------------------------------------------- salinity
export const salinityRules: Rule[] = [{ id: "ecw", label: "ملوحة مياه الري ECw (dS/m)", min: 0, max: 100 }];

export type SalinityClass = "none" | "moderate" | "severe";

/** Guideline classes for ECw (salinity effect on crop water availability), FAO 29 Table 1. */
export function classifyEcw(ec: number): SalinityClass {
  if (ec < 0.7) return "none";
  if (ec <= 3.0) return "moderate";
  return "severe";
}

export function calcSalinity(raw: RawValues): CalcOutcome {
  const v = validate(raw, salinityRules);
  if (!v.ok) return v;
  const ec = v.n.ecw;
  const cls = classifyEcw(ec);
  const label = {
    none: "لا قيود ملوحة تُذكر (تصنيف عام)",
    moderate: "قيود ملوحة بسيطة إلى متوسطة (تصنيف عام)",
    severe: "قيود ملوحة شديدة (تصنيف عام)",
  }[cls];
  const note = {
    none: "عمومًا لا يُتوقَّع أن تحدّ الملوحة من جاهزية الماء للمحصول، لكن الحكم النهائي يتطلب تحليلًا كاملًا (SAR، البيكربونات، الكلوريد، الصوديوم، البورون).",
    moderate: "قد تظهر قيود لبعض المحاصيل أو الظروف. افحص تركيب المياه والصرف وتحمل المحصول قبل القرار.",
    severe: "قد تكون هناك قيود شديدة لمعظم المحاصيل عمومًا. قيّم المحصول والتربة والصرف وإدارة الغسيل قبل أي قرار؛ لا تعتمد على EC وحده.",
  }[cls];
  return {
    ok: true,
    metrics: [
      { id: "ecw", label: "قيمة ECw", value: ec, unit: "dS/m", decimals: 2 },
      { id: "us", label: "ما يعادلها", value: ec * 1000, unit: "µS/cm", decimals: 0 },
    ],
    note: `${label}. ${note}`,
    formula: ["تصنيف عام: ECw < 0.7 · من 0.7 إلى 3.0 · أكبر من 3.0 (dS/m)", "1 dS/m = 1000 µS/cm"],
    assumptions: [
      "التصنيف لا يراعي نوع المحصول؛ النخيل من المحاصيل المتحملة نسبيًا للملوحة، فقد يبدو هذا التصنيف العام متحفظًا له",
      "تقييم المحصول الدقيق يستخدم ECe وحدود تحمل المحصول (FAO 29؛ Maas & Hoffman 1977)",
    ],
    source: "Ayers & Westcot (1985), FAO Irrigation and Drainage Paper 29 Rev.1، جدول إرشادات تفسير جودة مياه الري — الملوحة (يُراجع رقم الجدول في نسختك).",
    confidence: "reference",
    warnings: ec > 20 ? ["القيمة مرتفعة جدًا؛ تأكد من وحدة القياس (dS/m وليس µS/cm أو ppm)."] : [],
    engineVersion: ENGINE_VERSION,
    extra: { class: cls },
  };
}

// ------------------------------------------------------------------ soil
export type SoilType = "sand" | "loam" | "clay";
export const soilLabels: Record<SoilType, string> = {
  sand: "رملية",
  loam: "متوسطة القوام",
  clay: "طينية / ضعيفة النفاذية حسب الوصف",
};
export const soilRules: Rule[] = [
  { id: "layer1", label: "سمك الطبقة الأولى (سم)", gt: 0, max: 1000 },
  { id: "layer2", label: "سمك الطبقة الثانية (سم)", gt: 0, max: 1000 },
];

export interface SoilLayer { type: SoilType; label: string; thicknessCm: number; sharePct: number; fromCm: number; toCm: number }

export function calcSoil(raw: RawValues & { type1?: string; type2?: string; soilNote?: string }): CalcOutcome {
  const v = validate(raw, soilRules);
  const errors: Record<string, string> = v.ok ? {} : { ...v.errors };
  const isType = (t: unknown): t is SoilType => t === "sand" || t === "loam" || t === "clay";
  if (!isType(raw.type1)) errors.type1 = "اختر وصف الطبقة الأولى.";
  if (!isType(raw.type2)) errors.type2 = "اختر وصف الطبقة الثانية.";
  if (typeof raw.soilNote === "string" && raw.soilNote.length > 300) errors.soilNote = "الملاحظات طويلة (الحد 300 حرف).";
  if (!v.ok || Object.keys(errors).length) return { ok: false, errors };
  const a = v.n.layer1, b = v.n.layer2, total = a + b;
  const t1 = raw.type1 as SoilType, t2 = raw.type2 as SoilType;
  const layers: SoilLayer[] = [
    { type: t1, label: soilLabels[t1], thicknessCm: a, sharePct: (a / total) * 100, fromCm: 0, toCm: a },
    { type: t2, label: soilLabels[t2], thicknessCm: b, sharePct: (b / total) * 100, fromCm: a, toCm: total },
  ];
  return {
    ok: true,
    metrics: [{ id: "total", label: "السمك الكلي المُدخل", value: total, unit: "سم", primary: true }],
    note: "رسم تخطيطي: ارتفاع كل طبقة متناسب مع سمكها (بحد أدنى للقراءة). لا يمثل نفاذية ولا منسوب مياه جوفية.",
    formula: ["نسبة الطبقة = سمك الطبقة ÷ مجموع السُّمك × 100"],
    assumptions: ["الوصف النصي من المستخدم وليس تحليلًا معمليًا", "طبقتان فقط في هذه النسخة"],
    source: "رسم توضيحي؛ لا معادلة علمية. التوصيف الفعلي يتطلب جسات واختبارات حقلية ومعملية.",
    confidence: "assumed",
    warnings: [],
    engineVersion: ENGINE_VERSION,
    extra: { layers, note: typeof raw.soilNote === "string" ? raw.soilNote.trim() : "" },
  };
}

// ------------------------------------------------------------- sugar beet
export const beetSeedRules: Rule[] = [
  { id: "beetSeedArea", label: "مساحة الأرض (فدان)", gt: 0, max: 100000 },
  { id: "beetTarget", label: "عدد النباتات المستهدف بالفدان", gt: 0, max: 1000000 },
  { id: "beetEstablishment", label: "نسبة التأسيس المتوقعة (%)", gt: 0, max: 100 },
];

export function calcBeetSeed(raw: RawValues): CalcOutcome {
  const v = validate(raw, beetSeedRules);
  if (!v.ok) return v;
  const { beetSeedArea: a, beetTarget: n, beetEstablishment: e } = v.n;
  const plants = a * n;
  const seeds = Math.ceil(plants / (e / 100) - 1e-9);
  return {
    ok: true,
    metrics: [
      { id: "plants", label: "النباتات المستهدفة", value: plants, decimals: 0 },
      { id: "est", label: "نسبة التأسيس", value: e, unit: "%" },
      { id: "seeds", label: "عدد البذور الحسابي", value: seeds, decimals: 0, primary: true },
    ],
    note: "الناتج عدد بذور وليس وزنًا بالكيلوجرام ولا عدد وحدات تجارية؛ راجع بيانات الشركة المنتجة.",
    formula: ["عدد البذور = ⌈ المساحة × النباتات المستهدفة بالفدان ÷ (نسبة التأسيس ÷ 100) ⌉"],
    assumptions: ["نسبة التأسيس يدخلها المستخدم حسب جودة التقاوي وظروف الزراعة", "لا تحويل إلى كجم دون وزن البذرة"],
    source: ARITH_SOURCE,
    confidence: "arithmetic",
    warnings: [],
    engineVersion: ENGINE_VERSION,
  };
}

export const beetDensityRules: Rule[] = [
  { id: "beetRow", label: "المسافة بين السطور (سم)", gt: 0, max: 1000 },
  { id: "beetPlant", label: "المسافة بين النباتات داخل السطر (سم)", gt: 0, max: 1000 },
  { id: "beetService", label: "نسبة الطرق والخدمات (%)", min: 0, lt: 90 },
  { id: "beetDensityArea", label: "مساحة الأرض (فدان)", gt: 0, max: 100000 },
];

export function calcBeetDensity(raw: RawValues): CalcOutcome {
  const v = validate(raw, beetDensityRules);
  if (!v.ok) return v;
  const { beetRow: r, beetPlant: p, beetService: s, beetDensityArea: a } = v.n;
  const plantArea = (r / 100) * (p / 100);
  const netPerFeddan = FEDDAN_M2 * (1 - s / 100);
  const perFeddan = netPerFeddan / plantArea;
  const net = a * netPerFeddan;
  const total = floorTol(net / plantArea);
  return {
    ok: true,
    metrics: [
      { id: "perFeddan", label: "الكثافة النظرية / فدان", value: floorTol(perFeddan), unit: "نبات", decimals: 0, primary: true },
      { id: "net", label: "المساحة الصافية", value: net, unit: "م²" },
      { id: "total", label: "إجمالي النباتات النظري", value: total, decimals: 0 },
    ],
    note: `مساحة النبات النظرية: ${plantArea} م². النتيجة لا تخصم الجور الغائبة أو النباتات الضعيفة.`,
    formula: [
      "مساحة النبات (م²) = (مسافة السطور ÷ 100) × (مسافة النبات ÷ 100)",
      "الكثافة / فدان = 4200 × (1 − الخدمات ÷ 100) ÷ مساحة النبات",
    ],
    assumptions: ["الفدان المصري = 4200 م²", "توزيع شبكي منتظم", "لا خصم للغياب أو ضعف الإنبات"],
    source: ARITH_SOURCE,
    confidence: "arithmetic",
    warnings: [],
    engineVersion: ENGINE_VERSION,
  };
}

export const beetYieldRules: Rule[] = [
  { id: "beetPlants", label: "عدد النباتات القائمة بالفدان", gt: 0, max: 1000000 },
  { id: "beetRootWeight", label: "متوسط وزن الجذر (كجم)", gt: 0, max: 20 },
  { id: "beetYieldArea", label: "المساحة (فدان)", gt: 0, max: 100000 },
];

export function calcBeetYield(raw: RawValues): CalcOutcome {
  const v = validate(raw, beetYieldRules);
  if (!v.ok) return v;
  const { beetPlants: n, beetRootWeight: w, beetYieldArea: a } = v.n;
  const perFeddan = (n * w) / 1000;
  return {
    ok: true,
    metrics: [
      { id: "perFeddan", label: "إنتاجية الفدان التقديرية", value: perFeddan, unit: "طن", primary: true },
      { id: "total", label: "إنتاج المساحة كلها", value: perFeddan * a, unit: "طن" },
      { id: "w", label: "متوسط وزن الجذر", value: w, unit: "كجم" },
    ],
    note: "تقدير مبسط لا يتنبأ بالإنتاج الفعلي ولا بنسبة السكر والشوائب والفاقد والكمية المقبولة بالمصنع.",
    formula: ["الإنتاجية (طن/فدان) = عدد النباتات القائمة × متوسط وزن الجذر (كجم) ÷ 1000"],
    assumptions: ["متوسط وزن الجذر يمثل الحقل كله", "لا خصم للشوائب أو الفاقد"],
    source: ARITH_SOURCE + " (التقدير بالعينات الحقلية مخطط له في المرحلة الثالثة).",
    confidence: "arithmetic",
    warnings: [],
    engineVersion: ENGINE_VERSION,
  };
}

export const beetProfitRules: Rule[] = [
  { id: "beetProfitArea", label: "المساحة (فدان)", gt: 0, max: 100000 },
  { id: "beetTons", label: "إنتاجية الفدان (طن)", min: 0, max: 1000 },
  { id: "beetPrice", label: "سعر بيع الطن (جنيه)", min: 0 },
  { id: "beetCost", label: "إجمالي تكلفة الفدان (جنيه)", min: 0 },
];

export function calcBeetProfit(raw: RawValues): CalcOutcome {
  const v = validate(raw, beetProfitRules);
  if (!v.ok) return v;
  const { beetProfitArea: a, beetTons: t, beetPrice: p, beetCost: c } = v.n;
  const revenue = a * t * p;
  const cost = a * c;
  const net = revenue - cost;
  const metrics = [
    { id: "revenue", label: "إجمالي الإيرادات", value: revenue, unit: "جنيه" },
    { id: "cost", label: "إجمالي التكاليف", value: cost, unit: "جنيه" },
    { id: "net", label: "صافي العائد", value: net, unit: "جنيه", primary: true },
    { id: "netPerFeddan", label: "صافي العائد / فدان", value: net / a, unit: "جنيه" },
  ];
  if (t > 0) metrics.push({ id: "bePrice", label: "سعر التعادل للطن", value: c / t, unit: "جنيه" });
  if (p > 0) metrics.push({ id: "beYield", label: "إنتاجية التعادل عند هذا السعر", value: c / p, unit: "طن/فدان" });
  const warnings: string[] = [];
  if (net < 0) warnings.push("صافي العائد سالب بالبيانات المدخلة.");
  if (t === 0) warnings.push("الإنتاجية = 0 فلا يمكن حساب سعر التعادل.");
  if (p === 0) warnings.push("السعر = 0 فلا يمكن حساب إنتاجية التعادل.");
  return {
    ok: true,
    metrics,
    note: "الحساب يعتمد كليًا على الأسعار والتكاليف التي أدخلتها، ولا يفترض سعرًا سوقيًا أو شروط مصنع أو خصومات.",
    formula: [
      "الإيرادات = المساحة × الإنتاجية (طن/فدان) × السعر (جنيه/طن)",
      "التكاليف = المساحة × تكلفة الفدان",
      "الصافي = الإيرادات − التكاليف",
      "سعر التعادل = تكلفة الفدان ÷ الإنتاجية ؛ إنتاجية التعادل = تكلفة الفدان ÷ السعر",
    ],
    assumptions: ["كل القيم من المستخدم", "لا خصومات (شوائب/سكر/نقل) ما لم تُدرج في السعر أو التكلفة"],
    source: "حساب مالي مباشر؛ مدخلات المستخدم فقط.",
    confidence: "arithmetic",
    warnings,
    engineVersion: ENGINE_VERSION,
  };
}

export const TOOL_COMPUTE: Record<string, (raw: any) => CalcOutcome> = {
  palms: calcPalms,
  irrigation: calcIrrigation,
  salinity: calcSalinity,
  soil: calcSoil,
  beetSeed: calcBeetSeed,
  beetDensity: calcBeetDensity,
  beetYield: calcBeetYield,
  beetProfit: calcBeetProfit,
};
