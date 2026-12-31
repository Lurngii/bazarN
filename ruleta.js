// Simulador de la NosRueda (nivel 1). Premios y porcentajes: las tablas de «Recompensas especiales» y «Recompensas estándares» del juego.
// Cada tabla suma 100 %. Lo que el juego no dice es cuántas veces se cae en una casilla especial: por defecto se supone 1 de 16, y se puede cambiar.
import { el, fmt, iconEl, itemInfo } from "./bazar.js";
import { parsePrice } from "./avisos.js";

const MAX_SPINS = 100000; // tope al girar «hasta que salga»
const EVENTS = [[1, "Normal"], [2, "Doble Premio (2 casillas)"], [3, "Triple Premio (3 casillas)"]];
const OFFERS = [0, 30, 40, 50]; // descuentos que se han anunciado

// Ritmo de la tirada: los objetos aparecen, la luz da vueltas de casilla en casilla y va frenando hasta el premio.
const SHOW_MS = 1000;
const TICK_MS = 66;
const STOP_MS = 2000; // la luz se para cuando el siguiente salto tardaría más que esto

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

// Dónde están las casillas especiales: la primera arriba y las de los eventos repartidas.
export const mainPlaces = (prizes, st) => Array.from({ length: st.segments }, (_, i) => Math.round(i * prizes.casillas / st.segments));

// Las casillas que se ven en ese giro, con el premio que ha tocado en una de las suyas.
export function wheelSlots(prizes, st, { main, prize }, random = Math.random) {
  const mains = mainPlaces(prizes, st);
  const rest = Array.from({ length: prizes.casillas }, (_, i) => i).filter((i) => !mains.includes(i));
  const slots = Array(prizes.casillas).fill(null);
  for (const [places, list, on] of [[mains, prizes.principales, main], [rest, prizes.otros, !main]]) {
    const shown = sample(on ? list.filter((p) => p !== prize) : list, places.length, random);
    const winner = on ? places[Math.floor(random() * places.length)] : -1;
    for (const place of places) slots[place] = { prize: place === winner ? prize : shown.pop(), main: list === prizes.principales, won: place === winner };
  }
  return slots;
}

// Esperas entre salto y salto de la luz, desde la casilla de arriba hasta la premiada: dos vueltas o más a ritmo fijo y después frena.
export function spinDelays(place, count) {
  const slow = [];
  for (let ms = TICK_MS; ms < STOP_MS; ms += (ms / 25) ** 2) slow.push(ms);
  let steady = count * 2 + 1;
  while ((steady + slow.length) % count !== place) steady++;
  return [...Array(steady).fill(TICK_MS), ...slow];
}

export const spinCost = (prizes, st) => Math.round(prizes.precio * (100 - st.offer) / 100);

const gold = (n) => `${fmt.format(Math.round(n))} de oro`;
const signed = (n) => `${n > 0 ? "+" : ""}${gold(n)}`;
const tone = (n) => (n < 0 ? "rl-loss" : "rl-gain");

export class Wheel {
  // optimizer: guarda los precios y sabe buscarlos en NosBazar.
  constructor(optimizer, root) {
    this.op = optimizer;
    this.st = { segments: 1, chance: 6.25, offer: 0, mode: "one", tries: 10, target: "any", sound: false };
    this.reset();
    const pane = (title, ...children) => {
      const body = el("div", { class: "op-body" }, ...children);
      return { body, box: el("section", { class: "op-pane" }, el("div", { class: "op-title", text: title }), body) };
    };
    this.main = el("div", { class: "rl-center" });
    this.settings = pane("Ajustes");
    this.list = pane("Objetos posibles");
    this.won = pane("Inventario");
    this.odds = pane("Probabilidades y valor");
    this.server = el("div", { class: "muted small" });
    this.rowsBox = el("div", { class: "op-prices" });
    this.prices = pane("Precio de los premios", this.server, this.rowsBox, optimizer.progressBox(),
      el("div", { class: "row" }, el("button", { type: "button", text: "↻ Actualizar precios", onclick: () => optimizer.updatePrices(this.items().filter(([v]) => optimizer.marketItem(v))) })));
    this.dialog = el("dialog", { class: "bz-dialog op-dialog card" },
      el("div", { class: "av-head" }, el("b", { text: "NosRueda" }), el("span", { class: "spacer" }), el("button", { type: "button", text: "Cerrar", onclick: () => this.dialog.close() })),
      el("div", { class: "rl-layout" },
        el("div", { class: "rl-side" }, this.settings.box, this.list.box), this.main, el("div", { class: "rl-side" }, this.won.box)),
      el("div", { class: "rl-bottom" }, this.odds.box, this.prices.box));
    this.dialog.addEventListener("close", () => this.finish());
    root.append(el("button", { type: "button", class: "op-open", text: "NosRueda", onclick: () => optimizer.openWheel() }), this.dialog);
  }

  reset() { Object.assign(this.st, { spins: 0, mains: 0, paid: 0, back: 0, won: new Map(), slots: null, message: "", tone: "" }); }

  open(prizes) {
    this.prizes = prizes;
    this.rowsKey = "";
    this.renderSettings();
    this.list.body.replaceChildren(this.table("Recompensas especiales", prizes.principales), this.table("Recompensas estándares", prizes.otros));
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
  name({ n, o, nd }) {
    const parts = n ? [n] : o.map(([v, q]) => `${q > 1 ? `${q} × ` : ""}${itemInfo(v).n}`);
    return [...parts, ...(nd ? [`${fmt.format(nd)} ND`] : [])].join(" + ");
  }

  // i: icono parecido, para los premios que no están en los datos.
  icon({ o, i }) { return o.length || i ? iconEl(i || itemInfo(o[0][0]).i) : el("span", { class: "rl-star", text: "★", "aria-hidden": "true" }); }

  // El icono con la cantidad en la esquina, como en el inventario del juego. Los títulos comparten icono: llevan su nombre debajo.
  item(prize, count) {
    return el("span", { class: "rl-item" },
      el("span", { class: "rl-pic" }, this.icon(prize), count > 1 ? el("span", { class: "rl-count", text: fmt.format(count) }) : null),
      prize.titulo ? el("span", { class: "rl-title", text: prize.titulo }) : null);
  }

  // Oro que vale 1 ND, puesto por la persona; null si no lo ha dicho. Se guarda con los demás precios, uno por servidor.
  get ndKey() { return `${this.op.serverId}|nd`; }
  get ndValue() { return this.op.prices[this.ndKey]?.p ?? null; }

  // Lo que vale en oro; null si falta el precio de algo. Los ND van aparte.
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
      st.back += result.prize.nd || 0;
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
      : hit ? `${name}: ha salido a los ${fmt.format(done)} giros (${fmt.format(done * cost)} ND)`
        : st.mode === "until" ? `No ha salido en ${fmt.format(done)} giros`
          : `${fmt.format(done)} giros (${fmt.format(done * cost)} ND). Recompensas especiales: ${fmt.format(mains)}`;
    this.turn();
  }

  // La tirada se ve como en el juego; el premio ya está decidido (en varios giros, es el del último).
  turn() {
    const { st } = this;
    const spin = this.spin = {};
    this.renderMain();
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { this.finish(); return; }
    const delays = spinDelays(st.slots.findIndex((s) => s.won), st.slots.length);
    let place = 0;
    const next = () => {
      if (place === delays.length) { this.finish(); return; }
      spin.timer = setTimeout(() => {
        this.light.style.transform = `rotate(${++place * 360 / st.slots.length}deg)`;
        this.tick();
        next();
      }, delays[place]);
    };
    spin.timer = setTimeout(next, SHOW_MS);
  }

  finish() {
    if (!this.spin) return;
    clearTimeout(this.spin.timer);
    this.spin = null;
    this.landed = true; // el premio rebota solo al pararse
    this.render();
    this.landed = false;
  }

  tick() {
    if (!this.st.sound) return;
    this.audio ||= new AudioContext();
    const { audio } = this;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = 1100;
    volume.gain.setValueAtTime(0.18, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.04);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.05);
  }

  renderMain() {
    const { st, prizes, spin } = this;
    const count = prizes.casillas;
    const step = 360 / count;
    const mains = mainPlaces(prizes, st);
    const colors = Array.from({ length: count }, (_, i) => `${mains.includes(i) ? "#ffd04a" : i % 2 ? "#ffffff" : "#ffe6c4"} ${i * step}deg ${(i + 1) * step}deg`);
    const lines = `repeating-conic-gradient(from ${-step / 2 - 0.25}deg, #c9b89c 0deg .5deg, transparent .5deg ${step}deg)`;
    const won = st.slots?.findIndex((s) => s.won);
    const place = (i) => {
      const angle = i * step * Math.PI / 180;
      const left = `${(50 + 37 * Math.sin(angle)).toFixed(2)}%`;
      const top = `${(50 - 37 * Math.cos(angle)).toFixed(2)}%`;
      // En píxeles enteros, para que los iconos salgan nítidos (sin round() se queda en el porcentaje).
      return `left:${left};top:${top};left:round(${left}, 1px);top:round(${top}, 1px)`;
    };
    const focused = document.activeElement?.className?.includes?.("rl-go");
    this.light = st.slots ? el("span", { class: "rl-light", style: `transform:rotate(${spin ? 0 : won * step}deg);background:conic-gradient(from ${-step / 2}deg, #d9e000 ${step}deg, transparent ${step}deg)` }) : null;
    const button = el("button", { type: "button", class: `rl-go${spin ? " rl-pressed" : ""}`, onclick: () => this.run() }, spin ? "Saltar" : "Girar", el("small", { text: `${fmt.format(spinCost(prizes, st))} ND` }));
    this.main.replaceChildren(
      el("div", { class: "rl-wheel" },
        el("div", { class: "rl-field", style: `background:${lines}, conic-gradient(from ${-step / 2}deg, ${colors.join(", ")})` }, this.light),
        (st.slots || []).map((s, i) => el("span", { class: `rl-slot${spin ? " rl-show" : ""}${s.won && this.landed ? " rl-won" : ""}`, style: place(i), title: this.name(s.prize) }, this.item(s.prize, s.prize.o[0]?.[1]))),
        button),
      el("div", { class: `op-message${st.tone && !spin ? ` op-${st.tone}` : ""}`, role: "status", text: spin ? "Girando…" : st.message || "Pulsa «Girar» para hacer una tirada." }),
      el("div", { class: "muted small rl-note", text: "Premios y porcentajes del nivel 1, sacados del juego. El juego no dice cuántas veces se cae en una casilla especial: se supone 1 de cada 16. No incluye los niveles con llaves." }));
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
    const nd = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "Sin valor", value: this.ndValue == null ? "" : fmt.format(this.ndValue), "aria-label": "Oro que vale 1 ND" });
    nd.addEventListener("input", () => {
      const price = parsePrice(nd.value);
      if (price > 0) this.op.setPrice(this.ndKey, { p: price });
      else if (!nd.value.trim()) this.op.setPrice(this.ndKey, null);
      this.renderWon();
      this.renderOdds();
    });
    nd.addEventListener("blur", () => { nd.value = this.ndValue == null ? "" : fmt.format(this.ndValue); });
    const targets = [["any", "una recompensa especial"], ...prizes.principales.map((p, i) => [i, this.name(p)])];
    this.settings.body.replaceChildren(
      el("div", { class: "rl-group" }, el("b", { text: "Al pulsar «Girar»" }), check("one", "1 giro"),
        check("many", number(st.tries, 1, 99999, 1, (n) => { st.tries = n; }), "giros"),
        check("until", "Hasta que salga"), select(targets, st.target, (v) => { this.finish(); st.target = v; this.renderOdds(); })),
      el("div", { class: "rl-group" }, el("b", { text: "Evento y descuento" }),
        select(EVENTS, st.segments, (v) => { this.finish(); st.segments = Number(v); st.slots = null; st.message = ""; this.render(); }),
        select(OFFERS.map((o) => [o, o ? `${o} % de descuento` : "Sin descuento"]), st.offer, (v) => { st.offer = Number(v); this.change(); })),
      el("div", { class: "rl-group" }, el("b", { text: "Valor de 1 ND" }),
        el("label", { class: "op-check rl-nd" }, nd, "de oro"),
        el("div", { class: "muted small", text: "Lo que te cuesta en oro cada ND. Se usa para calcular las ganancias." })),
      el("div", { class: "rl-group" }, el("b", { text: "Probabilidad supuesta" }),
        el("label", { class: "op-check" }, number(st.chance, 0.01, 33, 0.01, (n) => { st.chance = n; }), "% por casilla especial"),
        el("div", { class: "muted small", text: "6,25 % es 1 de 16 casillas" })),
      el("label", { class: "op-check" }, el("input", { type: "checkbox", checked: st.sound, onchange: (e) => { st.sound = e.target.checked; } }), "Sonido"));
  }

  renderWon() {
    if (this.spin) return;
    const { st } = this;
    const nd = this.ndValue;
    let total = 0;
    let unknown = false;
    for (const [prize, times] of st.won) {
      const value = this.value(prize);
      if (value == null) unknown = true;
      else total += value * times;
    }
    const { principales } = this.prizes;
    const rows = [...st.won].sort((a, b) => principales.includes(b[0]) - principales.includes(a[0]) || b[1] - a[1]);
    this.won.body.replaceChildren(...[
      rows.length ? el("div", { class: "rl-bag" }, rows.map(([prize, times]) => {
        const value = this.value(prize);
        const label = `${this.name(prize)}: ${fmt.format(times)} ${times === 1 ? "vez" : "veces"}${value == null ? "" : `, ${fmt.format(Math.round(value * times))} de oro`}`;
        const cell = this.item(prize, (prize.o[0]?.[1] || 1) * times);
        if (principales.includes(prize)) cell.classList.add("rl-special");
        cell.title = label;
        return cell;
      })) : el("div", { class: "muted", text: "Aún no has girado." }),
      ...(st.spins ? [
        this.row("Gastado", `${fmt.format(st.paid)} ND${nd == null ? "" : ` · ${gold(st.paid * nd)}`}`),
        ...(st.back ? [this.row("ND conseguidos", `${fmt.format(st.back)} ND${nd == null ? "" : ` · ${gold(st.back * nd)}`}`)] : []),
        this.row("Valor de los objetos", gold(total)),
        ...(nd == null ? [] : [this.row("Ganancia", signed(total + (st.back - st.paid) * nd), tone(total + (st.back - st.paid) * nd))]),
        nd == null ? el("div", { class: "op-missing small", text: "Escribe en los ajustes cuánto vale 1 ND para ver la ganancia." }) : null,
        unknown ? el("div", { class: "op-missing small", text: "No se cuentan los premios sin precio." }) : null,
      ] : []),
      el("div", { class: "row" }, el("span", { class: "grow small", text: `${fmt.format(st.spins)} ${st.spins === 1 ? "giro" : "giros"} · ${fmt.format(st.mains)} ${st.mains === 1 ? "recompensa especial" : "recompensas especiales"}` }),
        el("button", { type: "button", text: "Reiniciar", onclick: () => { this.finish(); this.reset(); this.render(); } })),
    ].filter(Boolean));
  }

  renderOdds() {
    const { st, prizes } = this;
    const p = mainChance(st);
    const cost = spinCost(prizes, st);
    const pct = (n) => `${(n * 100).toLocaleString("es", { maximumFractionDigits: 2 })} %`;
    const row = this.row;
    const nd = this.ndValue;
    const spins = (chance) => `${fmt.format(Math.round(1 / chance))} giros · ${fmt.format(Math.round(cost / chance))} ND`;
    const wanted = prizes.principales[Number(st.target)]; // undefined si vale cualquiera
    const one = wanted ? p * wanted.p / 100 : p;
    let worth = 0; // en oro, sin los ND
    let back = 0; // ND que se recuperan de media
    let unknown = 0;
    for (const [list, share] of [[prizes.principales, p], [prizes.otros, 1 - p]]) {
      for (const prize of list) {
        const value = this.value(prize);
        if (value == null) unknown++;
        else worth += value * share * prize.p / 100;
        back += (prize.nd || 0) * share * prize.p / 100;
      }
    }
    this.odds.body.replaceChildren(
      row("Recompensa especial por giro", pct(p)), row("Media hasta una especial", spins(p)),
      ...(wanted ? [row(`${this.name(wanted)}, por giro`, pct(one)), row("Media hasta que salga", spins(one))] : []),
      row(`${wanted ? "Que salga" : "Al menos una especial"} en ${fmt.format(st.tries)} ${st.tries === 1 ? "giro" : "giros"}`, pct(1 - (1 - one) ** st.tries)),
      ...(nd == null ? [row("Valor medio por giro", gold(worth))] : [
        row("Valor medio por giro", gold(worth + back * nd)), row("Coste por giro", gold(cost * nd)),
        row("Ganancia media por giro", signed(worth + (back - cost) * nd), tone(worth + (back - cost) * nd))]),
      unknown ? el("div", { class: "op-missing small", text: `${unknown} ${unknown === 1 ? "premio no tiene" : "premios no tienen"} precio y no ${unknown === 1 ? "cuenta" : "cuentan"} en el valor medio.` }) : "");
  }

  row(label, value, tone = "") {
    return el("div", { class: "op-total" }, el("span", { text: label }), el("b", { class: tone, text: value }));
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