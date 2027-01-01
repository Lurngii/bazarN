// Opciones de las hadas mejoradas: la que sale en cada nivel, la tabla con todas y el encantamiento con transductores.
// Reglas, opciones y mínimos y máximos: guía del foro oficial («L'amélioration des fées»). Los valores de cada letra son los de nostar.fr.
// El juego no publica qué probabilidad tiene cada letra ni cada opción: las letras parten del reparto orientativo de Nostar y se pueden cambiar.

import { el, fmt } from "./bazar.js";

const GOLD = 1046;
const CRYSTAL = 2689;
const CONVERTER = 13201;
const LOCK = 13252;
const SCROLL = 13253;
const UNDO = 9994;
const HAMMER = 13218;
const ENCHANT = [[GOLD, 10000], [CRYSTAL, 2], [CONVERTER, 1]];
// Los objetos de encantar y los de deshacer mejoras, con cuántos hacen falta cada vez.
const ENCHANT_ITEMS = [[CRYSTAL, 2], [CONVERTER, 1], [SCROLL, 1], [LOCK, 1]];
const UNDO_ITEMS = [[UNDO, 1], [HAMMER, 1]];
export const EXTRAS = [...ENCHANT_ITEMS, ...UNDO_ITEMS];
const NEEDS = { [CRYSTAL]: "2 por encantamiento", [CONVERTER]: "1 por encantamiento", [SCROLL]: "1 por encantamiento, si se usa", [LOCK]: "Uno por hada" };
const MAX_ENCHANTS = 100000;

const RANKS = ["S", "A", "B", "C", "c"]; // c: la C más baja, que en el juego sale de otro color
const LIMITS = { S: 2, A: 2, B: 2 };
const COLORS = { S: "#cc9aff", A: "#ccff99", B: "#99ff66", C: "#ffff00", c: "#ffcc00" };
const letter = (rank) => rank.toUpperCase();
const TIERS = ["+1 a +3", "+4 a +6", "+7 a +9"];
const tierOf = (level) => Math.floor((level - 1) / 3); // de qué grupo es la opción que se gana al llegar a ese nivel

const pct = (n) => `${n.toLocaleString("es", { maximumFractionDigits: n < 1 ? 2 : 1 })} %`;
// En los datos, # es el sitio del valor.
const valueText = (effect, value) => effect.n.replace("#", typeof value === "number" ? fmt.format(value) : value);
export const effectText = (effects, { id, rank, value }) => `${letter(rank)}-${valueText(effects[id], value)}`;

// Probabilidad (%) de cada letra con lo elegido: el evento sube S, A y B y lo que falta hasta 100 es C. Si se pasan de 100, mandan las más altas.
export function rankWeights(ranks, low, boost = 1) {
  const weights = {};
  let rest = 100;
  for (const r of ["S", "A", "B"]) {
    weights[r] = Math.min(rest, ranks[r] * boost);
    rest -= weights[r];
  }
  return { ...weights, C: rest * (1 - low), c: rest * low };
}

// De S, A y B caben dos como mucho. Lo de una completa pasa a la C y no a las demás: si no, con A y B llenas saldrían S a la fuerza.
const openRanks = (weights, counts) => {
  const full = (r) => (counts[r] || 0) >= (LIMITS[r] ?? Infinity);
  const spare = RANKS.filter(full).reduce((n, r) => n + weights[r], 0);
  return RANKS.filter((r) => !full(r)).map((r) => [r, (weights[r] + (r === "C" ? spare : 0)) / 100]).filter(([, p]) => p > 0);
};

function drawRank(weights, counts, random) {
  let left = random();
  const open = openRanks(weights, counts);
  const [rank] = open.find(([, p]) => (left -= p) < 0) || open.at(-1);
  counts[rank] = (counts[rank] || 0) + 1;
  return rank;
}

const drawValue = (effect, rank, random) => {
  const [min, max] = effect.r[rank];
  return min + Math.floor(random() * (max - min + 1));
};

const countRanks = (list) => list.reduce((n, { rank }) => ({ ...n, [rank]: (n[rank] || 0) + 1 }), {});

// Las opciones que aún pueden salir en un nivel: las de su grupo que el hada no tenga.
export const freeEffects = (effects, list, level) => effects.map((e, id) => ({ ...e, id })).filter((e) => e.t === tierOf(level) && !list.some((x) => x.id === e.id));

// Una opción puesta a mano. Los valores de cada letra son los vistos por jugadores, así que solo se obliga a respetar los del juego;
// fit: además, llevar el valor a los de esa letra (al cambiar de opción o de letra).
export function manualEffect(effects, id, grade, value, fit) {
  const { min, max } = effects[id];
  const [low, high] = fit ? gradeRange(effects[id], grade) : [min, max];
  const amount = Math.min(high, Math.max(low, Math.round(value) || 0));
  return { id, rank: grade === "C" && amount < effects[id].r.C[0] ? "c" : grade, value: amount };
}

// Los valores de una letra; las dos C van juntas.
const gradeRange = ({ r }, grade) => (grade === "C" ? [r.c[0], r.C[1]] : r[grade]);

// La opción nueva al llegar a ese nivel.
export function drawEffect(effects, weights, list, level, random = Math.random) {
  const free = freeEffects(effects, list, level);
  if (!free.length) return null;
  const effect = free[Math.floor(random() * free.length)];
  const rank = drawRank(weights, countRanks(list), random);
  return { id: effect.id, rank, value: drawValue(effect, rank, random) };
}

// Un encantamiento: las opciones se quedan y cambian la letra y el valor de todas menos las guardadas (kept: sus posiciones).
export function enchant(effects, weights, list, kept, random = Math.random) {
  const counts = countRanks(list.filter((_, i) => kept.has(i)));
  return list.map((e, i) => {
    if (kept.has(i)) return e;
    const rank = drawRank(weights, counts, random);
    return { id: e.id, rank, value: drawValue(effects[e.id], rank, random) };
  });
}

// Probabilidad exacta de que un encantamiento dé alguna S nueva (any) y de que la dé en cada opción (each).
export function sOdds(weights, list, kept) {
  const start = countRanks(list.filter((_, i) => kept.has(i)));
  let states = new Map([[[start.S || 0, start.A || 0, start.B || 0].join(), 1]]);
  const each = [];
  let clean = new Map(states); // solo los casos en los que aún no ha salido ninguna S nueva
  const step = (from, skipS) => {
    const to = new Map();
    let s = 0;
    for (const [key, p] of from) {
      const [S, A, B] = key.split(",").map(Number);
      for (const [rank, share] of openRanks(weights, { S, A, B })) {
        if (rank === "S") { s += p * share; if (skipS) continue; }
        const next = [S + (rank === "S"), A + (rank === "A"), B + (rank === "B")].join();
        to.set(next, (to.get(next) || 0) + p * share);
      }
    }
    return [to, s];
  };
  list.forEach((_, i) => {
    if (kept.has(i)) { each.push(0); return; }
    const [next, s] = step(states, false);
    states = next;
    each.push(s);
    [clean] = step(clean, true);
  });
  // Si no ha podido salir en ninguna es 0 exacto: la resta dejaría un resto de redondeo.
  return { any: each.some((p) => p > 0) ? 1 - [...clean.values()].reduce((a, b) => a + b, 0) : 0, each };
}

export class Fairy {
  // Dos apartados con la misma hada: «Mejorar» usa los recuadros del simulador y «Encantar», los suyos.
  // optimizer: la ventana de optimización, de donde salen el estado, los precios y los mensajes. pane(título): un recuadro.
  constructor(optimizer, pane) {
    this.op = optimizer;
    this.tabs = el("div", { class: "av-tabs hidden", role: "group", "aria-label": "Apartados de las hadas" });
    this.main = pane("Encantar");
    this.editor = pane("Opciones de tu hada");
    this.table = pane("");
    this.side = pane("Probabilidad y coste");
    this.prices = pane("Precios");
    this.progress = optimizer.progressBox();
    this.rows = [];
  }

  get st() { return this.op.st; }

  init(data) {
    this.data = data;
    Object.assign(this.st, { tab: "up", fairy: [], fresh: 0, lock: -1, scroll: -1, goal: "any", enchants: 0, preview: null, undone: false, luck: false, luckPct: 50, ranks: { ...data.letras } });
  }

  get enchanting() { return !!this.op.sim?.fairy && this.st.tab === "enchant"; }

  // Enseña los recuadros del apartado abierto, o ninguno si no es el simulador de hadas.
  show(on) {
    this.tabs.classList.toggle("hidden", !on);
    this.table.box.classList.toggle("hidden", !on);
    for (const { box } of [this.main, this.editor, this.side, this.prices]) box.classList.toggle("hidden", !this.enchanting);
    if (!on) return;
    this.tabs.replaceChildren(...[["up", "Mejorar"], ["enchant", "Encantar"]].map(([tab, text]) =>
      el("button", { type: "button", class: `av-tab${this.st.tab === tab ? " on" : ""}`, "aria-pressed": String(this.st.tab === tab), text, onclick: () => this.go(tab) })));
    this.table.head.textContent = this.enchanting ? "Valores de sus opciones" : "Opciones que puede conseguir";
    if (this.enchanting) { this.buildSide(); this.buildEditor(); }
  }

  go(tab) {
    if (this.st.tab === tab) return;
    this.st.tab = tab;
    this.op.say("");
    this.op.layout();
    this.op.render();
    this.tabs.children[tab === "up" ? 0 : 1]?.focus(); // los botones se han rehecho
  }

  // Lo que busca «Actualizar precios» en el apartado abierto.
  priceList(needs) { return this.enchanting ? ENCHANT_ITEMS : [...needs, ...UNDO_ITEMS]; }

  weights() {
    const { st } = this;
    return rankWeights(st.ranks, this.data.minima, 1 + (st.luck ? st.luckPct : 0) / 100);
  }

  spend(v, q) { this.st.spent[v] = (this.st.spent[v] || 0) + q; }

  // Se ha llegado a ese nivel.
  add(level) {
    const { st } = this;
    const effect = drawEffect(this.data.opciones, this.weights(), st.fairy, level);
    if (effect) { st.fairy.push(effect); st.fresh++; }
    st.undone = false;
  }

  lastText() { return this.st.fairy.length ? effectText(this.data.opciones, this.st.fairy.at(-1)) : ""; }

  // Al poner el nivel a mano se quitan las opciones que sobran y se sortean las que faltan.
  reset() {
    const { st } = this;
    Object.assign(st, { fairy: st.fairy.slice(0, st.level), preview: null, undone: false });
    if (st.lock >= st.level) st.lock = -1;
    if (st.scroll >= st.level) st.scroll = -1;
    for (let level = st.fairy.length + 1; level <= st.level; level++) this.add(level);
    st.fresh = 0;
  }

  // Cambia a mano la opción de un nivel.
  edit(i, { id = this.st.fairy[i].id, grade = letter(this.st.fairy[i].rank), value = this.st.fairy[i].value }, fit) {
    const { st } = this;
    const changed = manualEffect(this.data.opciones, id, grade, value, fit);
    st.fairy = st.fairy.map((e, k) => (k === i ? changed : e));
    st.fresh = 0;
    this.done("", "");
  }

  kept() { return new Set([this.st.lock, this.st.scroll].filter((i) => i >= 0)); }

  // until: seguir hasta que salga una S nueva donde se haya elegido.
  enchant(until) {
    const { st } = this;
    const kept = this.kept();
    if (kept.size >= st.fairy.length) { this.done("No hay ninguna opción que pueda cambiar.", "warn"); return; }
    const odds = this.odds();
    if (until && !odds.p) { this.done("Con lo elegido no puede salir otra S: como mucho caben dos.", "warn"); return; }
    const hit = (list) => list.some((e, i) => e.rank === "S" && !kept.has(i) && (st.goal === "any" || e.id === Number(st.goal)));
    const weights = this.weights();
    let result = null;
    let times = 0;
    do {
      result = enchant(this.data.opciones, weights, st.fairy, kept);
      times++;
    } while (until && !hit(result) && times < MAX_ENCHANTS);
    for (const [v, q] of ENCHANT) this.spend(v, q * times);
    if (st.scroll >= 0) this.spend(SCROLL, times);
    st.enchants += times;
    st.preview = result;
    st.fresh = 0;
    const count = `${fmt.format(times)} ${times === 1 ? "transductor" : "transductores"}`;
    if (!until) this.done("Elige si te quedas con el resultado nuevo o con el de antes.", "ok");
    else if (hit(result)) this.done(`Ha salido una S con ${count}. Elige si te la quedas.`, "ok");
    else this.done(`No ha salido ninguna S con ${count}.`, "warn");
  }

  decide(accept) {
    const { st } = this;
    if (accept) st.fairy = st.preview;
    st.preview = null;
    this.done(accept ? "Te quedas con las letras nuevas." : "El hada se queda como estaba.", "ok");
  }

  // El set de restablecimiento quita la última opción, baja un nivel y suelta el bloqueo; no se puede usar dos veces seguidas.
  undo() {
    const { st } = this;
    this.spend(UNDO, 1);
    st.fairy.pop();
    st.level--;
    st.lock = -1;
    if (st.scroll >= st.level) st.scroll = -1;
    Object.assign(st, { fresh: 0, undone: true, broken: false });
    this.done(`Quitada la última opción: el hada baja a +${st.level}.`, "warn");
  }

  // El martillo deja el hada a +0, sin opciones ni bloqueo.
  hammer() {
    const { st } = this;
    this.spend(HAMMER, 1);
    Object.assign(st, { level: 0, broken: false });
    this.reset();
    this.done("El hada vuelve a +0 y pierde todas las opciones.", "warn");
  }

  done(text, tone) { this.op.say(text, tone); this.op.render(); }

  // ---- lo que se ve
  line(effect, extra) {
    return el("span", { style: `color:${COLORS[effect.rank]}`, text: `${effectText(this.data.opciones, effect)}${extra || ""}` });
  }

  // Las opciones que lleva ahora el hada. En «Encantar», con lo que se guarda y el resultado por decidir.
  box() {
    const { st, enchanting } = this;
    if (!st.fairy.length) return el("div", { class: "op-shells" }, el("div", { class: "muted small", text: enchanting ? "Solo se pueden encantar las hadas desde +1: súbela en «Mejorar» o pon su nivel aquí abajo." : "Todavía no tiene opciones: consigue una con cada nivel." }));
    const keep = (i) => {
      const value = st.lock === i ? "lock" : st.scroll === i ? "scroll" : "";
      // El bloqueo es permanente: solo lo quitan el martillo y el set de restablecimiento, y no cabe otro.
      return el("select", { disabled: !!st.preview || value === "lock", title: value === "lock" ? "Solo se quita con el martillo o con el set de restablecimiento" : null, "aria-label": `Qué hacer al encantar con ${effectText(this.data.opciones, st.fairy[i])}`, onchange: (e) => {
        if (st.scroll === i) st.scroll = -1;
        if (e.target.value === "lock") { st.lock = i; this.spend(LOCK, 1); }
        if (e.target.value === "scroll") st.scroll = i;
        if (e.target.value && st.goal === String(st.fairy[i].id)) st.goal = "any";
        this.op.render();
      } }, [["", "Cambia al encantar"], ["lock", value === "lock" ? "Bloqueada" : "Bloquear para siempre (gasta 1 Bloqueo)"], ["scroll", "Guardar esta vez (Pergamino de selección)"]].filter(([v]) => v !== "lock" || st.lock < 0 || value === "lock").map(([v, text]) => el("option", { value: v, selected: v === value, text })));
    };
    const rows = st.fairy.map((effect, i) => {
      const next = enchanting ? st.preview?.[i] : null;
      const fresh = i >= st.fairy.length - st.fresh;
      return el("div", { class: `fy-row${fresh ? " fy-new" : ""}` }, el("span", { class: "muted small", text: `+${i + 1}` }),
        el("span", { class: "grow" }, this.line(effect), fresh ? el("b", { class: "fy-tag", text: "Nueva" }) : null,
          next && next !== effect ? [" → ", this.line(next, next.value > effect.value ? " ▲" : next.value < effect.value ? " ▼" : "")] : null),
        enchanting ? keep(i) : st.lock === i ? el("span", { class: "muted small", text: "Bloqueada" }) : null);
    });
    const pending = st.preview ? "Antes elige en «Encantar» qué resultado te quedas" : "";
    return el("div", { class: "op-shells fy-box" }, rows, el("div", { class: "row op-tools" }, !enchanting
      ? [el("button", { type: "button", disabled: st.undone || !!pending, title: pending || (st.undone ? "No se puede usar dos veces seguidas: antes hay que subir un nivel" : "Gasta 1 Set de restablecimiento de Hadas"), text: "Quitar la última", onclick: () => this.undo() }),
        el("button", { type: "button", disabled: !!pending, title: pending || "Gasta 1 Martillo de restauración de Hadas", text: "Volver a +0", onclick: () => this.hammer() })]
      : st.preview ? [el("button", { type: "button", class: "primary", text: "Quedarme con lo nuevo", onclick: () => this.decide(true) }), el("button", { type: "button", text: "Dejarlo como estaba", onclick: () => this.decide(false) })]
      : [el("button", { type: "button", class: "primary", title: "Gasta 1 transductor, 2 cristales y 10.000 de oro", text: "Encantar", onclick: () => this.enchant(false) }),
        el("button", { type: "button", text: "Encantar hasta sacar una S", onclick: () => this.enchant(true) })]));
  }

  renderMain() {
    const { op, st } = this;
    const name = op.subjectName() || "Hada sin elegir";
    const items = ENCHANT.map(([v, q]) => op.material(v, q, v === GOLD ? "Oro" : ""));
    if (st.scroll >= 0) items.push(op.material(SCROLL, 1));
    this.main.body.replaceChildren(
      el("div", { class: "op-top" }, el("span", { class: "op-slot" }, op.subjectIcon()), el("div", {}, el("div", { class: "op-ok", text: "Éxito: 100 %" }), el("div", { class: "muted small", text: "Cambian la letra y el valor, no las opciones" }))),
      el("div", { class: "op-name", text: `${name}${st.level ? ` +${st.level}` : ""}` }),
      el("div", { class: "op-plus", text: "+", "aria-hidden": "true" }),
      el("div", { class: "op-mats" }, items),
      el("div", { class: `op-message ${st.tone ? `op-${st.tone}` : ""}`, role: "status", text: st.message }),
      this.box());
  }

  // ---- poner a mano el hada que se tiene: una fila por nivel, en el orden en que salieron las opciones
  buildEditor() {
    const { st } = this;
    this.levelInput = el("input", { type: "number", min: "0", max: "9", step: "1", "aria-label": "Nivel del hada" });
    this.levelInput.addEventListener("change", () => {
      st.level = Math.min(9, Math.max(0, Math.round(Number(this.levelInput.value)) || 0));
      st.broken = false;
      this.reset();
      this.done("", "");
    });
    this.editList = el("div", { class: "fy-edit" });
    this.editKey = "";
    this.editor.body.replaceChildren(el("label", { class: "op-check" }, "Nivel +", this.levelInput), this.editList,
      el("div", { class: "muted small", text: "Cada fila es el nivel en el que salió la opción, así que solo enseña las de su grupo. Al subir el nivel, las nuevas salen al azar: cámbialas por las tuyas." }));
  }

  renderEditor() {
    const { st } = this;
    const effects = this.data.opciones;
    this.levelInput.value = String(st.level);
    this.levelInput.disabled = !!st.preview;
    // Las filas solo se rehacen si cambia algo más que los valores: así no se pierde la casilla en la que se está.
    const key = `${!!st.preview}|${st.fairy.map((e) => `${e.id}${letter(e.rank)}`).join()}`;
    if (key !== this.editKey) {
      this.editKey = key;
      const focused = document.activeElement?.id;
      this.editRows = st.fairy.map((effect, i) => this.editRow(effect, i));
      this.editList.replaceChildren(...this.editRows.map((r) => r.box));
      if (focused?.startsWith("fy-edit-")) document.getElementById(focused)?.focus();
    }
    st.fairy.forEach((effect, i) => {
      const { input, note } = this.editRows[i];
      const [low, high] = gradeRange(effects[effect.id], letter(effect.rank));
      input.value = String(effect.value);
      const odd = effect.value < low || effect.value > high;
      note.className = odd ? "op-warn small" : "muted small";
      note.textContent = `${low === high ? fmt.format(low) : `${fmt.format(low)}–${fmt.format(high)}`}${odd ? ": no es habitual" : ""}`;
    });
  }

  editRow(effect, i) {
    const { st } = this;
    const effects = this.data.opciones;
    const disabled = !!st.preview;
    const others = st.fairy.filter((_, k) => k !== i);
    const grade = letter(effect.rank);
    const option = el("select", { id: `fy-edit-${i}-option`, class: "grow", disabled, "aria-label": `Opción del nivel +${i + 1}`, onchange: () => this.edit(i, { id: Number(option.value) }, true) },
      freeEffects(effects, others, i + 1).map((e) => el("option", { value: String(e.id), selected: e.id === effect.id, text: valueText(e, "X") })));
    // De S, A y B caben dos en toda el hada.
    const rank = el("select", { id: `fy-edit-${i}-rank`, disabled, style: `color:${COLORS[effect.rank]}`, "aria-label": `Letra del nivel +${i + 1}`, onchange: () => this.edit(i, { grade: rank.value }, true) },
      ["S", "A", "B", "C"].map((g) => {
        const full = others.filter((e) => e.rank === g).length >= (LIMITS[g] ?? Infinity);
        return el("option", { value: g, selected: g === grade, disabled: full, style: `color:${COLORS[g]}`, text: full ? `${g} (ya hay 2)` : g });
      }));
    const { min, max } = effects[effect.id];
    const input = el("input", { type: "number", id: `fy-edit-${i}-value`, disabled, min: String(min), max: String(max), step: "1", "aria-label": `Valor del nivel +${i + 1}` });
    input.addEventListener("change", () => this.edit(i, { value: Number(input.value) }, false));
    const note = el("span", { class: "muted small" });
    return { input, note, box: el("div", { class: "fy-edit-row" }, el("b", { text: `+${i + 1}` }), option, rank, input, note) };
  }

  renderTable() {
    const { st, enchanting } = this;
    const effects = this.data.opciones;
    const range = ([a, b]) => (a === b ? fmt.format(a) : `${fmt.format(a)}–${fmt.format(b)}`);
    const heads = [["Opción", ""], ["C", COLORS.C], ["B", COLORS.B], ["A", COLORS.A], ["S", COLORS.S], ...(enchanting ? [["Mín.–máx.", ""], ["Tiene", ""]] : [])];
    // Al encantar solo importan las que ya tiene.
    const shown = TIERS.map((name, t) => [name, t]).filter(([, t]) => !enchanting || st.fairy.some((x) => effects[x.id].t === t));
    const rows = shown.flatMap(([name, t]) => [
      el("tr", { class: "fy-tier" }, el("th", { colspan: String(heads.length), text: `Nivel ${name}` })),
      ...effects.map((e, id) => ({ ...e, id })).filter((e) => e.t === t && (!enchanting || st.fairy.some((x) => x.id === e.id))).map((e) => {
        const own = st.fairy.find((x) => x.id === e.id);
        return el("tr", { class: own ? "fy-own" : "" }, el("td", { text: valueText(e, "X") }),
          el("td", { text: range([e.r.c[0], e.r.C[1]]) }), ["B", "A", "S"].map((r) => el("td", { text: range(e.r[r]) })),
          enchanting ? [el("td", { text: range([e.min, e.max]) }), el("td", {}, el("b", { style: `color:${COLORS[own.rank]}`, text: `${letter(own.rank)}: ${fmt.format(own.value)}` }))] : null);
      })]);
    this.table.body.replaceChildren(
      el("div", { class: "op-stats fy-table" }, el("table", {}, el("thead", {}, el("tr", {}, heads.map(([text, color]) => el("th", { style: color ? `color:${color}` : null, text })))), el("tbody", {}, rows))),
      el("div", { class: "muted small", text: `${enchanting ? "" : "Una opción no se repite en la misma hada. Se supone que las de cada grupo salen con la misma probabilidad: el juego no lo dice. "}Los valores de cada letra son los recogidos por Nostar.` }));
  }

  // Probabilidad de la S que se busca y lo que se gasta en cada encantamiento.
  odds() {
    const { st } = this;
    const { any, each } = sOdds(this.weights(), st.fairy, this.kept());
    const at = st.fairy.findIndex((e) => String(e.id) === st.goal);
    return { p: st.goal === "any" || at < 0 ? any : each[at] };
  }

  // Lo que cuestan de media tantos encantamientos, sin lo que ya se tiene si se ha marcado el descuento.
  cost(times = 1) {
    let total = 0;
    let unknown = false;
    for (const [v, q] of this.st.scroll >= 0 ? [...ENCHANT, [SCROLL, 1]] : ENCHANT) {
      const price = this.op.price(v);
      if (price == null) unknown = true;
      else total += price * (v === GOLD ? q * times : this.op.toBuy(v, q * times));
    }
    return { total, unknown };
  }

  buildSide() {
    const { st } = this;
    const input = (rank) => {
      const box = el("input", { type: "number", min: "0", max: "100", step: "0.1", value: String(st.ranks[rank]), "aria-label": `Probabilidad de sacar una ${rank}, en %` });
      box.addEventListener("change", () => {
        st.ranks[rank] = Math.min(100, Math.max(0, Number(box.value) || 0));
        box.value = String(st.ranks[rank]);
        this.op.render();
      });
      return el("label", { class: "op-check" }, el("b", { style: `color:${COLORS[rank]}`, text: rank }), box, "%");
    };
    this.goal = el("select", { "aria-label": "Dónde se busca la S", onchange: () => { st.goal = this.goal.value; this.renderSide(); } });
    this.summary = el("div", { class: "fy-side" });
    this.rows = ENCHANT_ITEMS.map(([v, q]) => this.op.priceRow(v, () => q, () => { this.op.renderPrices(); this.op.renderStats(); }));
    this.server = el("div", { class: "muted small" });
    const discount = el("input", { type: "checkbox", checked: this.op.discount, onchange: () => this.op.setDiscount(discount.checked) });
    const luck = el("input", { type: "number", min: "0", max: "500", step: "1", value: String(st.luckPct), "aria-label": "Cuánto sube el evento, en %" });
    luck.addEventListener("change", () => {
      st.luckPct = Math.min(500, Math.max(0, Number(luck.value) || 0));
      luck.value = String(st.luckPct);
      this.renderSide();
    });
    this.side.body.replaceChildren(
      el("div", { class: "muted small", text: "Caben dos S, dos A y dos B como mucho: si sale una letra que ya está completa, cuenta como C." }),
      el("b", { text: "Probabilidad de cada letra (supuesta)" }),
      el("div", { class: "fy-ranks" }, ["S", "A", "B"].map(input)),
      el("label", { class: "op-check" }, el("input", { type: "checkbox", checked: st.luck, onchange: (e) => { st.luck = e.target.checked; this.renderSide(); } }), "Evento de letras altas: +", luck, "%"),
      this.summary,
      el("label", { class: "op-tries" }, "Buscar una S en", this.goal),
      this.averages = el("div", { class: "fy-side" }),
      el("div", { class: "muted small", text: "El juego no publica estos porcentajes: son los orientativos de Nostar, cámbialos si tienes mejores datos. El pergamino de selección se cuenta además del transductor." }));
    this.prices.body.replaceChildren(this.server,
      el("label", { class: "op-check op-frostale", title: "Quita del coste los materiales que ya tienes" }, discount, el("b", { text: "Descontar lo que tengo" })),
      el("div", { class: "op-prices" }, this.rows.map((r) => r.box)), this.progress,
      el("div", { class: "row" }, el("button", { type: "button", title: "Busca en NosBazar los precios de esta ventana y sustituye los que haya", text: "↻ Actualizar precios", onclick: () => this.op.updatePrices(this.op.windowPrices()) }),
        el("button", { type: "button", text: "Todos los materiales", onclick: () => this.op.pages.go("materiales") })));
  }

  renderSide() {
    const { st } = this;
    const weights = this.weights();
    const goals = [["any", "cualquier opción"], ...st.fairy.filter((_, i) => !this.kept().has(i)).map((e) => [String(e.id), valueText(this.data.opciones[e.id], "X")])];
    if (!goals.some(([v]) => v === st.goal)) st.goal = "any";
    this.goal.replaceChildren(...goals.map(([v, text]) => el("option", { value: v, selected: v === st.goal, text })));
    this.summary.replaceChildren(el("div", { class: "small", text: `Con lo elegido: S ${pct(weights.S)} · A ${pct(weights.A)} · B ${pct(weights.B)} · C ${pct(weights.C + weights.c)}${st.luck ? " (con el evento)" : ""}` }));
    const row = (label, value) => el("div", { class: "op-total" }, el("span", { class: "small", text: label }), el("b", { text: value }));
    const { p } = st.fairy.length ? this.odds() : { p: 0 };
    const gold = ({ total, unknown }) => (unknown ? "Falta algún precio" : fmt.format(Math.round(total)));
    this.averages.replaceChildren(
      row("Probabilidad en cada encantamiento", st.fairy.length ? pct(p * 100) : "–"),
      row("Transductores de media", p ? fmt.format(Math.round(1 / p)) : "–"),
      row("Coste de un encantamiento", gold(this.cost())),
      row("Coste medio hasta sacarla", p ? gold(this.cost(1 / p)) : "–"),
      row("Transductores usados aquí", fmt.format(st.enchants)));
    for (const r of this.rows) {
      this.op.fillRow(r);
      r.need.textContent = NEEDS[r.v];
    }
    this.server.textContent = this.op.serverText();
  }

  render() {
    this.renderTable();
    if (!this.enchanting) return;
    this.renderMain();
    this.renderEditor();
    this.renderSide();
  }
}
