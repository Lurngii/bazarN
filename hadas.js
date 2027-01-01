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
// Los objetos de encantar, con cuántos hacen falta cada vez.
export const EXTRAS = [[CRYSTAL, 2], [CONVERTER, 1], [SCROLL, 1], [LOCK, 1], [UNDO, 1], [HAMMER, 1]];
const NEEDS = { [CRYSTAL]: "2 por encantamiento", [CONVERTER]: "1 por encantamiento", [SCROLL]: "1 por encantamiento, si se usa", [LOCK]: "Uno por hada", [UNDO]: "1 cada vez que se quita la última opción", [HAMMER]: "1 para volver a +0" };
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

// Probabilidad (%) de cada letra con lo elegido: el evento sube S, A y B y lo que falta hasta 100 es C.
export function rankWeights({ S, A, B }, low, boost = 1) {
  const high = [S, A, B].map((n) => n * boost);
  const sum = high.reduce((a, b) => a + b, 0);
  const cut = sum > 100 ? 100 / sum : 1;
  const rest = Math.max(0, 100 - sum * cut);
  return { S: high[0] * cut, A: high[1] * cut, B: high[2] * cut, C: rest * (1 - low), c: rest * low };
}

// De S, A y B caben dos como mucho; si una está completa, se reparte entre las demás.
const openRanks = (weights, counts) => {
  const open = RANKS.filter((r) => (counts[r] || 0) < (LIMITS[r] ?? Infinity) && weights[r] > 0);
  const sum = open.reduce((n, r) => n + weights[r], 0);
  return sum ? open.map((r) => [r, weights[r] / sum]) : [["C", 1]];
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
  return { any: list.length > kept.size ? Math.max(0, 1 - [...clean.values()].reduce((a, b) => a + b, 0)) : 0, each };
}

export class Fairy {
  // optimizer: la ventana de optimización, de donde salen el estado, los precios y los mensajes. pane(título): un recuadro.
  constructor(optimizer, pane) {
    this.op = optimizer;
    this.table = pane("Opciones que puede conseguir");
    this.side = pane("Encantar con transductores");
    this.rows = [];
  }

  get st() { return this.op.st; }

  init(data) {
    this.data = data;
    Object.assign(this.st, { fairy: [], fresh: 0, lock: -1, scroll: -1, goal: "any", enchants: 0, preview: null, undone: false, luck: false, luckPct: 50, ranks: { ...data.letras } });
  }

  show(on) {
    this.table.box.classList.toggle("hidden", !on);
    this.side.box.classList.toggle("hidden", !on);
    if (on) this.buildSide();
  }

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

  // Al poner el nivel a mano se sortean las opciones que tendría.
  reset() {
    const { st } = this;
    Object.assign(st, { fairy: [], fresh: 0, lock: -1, scroll: -1, goal: "any", preview: null, undone: false });
    for (let level = 1; level <= st.level; level++) this.add(level);
    st.fresh = 0;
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

  // Las opciones que lleva ahora el hada, con lo que se guarda al encantar.
  box() {
    const { st } = this;
    if (!st.fairy.length) return el("div", { class: "op-shells" }, el("div", { class: "muted small", text: "Todavía no tiene opciones: consigue una con cada nivel." }));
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
      const next = st.preview?.[i];
      const fresh = i >= st.fairy.length - st.fresh;
      return el("div", { class: `fy-row${fresh ? " fy-new" : ""}` }, el("span", { class: "muted small", text: `+${i + 1}` }),
        el("span", { class: "grow" }, this.line(effect), fresh ? el("b", { class: "fy-tag", text: "Nueva" }) : null,
          next && next !== effect ? [" → ", this.line(next, next.value > effect.value ? " ▲" : next.value < effect.value ? " ▼" : "")] : null),
        keep(i));
    });
    return el("div", { class: "op-shells fy-box" }, rows, el("div", { class: "row" }, st.preview
      ? [el("button", { type: "button", class: "primary", text: "Quedarme con lo nuevo", onclick: () => this.decide(true) }), el("button", { type: "button", text: "Dejarlo como estaba", onclick: () => this.decide(false) })]
      : [el("button", { type: "button", class: "primary", title: "Gasta 1 transductor, 2 cristales y 10.000 de oro", text: "Encantar", onclick: () => this.enchant(false) }),
        el("button", { type: "button", text: "Encantar hasta sacar una S", onclick: () => this.enchant(true) }),
        el("button", { type: "button", disabled: st.undone, title: st.undone ? "No se puede usar dos veces seguidas: antes hay que subir un nivel" : "Gasta 1 Set de restablecimiento de Hadas", text: "Quitar la última", onclick: () => this.undo() }),
        el("button", { type: "button", title: "Gasta 1 Martillo de restauración de Hadas", text: "Volver a +0", onclick: () => this.hammer() })]));
  }

  renderTable() {
    const { st } = this;
    const effects = this.data.opciones;
    const next = st.level < 9 ? st.level + 1 : 0;
    const free = next ? freeEffects(effects, st.fairy, next) : [];
    const range = ([a, b]) => (a === b ? fmt.format(a) : `${fmt.format(a)}–${fmt.format(b)}`);
    const heads = [["Opción", ""], ["C", COLORS.C], ["B", COLORS.B], ["A", COLORS.A], ["S", COLORS.S], ["Mín.–máx.", ""], [next ? `Sale a +${next}` : "Sale", ""]];
    const rows = TIERS.flatMap((name, t) => [
      el("tr", { class: "fy-tier" }, el("th", { colspan: "7", text: `Nivel ${name}` })),
      ...effects.map((e, id) => ({ ...e, id })).filter((e) => e.t === t).map((e) => {
        const own = st.fairy.find((x) => x.id === e.id);
        const chance = free.some((x) => x.id === e.id) ? pct(100 / free.length) : "–";
        return el("tr", { class: own ? "fy-own" : "" }, el("td", { text: valueText(e, "X") }),
          el("td", { text: range([e.r.c[0], e.r.C[1]]) }), ["B", "A", "S"].map((r) => el("td", { text: range(e.r[r]) })),
          el("td", { text: range([e.min, e.max]) }), own ? el("td", {}, el("b", { style: `color:${COLORS[own.rank]}`, text: `${letter(own.rank)}: ${fmt.format(own.value)}` })) : el("td", { text: chance }));
      })]);
    this.table.body.replaceChildren(
      el("div", { class: "op-stats fy-table" }, el("table", {}, el("thead", {}, el("tr", {}, heads.map(([text, color]) => el("th", { style: color ? `color:${color}` : null, text })))), el("tbody", {}, rows))),
      el("div", { class: "muted small", text: "Una opción no se repite en la misma hada. Se supone que las de cada grupo salen con la misma probabilidad: el juego no lo dice. Los valores de cada letra son los recogidos por Nostar." }));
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
    this.rows = EXTRAS.map(([v, q]) => this.op.priceRow(v, () => q, () => { this.op.renderPrices(); this.op.renderStats(); }));
    const luck = el("input", { type: "number", min: "0", max: "500", step: "1", value: String(st.luckPct), "aria-label": "Cuánto sube el evento, en %" });
    luck.addEventListener("change", () => {
      st.luckPct = Math.min(500, Math.max(0, Number(luck.value) || 0));
      luck.value = String(st.luckPct);
      this.renderSide();
    });
    this.side.body.replaceChildren(
      el("div", { class: "muted small", text: "Encantar no falla: cambia la letra y el valor de las opciones, pero no las opciones. Caben dos S, dos A y dos B como mucho." }),
      el("b", { text: "Probabilidad de cada letra (supuesta)" }),
      el("div", { class: "fy-ranks" }, ["S", "A", "B"].map(input)),
      el("label", { class: "op-check" }, el("input", { type: "checkbox", checked: st.luck, onchange: (e) => { st.luck = e.target.checked; this.renderSide(); } }), "Evento de letras altas: +", luck, "%"),
      this.summary,
      el("label", { class: "op-tries" }, "Buscar una S en", this.goal),
      this.averages = el("div", { class: "fy-side" }),
      ...this.rows.map((r) => r.box),
      el("div", { class: "muted small", text: "El juego no publica estos porcentajes: son los orientativos de Nostar, cámbialos si tienes mejores datos. El pergamino de selección se cuenta además del transductor." }));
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
      // El cristal ya sale en los precios de la mejora mientras se pueda subir de nivel.
      if (r.v === CRYSTAL) r.box.classList.toggle("hidden", this.op.needs?.has(CRYSTAL) === true);
    }
  }

  render() {
    this.renderTable();
    this.renderSide();
  }
}
