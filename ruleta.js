// Simulador de la NosRueda (nivel 1). Premios y porcentajes: las tablas de «Recompensas especiales» y «Recompensas estándares» del juego.
// Cada tabla suma 100 %. Lo que el juego no dice es cuántas veces se cae en una casilla especial: por defecto se supone 1 de 16, y se puede cambiar.
import { el, fmt, iconEl, itemInfo } from "./bazar.js";

const MAX_SPINS = 100000; // tope al girar «hasta que salga»
const EVENTS = [[1, "Normal"], [2, "Doble Premio (2 casillas)"], [3, "Triple Premio (3 casillas)"]];
const OFFERS = [0, 30, 40, 50]; // descuentos que se han anunciado

const TURNS = 6; // vueltas completas antes de pararse
const SPIN_MS = 6000;

// Uno al azar según su porcentaje.
function pick(list, random) {
  let left = random() * list.reduce((sum, x) => sum + x.p, 0);
  return list.find((x) => (left -= x.p) < 0) || list[list.length - 1];
}

// Varios distintos, también según su porcentaje.
function sample(list, count, random) {
  const left = [...list];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(left.indexOf(pick(left, random)), 1)[0]);
}
// Probabilidad (de 0 a 1) de caer en alguna casilla de recompensa especial.
export const mainChance = (st) => Math.min(1, st.segments * st.chance / 100);

// Un giro: primero se decide si toca recompensa especial y luego cuál, con los porcentajes de su tabla.
export function spinWheel(prizes, st, random = Math.random) {
  const main = random() < mainChance(st);
  return { main, prize: pick(main ? prizes.principales : prizes.otros, random) };
}

// Las casillas que se ven en ese giro, con el premio que ha tocado en una de las suyas.
export function wheelSlots(prizes, st, { main, prize }, random = Math.random) {
  const mains = Array.from({ length: st.segments }, (_, i) => Math.round(i * prizes.casillas / st.segments));
  const rest = Array.from({ length: prizes.casillas }, (_, i) => i).filter((i) => !mains.includes(i));
  const slots = Array(prizes.casillas).fill(null);
  for (const [places, list, on] of [[mains, prizes.principales, main], [rest, prizes.otros, !main]]) {
    const shown = sample(on ? list.filter((p) => p !== prize) : list, places.length, random);
    const winner = on ? places[Math.floor(random() * places.length)] : -1;
    for (const place of places) slots[place] = { prize: place === winner ? prize : shown.pop(), main: list === prizes.principales, won: place === winner };
  }
  return slots;
}

// Ángulo final para que la casilla quede bajo la flecha, girando siempre hacia delante. No para en el centro exacto, como en el juego.
export function stopAngle(from, place, count, random = Math.random) {
  const step = 360 / count;
  const target = -place * step + (random() - 0.5) * step * 0.7;
  return from + TURNS * 360 + ((((target - from) % 360) + 360) % 360);
}

export const spinCost = (prizes, st) => Math.round(prizes.precio * (100 - st.offer) / 100);

export class Wheel {
  // optimizer: guarda los precios y sabe buscarlos en NosBazar.
  constructor(optimizer, root) {
    this.op = optimizer;
    this.st = { segments: 1, chance: 6.25, offer: 0, mode: "one", tries: 10, target: "any", angle: 0 };
    this.reset();
    const pane = (title, ...children) => {
      const body = el("div", { class: "op-body" }, ...children);
      return { body, box: el("section", { class: "op-pane" }, el("div", { class: "op-title", text: title }), body) };
    };
    this.main = pane("NosRueda");
    this.settings = el("div", { class: "op-settings" });
    this.won = pane("Premios conseguidos");
    this.odds = pane("Probabilidades y valor");
    this.server = el("div", { class: "muted small" });
    this.rowsBox = el("div", { class: "op-prices" });
    this.prices = pane("Precio de los premios", this.server, this.rowsBox, optimizer.progressBox(),
      el("div", { class: "row" }, el("button", { type: "button", text: "↻ Actualizar precios", onclick: () => optimizer.updatePrices(this.items().filter(([v]) => optimizer.marketItem(v))) })));
    this.dialog = el("dialog", { class: "bz-dialog op-dialog card" },
      el("div", { class: "av-head" }, el("b", { text: "⚒ NosRueda" }), el("span", { class: "spacer" }), el("button", { type: "button", text: "Cerrar", onclick: () => this.dialog.close() })),
      el("div", { class: "op-layout" },
        el("div", { class: "op-left" }, this.main.box, this.settings, this.won.box),
        el("div", { class: "op-right" }, this.odds.box, this.prices.box)));
    this.dialog.addEventListener("close", () => this.finish());
    root.append(this.dialog);
  }

  reset() { Object.assign(this.st, { spins: 0, mains: 0, paid: 0, back: 0, won: new Map(), slots: null, message: "", tone: "" }); }

  open(prizes) {
    this.prizes = prizes;
    this.rowsKey = "";
    this.renderSettings();
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  }

  // Mientras gira no se enseña nada del resultado.
  render() {
    if (this.spin) return;
    this.renderMain();
    this.renderWon();
    this.renderPrices();
    this.renderOdds();
  }

  // Al tocar una opción a mitad de giro, este termina de golpe.
  change() {
    this.finish();
    this.render();
  }

  // Al cambiar un precio desde fuera.
  refresh() { if (this.dialog.open) this.render(); }

  // ---- premios
  name({ n, o, nt }) {
    const parts = n ? [n] : o.map(([v, q]) => `${q > 1 ? `${q} × ` : ""}${itemInfo(v).n}`);
    return [...parts, ...(nt ? [`${fmt.format(nt)} NT`] : [])].join(" + ");
  }

  icon({ o }) { return o.length ? iconEl(itemInfo(o[0][0]).i) : el("span", { class: "rl-star", text: "★", "aria-hidden": "true" }); }

  // Lo que vale en oro; null si falta el precio de algo. Los NosTaler van aparte.
  value({ o }) {
    if (!o.length) return null;
    let total = 0;
    for (const [v, q] of o) {
      const price = this.op.price(v);
      if (price == null) return null;
      total += price * q;
    }
    return total;
  }

  items() {
    const list = new Map();
    for (const { o } of [...this.prizes.principales, ...this.prizes.otros]) for (const [v, q] of o) list.set(v, Math.max(q, list.get(v) || 0));
    return [...list];
  }

  // ---- girar
  run() {
    if (this.spin) { this.finish(); return; }
    const { st, prizes } = this;
    const cost = spinCost(prizes, st);
    const times = st.mode === "one" ? 1 : st.mode === "many" ? st.tries : MAX_SPINS;
    const wanted = st.target === "any" ? null : prizes.principales[Number(st.target)];
    let result = null;
    let done = 0;
    let mains = 0;
    let hit = false;
    while (done < times && !hit) {
      result = spinWheel(prizes, st);
      done++;
      if (result.main) mains++;
      st.back += result.prize.nt || 0;
      st.won.set(result.prize, (st.won.get(result.prize) || 0) + 1);
      hit = st.mode === "until" && result.main && (!wanted || result.prize === wanted);
    }
    st.spins += done;
    st.mains += mains;
    st.paid += done * cost;
    st.slots = wheelSlots(prizes, st, result);
    const name = this.name(result.prize);
    st.tone = mains ? "ok" : "";
    st.message = done === 1 ? `${result.main ? "¡Recompensa especial! " : "Te ha tocado: "}${name}`
      : hit ? `${name}: ha salido a los ${fmt.format(done)} giros (${fmt.format(done * cost)} NT)`
        : st.mode === "until" ? `No ha salido en ${fmt.format(done)} giros`
          : `${fmt.format(done)} giros (${fmt.format(done * cost)} NT). Recompensas especiales: ${fmt.format(mains)}`;
    this.turn();
  }

  // Gira la rueda hasta la casilla que ha tocado (en varios giros, la del último).
  turn() {
    const { st } = this;
    const from = st.angle;
    st.angle = stopAngle(from, st.slots.findIndex((s) => s.won), st.slots.length);
    this.spin = {};
    this.renderMain();
    const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still || !this.disc.animate) { this.finish(); return; }
    const spin = this.disc.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${st.angle}deg)` }], { duration: SPIN_MS, easing: "cubic-bezier(.12, .65, .08, 1)" });
    this.spin = spin;
    spin.onfinish = () => { if (this.spin === spin) this.finish(); };
  }

  finish() {
    const { spin, st } = this;
    if (!spin) return;
    this.spin = null;
    spin.cancel?.();
    st.angle %= 360;
    this.render();
  }

  renderMain() {
    const { st, prizes, spin } = this;
    // Antes de girar se ven premios de muestra.
    st.slots ||= wheelSlots(prizes, st, spinWheel(prizes, st)).map((s) => ({ ...s, won: false }));
    const step = 360 / st.slots.length;
    const colors = st.slots.map((s, i) => `${s.main ? "#b98a00" : i % 2 ? "#1d3d6b" : "#152c4e"} ${i * step}deg ${(i + 1) * step}deg`);
    const focused = document.activeElement?.className?.includes?.("rl-go");
    this.disc = el("div", { class: "rl-disc", style: `transform:rotate(${st.angle}deg);background:conic-gradient(from ${-step / 2}deg, ${colors.join(", ")})` },
      st.slots.map((s, i) => el("span", { class: `rl-slot${s.main ? " rl-main" : ""}${s.won && !spin ? " rl-won" : ""}`, style: `transform:rotate(${i * step}deg)`, title: this.name(s.prize) }, this.icon(s.prize))));
    const button = el("button", { type: "button", class: "op-button rl-go", onclick: () => this.run() }, spin ? "Saltar" : "Girar", el("small", { text: `${fmt.format(spinCost(prizes, st))} NT` }));
    this.main.body.replaceChildren(
      el("div", { class: "rl-wheel" }, this.disc, el("span", { class: "rl-pointer", "aria-hidden": "true" }), button),
      el("div", { class: `op-message${st.tone && !spin ? ` op-${st.tone}` : ""}`, role: "status", text: spin ? "Girando…" : st.message }),
      el("div", { class: "muted small", text: "Premios y porcentajes del nivel 1, sacados del juego. Falta un dato que el juego no da: cuántas veces se cae en una casilla especial. Se supone 1 de cada 16. No incluye los niveles con llaves." }));
    if (focused) button.focus?.();
  }
  renderSettings() {
    const { st, prizes } = this;
    const check = (value, ...children) => el("label", { class: "op-check" }, el("input", { type: "radio", name: "rl-mode", checked: st.mode === value, onchange: () => { st.mode = value; } }), ...children);
    const select = (options, value, onchange) => el("select", { onchange: (e) => onchange(e.target.value) }, options.map(([v, text]) => el("option", { value: String(v), selected: String(v) === String(value), text })));
    const number = (value, min, max, step, onchange) => {
      const input = el("input", { type: "number", min: String(min), max: String(max), step: String(step), value: String(value) });
      input.addEventListener("change", () => {
        const n = Math.min(max, Math.max(min, Number(input.value) || min));
        input.value = String(step === 1 ? Math.round(n) : n);
        onchange(Number(input.value));
        this.change();
      });
      return input;
    };
    const targets = [["any", "una recompensa especial"], ...prizes.principales.map((p, i) => [i, this.name(p)])];
    this.settings.replaceChildren(
      el("div", {}, el("b", { text: "Al pulsar «Girar»" }), check("one", "1 giro"),
        check("many", number(st.tries, 1, 99999, 1, (n) => { st.tries = n; }), "giros"),
        check("until", "Hasta que salga"), select(targets, st.target, (v) => { this.finish(); st.target = v; this.renderOdds(); })),
      el("div", {}, el("b", { text: "Evento y descuento" }),
        select(EVENTS, st.segments, (v) => { this.finish(); st.segments = Number(v); st.slots = null; st.message = ""; this.render(); }),
        select(OFFERS.map((o) => [o, o ? `${o} % de descuento` : "Sin descuento"]), st.offer, (v) => { st.offer = Number(v); this.change(); })),
      el("div", {}, el("b", { text: "Probabilidad supuesta" }),
        el("label", { class: "op-check" }, number(st.chance, 0.01, 33, 0.01, (n) => { st.chance = n; }), "% por casilla especial"),
        el("div", { class: "muted small", text: "6,25 % es 1 de 16 casillas" })));
  }

  renderWon() {
    if (this.spin) return;
    const { st } = this;
    let total = 0;
    let unknown = false;
    for (const [prize, times] of st.won) {
      const value = this.value(prize);
      if (value == null) unknown = true;
      else total += value * times;
    }
    const { principales } = this.prizes;
    const rows = [...st.won].sort((a, b) => principales.includes(b[0]) - principales.includes(a[0]) || b[1] - a[1]);
    this.won.body.replaceChildren(
      rows.length ? el("div", { class: "op-stats" }, el("table", {}, el("tbody", {}, rows.map(([prize, times]) => {
        const value = this.value(prize);
        return el("tr", {}, el("td", {}, this.icon(prize)), el("td", { class: `rl-name${principales.includes(prize) ? " op-ok" : ""}`, text: this.name(prize) }), el("td", { text: `× ${fmt.format(times)}` }), el("td", { class: "bz-price", text: value == null ? "-" : fmt.format(Math.round(value * times)) }));
      })))) : el("div", { class: "muted", text: "Aún no has girado." }),
      el("div", { class: "row" }, el("span", { class: "grow small", text: `${fmt.format(st.spins)} ${st.spins === 1 ? "giro" : "giros"} · ${fmt.format(st.mains)} ${st.mains === 1 ? "recompensa especial" : "recompensas especiales"} · gastado: ${fmt.format(st.paid)} NT${st.back ? `, de los que recuperas ${fmt.format(st.back)}` : ""} · valor: ${fmt.format(Math.round(total))} de oro${unknown ? " (sin contar lo que no tiene precio)" : ""}` }),
        el("button", { type: "button", text: "Reiniciar", onclick: () => { this.finish(); this.reset(); this.render(); } })));
  }

  renderOdds() {
    const { st, prizes } = this;
    const p = mainChance(st);
    const cost = spinCost(prizes, st);
    const pct = (n) => `${(n * 100).toLocaleString("es", { maximumFractionDigits: 2 })} %`;
    const row = (label, value) => el("div", { class: "op-total" }, el("span", { text: label }), el("b", { text: value }));
    const spins = (chance) => `${fmt.format(Math.round(1 / chance))} giros · ${fmt.format(Math.round(cost / chance))} NT`;
    const wanted = prizes.principales[Number(st.target)]; // undefined si vale cualquiera
    const one = wanted ? p * wanted.p / 100 : p;
    let gold = 0;
    let unknown = 0;
    for (const [list, share] of [[prizes.principales, p], [prizes.otros, 1 - p]]) {
      for (const prize of list) {
        const value = this.value(prize);
        if (value == null) unknown++;
        else gold += value * share * prize.p / 100;
      }
    }
    this.odds.body.replaceChildren(
      row("Recompensa especial por giro", pct(p)), row("Media hasta una especial", spins(p)),
      ...(wanted ? [row(`${this.name(wanted)}, por giro`, pct(one)), row("Media hasta que salga", spins(one))] : []),
      row(`${wanted ? "Que salga" : "Al menos una especial"} en ${fmt.format(st.tries)} ${st.tries === 1 ? "giro" : "giros"}`, pct(1 - (1 - one) ** st.tries)),
      row("Valor medio por giro", `${fmt.format(Math.round(gold))} de oro`), row("Valor medio por 100 NT", `${fmt.format(Math.round(gold / cost * 100))} de oro`),
      unknown ? el("div", { class: "op-missing small", text: `${unknown} ${unknown === 1 ? "premio no tiene" : "premios no tienen"} precio y no ${unknown === 1 ? "cuenta" : "cuentan"} en el valor medio.` }) : "",
      this.table("Recompensas especiales", prizes.principales), this.table("Recompensas estándares", prizes.otros));
  }

  table(title, list) {
    return el("details", {}, el("summary", { text: title }), el("div", { class: "op-stats" }, el("table", {}, el("tbody", {},
      list.map((prize) => el("tr", {}, el("td", {}, this.icon(prize)), el("td", { class: "rl-name", text: this.name(prize) }), el("td", { text: `${prize.p} %` })))))));
  }

  renderPrices() {
    this.server.textContent = this.op.serverText();
    const key = String(this.op.serverId);
    if (key !== this.rowsKey) {
      this.rowsKey = key;
      this.rows = this.items().map(([v, q]) => ({ q, row: this.op.priceRow(v, () => q, () => { this.fill(); this.renderOdds(); this.renderWon(); }) }));
      this.rowsBox.replaceChildren(...this.rows.map(({ row }) => row.box));
    }
    this.fill();
  }

  fill() {
    for (const { q, row } of this.rows) {
      this.op.fillRow(row);
      const price = this.op.price(row.v);
      row.need.textContent = `${fmt.format(q)} por premio`;
      row.sum.textContent = price == null ? "-" : fmt.format(Math.round(price * q));
    }
  }
}