// Simulador de puntos de la tarjeta de especialista: reparto, estadísticas de SL de las armas y bonos.
// Las tablas son las de nosapki.com (simulators/specialists_points), resumidas por tramos.
import { el, fmt } from "./bazar.js";

const MAX_POINTS = 120;
const MAX_JOB = 99;
// Por mejora de la tarjeta (+0 a +20): puntos que da y hasta cuánto deja subir el juego cada estadística. Aquí se pueden poner más.
const UPGRADE_POINTS = [0, 5, 10, 15, 20, 28, 36, 46, 56, 68, 80, 95, 110, 128, 148, 173, 188, 203, 218, 233, 249];
const maxStat = (plus) => Math.min(MAX_POINTS, Math.max(100, 100 + (plus - 15) * 5));

// cost y value: [desde qué punto, cuánto cuesta o suma cada uno]. bonuses: nombre y [desde qué punto, total del bono].
// shell: lo más que da una concha. Los iconos son los cuatro primeros de datos/perfeccion.png.
export const STATS = [
  {
    name: "Ataque", shell: 19, shellName: "Aumento de la estadística de los daños SL",
    cost: [[1, 1], [11, 2], [20, 3], [40, 4], [60, 5], [80, 6], [91, 7], [98, 8], [99, 9], [100, 10], [101, 3], [106, 4], [120, 5]],
    value: [[1, 5], [11, 6], [21, 7], [31, 8], [41, 9], [51, 10], [61, 11], [71, 13], [81, 14], [91, 15], [95, 16], [96, 17], [98, 20], [101, 15], [111, 20]],
    bonuses: [
      ["Poder de ataque", [[1, 5], [30, 10], [70, 15], [100, 20], [110, 30], [120, 40]]],
      ["Índice de exactitud", [[10, 10], [30, 20], [60, 35], [70, 50], [100, 70], [110, 90], [120, 100]]],
      ["Índice de Golpe mortal", [[20, 2], [80, 5], [100, 8], [120, 10]]],
      ["Daños de Golpe mortal", [[40, 10], [90, 30], [100, 50], [110, 80], [120, 90]]],
      ["HP/MP", [[50, 200], [100, 400], [115, 600]]],
    ],
  },
  {
    name: "Defensa", shell: 21, shellName: "Aumento de la estadística de la defensa SL",
    cost: [[1, 1], [11, 2], [30, 3], [41, 4], [61, 5], [76, 6], [85, 7], [95, 8], [100, 10], [101, 3], [106, 4], [120, 5]],
    value: [[1, 1], [11, 2], [21, 3], [31, 4], [41, 5], [51, 6], [61, 7], [71, 8], [81, 9], [91, 10], [106, 12], [111, 14], [116, 15], [120, 20]],
    bonuses: [
      ["Esquivar a corta/larga distancia", [[10, 5], [50, 10], [80, 20], [100, 40], [110, 50]]],
      ["Disminución de Golpe mortal", [[20, 2], [40, 4], [70, 7], [80, 10], [110, 14], [120, 16]]],
      ["Mejora de la disminución de daños a corta/larga distancia y mágicos", [[20, 1], [40, 2], [75, 3], [90, 4], [100, 5]]],
      ["HP", [[30, 100], [60, 300], [95, 600], [115, 1000]]],
      ["Resistencia a agua, fuego, luz y tinieblas", [[75, 2], [90, 5], [100, 10], [120, 15]]],
    ],
  },
  {
    name: "Elemento", shell: 19, shellName: "Aumento de la estadística del poder SL",
    cost: [[1, 1], [21, 2], [31, 3], [41, 4], [51, 5], [71, 6], [81, 7], [101, 3], [106, 4], [120, 5]],
    value: [[1, 1], [51, 2]],
    bonuses: [
      ["Elemento", [[1, 2], [30, 4], [60, 6], [90, 8], [100, 10], [110, 12], [120, 14]]],
      ["MP", [[10, 100], [40, 200], [70, 300], [100, 500], [115, 700]]],
      ["Disminución de daños mágicos", [[20, 5], [50, 10], [80, 15], [100, 20], [110, 25]]],
      ["Resistencia a agua, fuego, luz y tinieblas", [[30, 2], [60, 5], [90, 9], [100, 15], [120, 20]]],
    ],
  },
  {
    name: "HP/MP", shell: 19, shellName: "Aumento de la estadística de la energía SL",
    cost: [[1, 1], [11, 2], [31, 3], [51, 4], [61, 5], [71, 6], [81, 7], [91, 8], [101, 3], [106, 4], [120, 5]],
    value: [[1, 1], [51, 2]],
    bonuses: [
      ["Poder de ataque", [[5, 5], [10, 10], [15, 15], [20, 20], [25, 25], [30, 30], [35, 35], [40, 40], [45, 50], [50, 60], [55, 70], [60, 80], [65, 90], [70, 100], [75, 115], [80, 130], [85, 145], [90, 160], [95, 180], [100, 200], [110, 230]]],
      ["Todas las defensas", [[20, 10], [40, 25], [70, 45], [90, 70], [100, 100], [115, 135]]],
      ["Todas las resistencias", [[50, 2], [100, 5], [120, 7]]],
      ["Disminución de la probabilidad de recibir un Golpe mortal", [[85, 1], [86, 2], [87, 3], [88, 4], [100, 5], [120, 7]]],
      ["Esquivar ataques a corta/larga distancia", [[91, 2], [92, 4], [93, 6], [94, 8], [95, 10], [96, 12], [97, 14], [98, 16], [99, 18], [100, 20], [110, 24]]],
    ],
  },
];
const MAX_PERFECTION = 54; // lo más que llega una estadística con la tarjeta entera perfeccionada
// Lo que da cada punto de perfección. El de HP/MP son 100 justos, sin los porcentajes de la clase: por eso no se suma a su valor, que va en otra medida.
const PERFECTION_VALUE = [10, 10, 1, 100];
const HP_STAT = 3;
const TOTAL_SHELL = 13; // lo más que da «Aumento de la estadística total de SL»
const SOURCES = [["main", "Arma principal"], ["second", "Arma secundaria"]];

// Lo último que se ha alcanzado de una lista por tramos.
const reached = (steps, points) => steps.findLast(([from]) => from <= points)?.[1] || 0;
// Lo que suma un tramo por punto, desde el primero hasta ese.
const sumTo = (steps, points) => { let sum = 0; for (let n = 1; n <= points; n++) sum += reached(steps, n); return sum; };

export const pointCost = (stat, points) => reached(STATS[stat].cost, points); // lo que cuesta ese punto
export const spentOn = (stat, points) => sumTo(STATS[stat].cost, points);
export const statValue = (stat, points) => sumTo(STATS[stat].value, points);
export const perfectionValue = (stat, points) => PERFECTION_VALUE[stat] * points;
// El valor de una estadística con la perfección ya sumada.
export const fullValue = (st, stat, total) => statValue(stat, total) + (stat === HP_STAT ? 0 : perfectionValue(stat, st.perfection[stat]));
export const bonusesOf = (stat, points) => STATS[stat].bonuses.map(([name, steps]) => ({ name, steps, value: reached(steps, points) }));
export const availablePoints = (plus, job) => UPGRADE_POINTS[plus] + Math.max(0, job - 20) * 3;

// Entre las dos armas cuenta la mejor de cada opción. La de la estadística y la total sí se suman, hasta el tope de la tarjeta (o lo repartido, si ya lo pasa).
export function effective(st, stat) {
  const best = (i) => Math.max(...SOURCES.map(([id]) => st[id][i]));
  const shells = best(stat) + best(STATS.length);
  const wanted = st.points[stat] + shells + st.other[stat];
  const total = Math.min(Math.max(maxStat(st.plus), st.points[stat]), wanted);
  return { shells, total, lost: wanted - total };
}

const emptyState = () => ({ plus: 0, job: 1, points: [0, 0, 0, 0], main: [0, 0, 0, 0, 0], second: [0, 0, 0, 0, 0], other: [0, 0, 0, 0], perfection: [0, 0, 0, 0] });
const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.trunc(Number(v)) || 0));
const KEY = "gv.puntos";
const NAMES = ["SP 1", "SP 2"];

// Lo guardado puede estar a medias o ser de otra versión: cada número se ajusta a sus límites.
export function cleanState(saved) {
  const st = emptyState();
  st.plus = clamp(saved?.plus, 0, UPGRADE_POINTS.length - 1);
  st.job = clamp(saved?.job, 1, MAX_JOB);
  const list = (name, max) => st[name].map((_, i) => clamp(saved?.[name]?.[i], 0, max(i)));
  st.points = list("points", () => MAX_POINTS);
  for (const [id] of SOURCES) st[id] = list(id, (i) => STATS[i]?.shell ?? TOTAL_SHELL);
  st.other = list("other", () => MAX_POINTS);
  st.perfection = list("perfection", () => MAX_PERFECTION);
  return st;
}

// Las dos SP. Antes se guardaba una sola, que pasa a ser la primera.
export function cleanStore(saved) {
  const list = saved?.variants || [saved];
  return { variants: NAMES.map((_, i) => cleanState(list[i])), compare: !!saved?.compare };
}

export const freePoints = (st) => availablePoints(st.plus, st.job) - st.points.reduce((sum, p, i) => sum + spentOn(i, p), 0);

// Lo que cambia de una a otra: grupos de filas [nombre, valor en la SP 1, valor en la SP 2].
export function compareRows([a, b]) {
  const pair = (name, get) => [name, get(a), get(b)];
  return [
    ["Tarjeta", [pair("Nivel de la SP", (st) => st.job), pair("Optimización", (st) => st.plus), pair("Puntos libres", freePoints)]],
    ...STATS.map((stat, i) => {
      const total = (st) => effective(st, i).total;
      return [stat.name, [
        pair("Puntos repartidos", (st) => st.points[i]), pair("Total con SL y otros", total), pair("Perfección", (st) => st.perfection[i]), pair(i === HP_STAT ? "HP/MP de la perfección" : "Valor con la perfección", (st) => (i === HP_STAT ? perfectionValue(i, st.perfection[i]) : fullValue(st, i, total(st)))), ...(i === HP_STAT ? [pair("Valor", (st) => statValue(i, total(st)))] : []),
        ...stat.bonuses.map(([name, steps]) => pair(name, (st) => reached(steps, total(st)))),
      ]];
    }),
  ].map(([group, rows]) => [group, rows.filter(([, x, y]) => x !== y)]).filter(([, rows]) => rows.length);
}

export const pane = (title, ...children) => {
  const head = el("div", { class: "op-title", text: title });
  return { head, box: el("section", { class: "op-pane" }, head, el("div", { class: "op-body" }, ...children)) };
};
export const heads = (...names) => el("tr", {}, names.map((text) => el("th", { scope: "col", text })));
const cell = (...children) => el("td", {}, ...children);
const icon = (i) => el("span", { class: "pf-icon sl-icon", role: "img", "aria-label": STATS[i].name, style: `background-position:${i * 100 / 7}% 0` });

// Todo lo que se rellena de una SP: tarjeta, reparto y armas. Avisa con changed() cada vez que cambia algo.
class SpEditor {
  constructor(st, name, changed) {
    this.st = st;
    this.name = name;
    this.changed = changed;
    this.inputs = [];
    this.left = el("b");
    this.note = el("div", { class: "small muted", role: "status" });
    this.stats = STATS.map((stat, i) => {
      const out = { cost: el("b"), spent: el("span"), shells: el("span"), total: el("b"), value: el("b", { class: "sl-value" }), perfection: el("span", { class: "sl-value" }) };
      out.minus = el("button", { type: "button", "aria-label": `${name}: quitar 1 punto de ${stat.name}`, text: "−", onclick: () => this.step(i, -1) });
      out.plus = el("button", { type: "button", "aria-label": `${name}: poner 1 punto en ${stat.name}`, text: "+", onclick: () => this.step(i, 1) });
      out.row = el("tr", {},
        el("th", { scope: "row" }, el("span", { class: "sl-name" }, icon(i), el("span", { text: stat.name }))),
        cell(el("span", { class: "sl-step" }, out.minus, this.input("points", i, MAX_POINTS, `Puntos de ${stat.name}`), out.plus)),
        cell(out.cost), cell(out.spent), cell(out.shells), cell(out.total), cell(out.value));
      return out;
    });
    const shellRow = (i) => el("tr", {},
      el("th", { scope: "row" }, el("span", { text: STATS[i] ? STATS[i].shellName : "Aumento de la estadística total de SL (opción S)" }), el("span", { class: "muted small", text: ` máx. ${STATS[i]?.shell ?? TOTAL_SHELL}` })),
      SOURCES.map(([id, label]) => cell(this.input(id, i, STATS[i]?.shell ?? TOTAL_SHELL, `${label}: ${STATS[i] ? STATS[i].shellName : "Aumento de la estadística total de SL"}`))));

    this.copy = el("button", { type: "button" });
    this.main = pane("",
      el("div", { class: "sl-card" },
        el("label", {}, "Nivel de la SP ", this.input("job", null, MAX_JOB, "Nivel de la SP", 1)),
        el("label", {}, "Optimización + ", this.input("plus", null, UPGRADE_POINTS.length - 1, "Optimización de la SP")),
        el("span", { class: "sl-left", title: "Puntos que te quedan / puntos que da la tarjeta" }, this.left, " puntos")),
      el("div", { class: "sl-scroll" }, el("table", { class: "sl-table sl-stats" },
        el("thead", {}, heads("Estadística", "Puntos", "Subir 1 cuesta", "Gastados", "SL y otros", "Total", "Valor")),
        el("tbody", {}, this.stats.map((x) => x.row)))),
      el("div", { class: "sl-others" }, el("b", { text: "Perfección" }),
        STATS.map((stat, i) => el("label", { title: `Perfección de ${stat.name}` }, icon(i), this.input("perfection", i, MAX_PERFECTION, `Perfección de ${stat.name}`), this.stats[i].perfection))),
      el("div", { class: "muted small", text: "Los números entre paréntesis de la tarjeta. Ya están sumados en «Valor», menos los de HP/MP, que van aparte." }),
      this.note,
      el("div", { class: "row" },
        el("button", { type: "button", text: "Quitar los puntos", onclick: () => { this.st.points.fill(0); this.refill(); } }),
        el("button", { type: "button", text: "Empezar de cero", onclick: () => this.load(emptyState()) }), this.copy));
    this.box = el("div", { class: "sl-top" }, this.main.box,
      pane("Estadísticas de SL de las armas",
        el("div", { class: "sl-scroll" }, el("table", { class: "sl-table" },
          el("thead", {}, heads("Opción de la concha", "Principal", "Secundaria")),
          el("tbody", {}, [...STATS, null].map((_, i) => shellRow(i))))),
        el("div", { class: "muted small", text: "De cada opción cuenta la mejor de las dos armas, no la suma." }),
        el("div", { class: "sl-others" }, el("b", { text: "Otros puntos" }),
          STATS.map((stat, i) => el("label", { title: stat.name }, icon(i), this.input("other", i, MAX_POINTS, `Otros puntos de ${stat.name}`))))).box);
  }

  // Un número del estado. Sin índice, es un valor suelto.
  input(name, i, max, label, min = 0) {
    const get = () => (i === null ? this.st[name] : this.st[name][i]);
    const box = el("input", { type: "number", min: String(min), max: String(max), step: "1", "aria-label": `${this.name}: ${label}`, oninput: () => {
      const v = clamp(box.value, min, max);
      if (i === null) this.st[name] = v;
      else this.st[name][i] = v;
      this.changed();
    } });
    const sync = () => { if (Number(box.value) !== get() || box.value === "") box.value = String(get()); };
    box.addEventListener("change", sync);
    this.inputs.push(sync);
    sync();
    return box;
  }

  step(i, by) {
    this.st.points[i] = clamp(this.st.points[i] + by, 0, MAX_POINTS);
    this.refill();
  }

  load(st) {
    this.st = structuredClone(st);
    this.refill();
  }

  refill() {
    for (const sync of this.inputs) sync();
    this.changed();
  }

  render() {
    const { st } = this;
    const max = maxStat(st.plus);
    const left = freePoints(st);
    this.left.textContent = `${left}/${availablePoints(st.plus, st.job)}`;
    this.left.className = left < 0 ? "danger-text" : "";
    const notes = [];
    STATS.forEach((stat, i) => {
      const out = this.stats[i];
      const points = st.points[i];
      const { shells, total, lost } = effective(st, i);
      const cost = points < MAX_POINTS ? pointCost(i, points + 1) : 0;
      out.cost.textContent = cost ? fmt.format(cost) : "Máximo";
      out.cost.className = cost > left ? "danger-text" : "";
      out.minus.disabled = !points;
      out.plus.disabled = !cost;
      out.spent.textContent = fmt.format(spentOn(i, points));
      out.shells.textContent = `+${shells + st.other[i]}`;
      out.total.textContent = fmt.format(total);
      out.value.textContent = `+${fmt.format(fullValue(st, i, total))}`;
      out.perfection.textContent = `+${fmt.format(perfectionValue(i, st.perfection[i]))}`;
      if (points > max) notes.push(`${stat.name}: con +${st.plus} el juego solo deja poner ${max}.`);
      if (lost) notes.push(`${stat.name}: se pierden ${lost} de las armas y otros, por el tope de la tarjeta.`);
    });
    this.note.textContent = notes.join(" ");
  }
}

// La página: una SP con su lista de bonos, o dos una al lado de la otra con la comparación debajo.
export class SpPoints {
  constructor(page) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* estropeado: se empieza de cero */ }
    const { variants, compare } = cleanStore(saved);
    this.compare = compare;
    this.editors = variants.map((st, i) => new SpEditor(st, NAMES[i], () => this.render()));
    this.editors.forEach((editor, i) => {
      editor.copy.textContent = `Copiar la ${NAMES[1 - i]} aquí`;
      editor.copy.addEventListener("click", () => editor.load(this.editors[1 - i].st));
    });
    this.tabs = [["Una SP", false], ["Comparar 2 SP", true]].map(([text, on]) => el("button", { type: "button", class: "av-tab", text, onclick: () => this.setCompare(on) }));
    this.compareBody = el("tbody");
    this.same = el("div", { class: "muted", text: "Las dos SP son iguales: cambia algo en una y aquí saldrá la diferencia." });
    this.compareTable = el("div", { class: "sl-scroll" }, el("table", { class: "sl-table sl-compare" },
      el("thead", {}, heads("", ...NAMES, `Diferencia (${NAMES[1]} − ${NAMES[0]})`)), this.compareBody));
    this.comparePane = pane("Comparación", this.same, this.compareTable).box;
    this.bonusBox = el("div", { class: "sl-bonuses" });
    this.bonusPane = pane("Bonos", el("div", { class: "muted small", text: "Lista entera: a la izquierda, el total de puntos que pide cada tramo; en verde, los que ya tienes. Cada tramo sustituye al anterior." }), this.bonusBox).box;
    this.pair = el("div", { class: "sl-pair" }, this.editors.map((editor) => editor.box));
    page.append(el("div", { class: "av-head" }, el("b", { text: "⚒ Puntos de SP" })),
      el("div", { class: "av-tabs", role: "group", "aria-label": "Una SP o dos" }, this.tabs), this.pair, this.comparePane, this.bonusPane);
    this.render();
  }

  // La primera vez, la SP 2 empieza como copia de la 1 para cambiar solo lo que interese.
  setCompare(on) {
    const [first, second] = this.editors;
    this.compare = on;
    if (on && JSON.stringify(second.st) === JSON.stringify(emptyState())) second.load(first.st);
    else this.render();
  }

  render() {
    const { compare, editors } = this;
    this.tabs.forEach((tab, i) => {
      tab.classList.toggle("on", compare === !!i);
      tab.setAttribute("aria-pressed", String(compare === !!i));
    });
    this.pair.classList.toggle("two", compare);
    editors[1].box.classList.toggle("hidden", !compare);
    this.comparePane.classList.toggle("hidden", !compare);
    this.bonusPane.classList.toggle("hidden", compare);
    for (const editor of editors) {
      editor.main.head.textContent = compare ? editor.name : "Reparto de puntos";
      editor.copy.classList.toggle("hidden", !compare);
      editor.render();
    }
    if (compare) this.renderCompare();
    else this.renderBonuses(editors[0].st);
    localStorage.setItem(KEY, JSON.stringify({ variants: editors.map(({ st }) => st), compare }));
  }

  renderCompare() {
    const groups = compareRows(this.editors.map(({ st }) => st));
    this.same.classList.toggle("hidden", !!groups.length);
    this.compareTable.classList.toggle("hidden", !groups.length);
    this.compareBody.replaceChildren(...groups.flatMap(([group, rows]) => [
      el("tr", { class: "sl-compare-group" }, el("th", { colspan: "4", scope: "colgroup", text: group })),
      ...rows.map(([name, a, b]) => el("tr", {}, el("th", { scope: "row", text: name }),
        el("td", { text: fmt.format(a) }), el("td", { text: fmt.format(b) }),
        el("td", { class: b > a ? "sl-more" : "sl-less", text: `${b > a ? "+" : "−"}${fmt.format(Math.abs(b - a))}` }))),
    ]));
  }

  renderBonuses(st) {
    this.bonusBox.replaceChildren(...STATS.map((stat, i) => {
      const { total } = effective(st, i);
      return el("section", { class: "sl-group" }, el("h3", { text: `${stat.name}: ${total}` }),
        bonusesOf(i, total).map(({ name, steps, value }) => el("div", { class: `sl-bonus${value ? "" : " off"}` },
          el("div", { class: "sl-bonus-name" }, el("span", { text: name }), el("b", { text: value ? `+${fmt.format(value)}` : "—" })),
          el("div", { class: "sl-steps" }, steps.map(([from, v]) => el("span", { class: from <= total ? "on" : "", title: `Con ${from} puntos: +${fmt.format(v)}` },
            el("i", { text: String(from) }), ` +${fmt.format(v)}`))))));
    }));
  }
}
