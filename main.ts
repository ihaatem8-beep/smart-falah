import { ENGINE_VERSION, TOOL_COMPUTE, formatNumber, type CalcOutcome, type CalcSuccess, type Metric, type SoilLayer } from "../engine";

const TITLES: Record<string, [string, string]> = {
  palms: ["🌴 حاسبة عدد النخيل", "قدّر عدد الأشجار المتوقع من أبعاد الأرض ومسافات الزراعة."],
  irrigation: ["💧 حاسبة تصرف الري", "احسب التصرف الاسمي للنقاطات وحجم المياه خلال ساعات التشغيل."],
  salinity: ["🧪 مؤشر ملوحة المياه", "قراءة توعوية مبدئية لقيمة التوصيل الكهربائي ECw."],
  soil: ["🪨 مستكشف قطاع التربة", "أنشئ رسمًا تخطيطيًا لطبقات التربة بناءً على وصفك."],
  beetSeed: ["🌾 حاسبة تقاوي البنجر", "قدّر عدد البذور الحسابي وفق عدد النباتات المستهدف ونسبة التأسيس."],
  beetDensity: ["📏 حاسبة الكثافة النباتية للبنجر", "احسب الكثافة النظرية من مسافات الزراعة والمساحة."],
  beetYield: ["⚖️ حاسبة إنتاجية البنجر", "قدّر وزن المحصول من عدد النباتات ومتوسط وزن الجذر."],
  beetProfit: ["💰 حاسبة اقتصاديات البنجر", "احسب الإيرادات وصافي العائد بناءً على بياناتك الفعلية."],
};
const CONFIDENCE_LABEL = { reference: "مرجعي (من مصدر منشور)", arithmetic: "حساب مباشر", assumed: "وصفي / مفترض" } as const;
const HASH_PREFIX = "#tool-";

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/* ---------------------------------------------------------- tool switching */
function activateTool(id: string, opts: { scroll: boolean; updateHash: boolean }): void {
  if (!TITLES[id] || !document.getElementById(id)) return;
  $$(".tool-card").forEach((b) => {
    const on = b.dataset.tool === id;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $$(".tool-pane").forEach((p) => p.classList.toggle("active", p.id === id));
  $("#panelTitle")!.textContent = TITLES[id][0];
  $("#panelDesc")!.textContent = TITLES[id][1];
  document.title = `${TITLES[id][0].replace(/^\S+\s/, "")} | SMART FALAH`;
  if (opts.updateHash) history.replaceState(null, "", `${location.pathname}${location.search}${HASH_PREFIX}${id}`);
  if (opts.scroll) {
    const panel = $("#panel")!;
    const top = panel.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.45 || top < 0) panel.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
    $("#panelTitle")!.focus({ preventScroll: true });
  }
}

/* ------------------------------------------------------------------ errors */
function errEl(input: HTMLElement): HTMLElement {
  const id = `err-${input.id}`;
  let e = document.getElementById(id);
  if (!e) {
    e = el("p", "err");
    e.id = id;
    e.hidden = true;
    input.closest(".field")!.appendChild(e);
  }
  return e;
}
function clearErrors(form: HTMLFormElement): void {
  $$("input,select", form).forEach((i) => {
    i.removeAttribute("aria-invalid");
    i.removeAttribute("aria-describedby");
    const e = document.getElementById(`err-${i.id}`);
    if (e) { e.hidden = true; e.textContent = ""; }
  });
}
function showErrors(form: HTMLFormElement, errors: Record<string, string>): void {
  clearErrors(form);
  let first: HTMLElement | null = null;
  for (const [id, msg] of Object.entries(errors)) {
    const input = document.getElementById(id);
    if (!input) continue;
    const e = errEl(input);
    e.textContent = msg;
    e.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", e.id);
    first ??= input;
  }
  first?.focus();
}

/* ----------------------------------------------------------------- results */
function metricNode(m: Metric): HTMLElement {
  const box = el("div", m.primary ? "metric primary" : "metric");
  box.append(el("span", undefined, m.label));
  const strong = el("strong", undefined, formatNumber(m.value, m.decimals ?? 2));
  if (m.unit) strong.append(el("small", undefined, m.unit));
  box.append(strong);
  return box;
}
function whyNode(r: CalcSuccess): HTMLElement {
  const d = el("details", "why");
  d.append(el("summary", undefined, "المعادلة والافتراضات والمصدر والحدود"));
  const block = (title: string, items: string[]) => {
    d.append(el("h4", undefined, title));
    const ul = el("ul");
    items.forEach((t) => ul.append(el("li", undefined, t)));
    d.append(ul);
  };
  block("المعادلة", r.formula);
  block("الافتراضات", r.assumptions);
  d.append(el("h4", undefined, "المصدر"));
  d.append(el("p", "src", r.source));
  const conf = el("p", "src");
  conf.append("مستوى الثقة: ", Object.assign(el("span", "badge"), { textContent: CONFIDENCE_LABEL[r.confidence] }), ` · إصدار المحرك ${r.engineVersion}`);
  d.append(conf);
  return d;
}
function renderResult(box: HTMLElement, r: CalcSuccess): void {
  box.replaceChildren();
  const grid = el("div", "result-grid");
  r.metrics.forEach((m) => grid.append(metricNode(m)));
  box.append(grid, el("p", "note", r.note));
  if (r.warnings.length) {
    const ul = el("ul", "warns");
    r.warnings.forEach((w) => { const li = el("li"); li.append(el("b", undefined, "تنبيه: "), w); ul.append(li); });
    box.append(ul);
  }
  box.append(whyNode(r));
  box.classList.add("show");
}
function renderSoil(box: HTMLElement, r: CalcSuccess): void {
  const { layers, note } = r.extra as { layers: SoilLayer[]; note: string };
  box.replaceChildren();
  const total = layers[layers.length - 1].toCm;
  box.append(el("strong", undefined, `قطاع تربة تخطيطي — السمك المُدخل ${formatNumber(total)} سم`));
  const wrap = el("div", "soil-wrap");
  const ruler = el("div", "soil-ruler");
  ruler.append(el("span", undefined, "0 سم"), el("span", undefined, `${formatNumber(total)} سم`));
  const col = el("div", "soil-column");
  col.setAttribute("role", "img");
  col.setAttribute("aria-label", layers.map((l) => `${l.label} من ${formatNumber(l.fromCm)} إلى ${formatNumber(l.toCm)} سم`).join("، ثم "));
  layers.forEach((l) => {
    const d = el("div", `layer ${l.type}`);
    d.style.setProperty("flex-grow", String(l.thicknessCm)); // CSSOM is allowed by CSP (unlike style attributes)
    d.append(el("span", undefined, l.label), el("b", undefined, `${formatNumber(l.fromCm)}–${formatNumber(l.toCm)} سم (${formatNumber(l.sharePct, 0)}%)`));
    col.append(d);
  });
  wrap.append(col, ruler);
  box.append(wrap);
  if (note) box.append(el("p", "muted-p", `ملاحظاتك: ${note}`));
  box.append(el("p", "soil-caption", r.note));
  box.append(whyNode(r));
}

function collect(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {};
  $$("input,select", form).forEach((i) => { out[(i as HTMLInputElement).name || i.id] = (i as HTMLInputElement).value; });
  return out;
}

function handleSubmit(form: HTMLFormElement): void {
  const id = form.dataset.tool!;
  const compute = TOOL_COMPUTE[id];
  const resultBox = document.getElementById(`${id}Result`)!;
  const outcome: CalcOutcome = compute(collect(form));
  if (!outcome.ok) {
    if (id !== "soil") resultBox.classList.remove("show");
    showErrors(form, outcome.errors);
    return;
  }
  clearErrors(form);
  if (id === "soil") renderSoil(resultBox, outcome);
  else renderResult(resultBox, outcome);
  const rect = resultBox.getBoundingClientRect();
  if (rect.bottom > window.innerHeight || rect.top < 0) resultBox.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "nearest" });
}

function resetForm(form: HTMLFormElement): void {
  clearErrors(form);
  const id = form.dataset.tool!;
  const box = document.getElementById(`${id}Result`)!;
  if (id === "soil") {
    box.replaceChildren(el("strong", undefined, "قطاع توضيحي"), el("p", "muted-p", "أدخل بياناتك واضغط «اعرض قطاع التربة»."));
  } else {
    box.classList.remove("show");
    box.replaceChildren();
  }
}

/* -------------------------------------------------------------------- init */
function init(): void {
  $("#year")!.textContent = String(new Date().getFullYear());
  $("#version")!.textContent = ENGINE_VERSION;

  $$(".tool-card").forEach((b) => b.addEventListener("click", () => activateTool(b.dataset.tool!, { scroll: true, updateHash: true })));
  $$("form.tool-pane").forEach((f) => {
    const form = f as HTMLFormElement;
    form.addEventListener("submit", (e) => { e.preventDefault(); handleSubmit(form); });
    form.addEventListener("reset", () => queueMicrotask(() => resetForm(form)));
    form.addEventListener("input", (e) => {
      const t = e.target as HTMLElement;
      if (t.getAttribute("aria-invalid")) {
        t.removeAttribute("aria-invalid");
        const er = document.getElementById(`err-${t.id}`);
        if (er) { er.hidden = true; er.textContent = ""; }
      }
    });
  });

  const fromHash = () => {
    if (location.hash.startsWith(HASH_PREFIX)) activateTool(location.hash.slice(HASH_PREFIX.length), { scroll: true, updateHash: false });
  };
  window.addEventListener("hashchange", fromHash);
  fromHash();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
