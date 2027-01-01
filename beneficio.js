// Beneficio de crafteo: lo que se gana o se pierde fabricando cada material u objeto y vendiéndolo en el bazar.
// Los precios son los mismos que los de «Materiales y precios»: los guarda y los busca el Optimizer.
import { el, fmt, iconEl, itemInfo } from "./bazar.js";

const SAVED = "gv.beneficio";
const DAYS = [1, 7, 15, 30];             // días de publicación; sin medalla solo 1
const MAX_STACK = 999;                   // unidades por anuncio
const MAX_PRICE = { plain: 2e6, medal: 2e9 };  // precio máximo por unidad
const MAX_TOTAL = { plain: 2e8, medal: 2e9 };  // y por anuncio entero
const SORTS = [["gain", "Ganancia (oro)"], ["percent", "Ganancia (%)"], ["unit", "Ganancia por unidad"], ["cost", "Coste (menor primero)"], ["sale", "Ingresos"], ["name", "Nombre"]];

// Lo que cobra el bazar por vender qty unidades a ese precio: publicar cada anuncio y, sin medalla, el 5 % de la venta.
export function marketFees(price, qty, medal, days) {
  if (!(price > 0) || !(qty > 0)) return { publish: 0, sale: 0, offers: 0 };
  const kind = medal ? "medal" : "plain";
  const stack = Math.min(MAX_STACK, Math.max(1, Math.floor(MAX_TOTAL[kind] / price)));
  const one = (units) => {
    const fee = Math.floor(price * units * (medal ? 0.0005 : 0.005) + 1e-6) * (medal ? days : 1);
    return medal ? Math.min(20000, Math.max(50, fee)) : Math.min(200000, Math.max(500, fee));
  };
  const full = Math.floor(qty / stack);
  const rest = qty % stack;
  return { publish: full * one(stack) + (rest ? one(rest) : 0), sale: medal ? 0 : Math.floor(price * qty * 0.05 + 1e-6), offers: full + (rest ? 1 : 0) };
}

// Las cuentas de los crafteos. recipes: [{ v, q, m: [[material, cantidad]] }], q las unidades que salen; price(v): el de la lista, o null.
export class Costs {
  constructor(recipes, price) {
    this.price = price;
    this.by = new Map();
    for (const r of recipes) this.by.set(r.v, [...(this.by.get(r.v) || []), r]);
    this.memo = new Map();
  }

  // La forma más barata de conseguir una unidad: { cost, recipe } con la receta si sale mejor fabricarla; cost null si falta algún precio.
  best(v, busy = new Set()) {
    if (this.memo.has(v)) return this.memo.get(v);
    const buy = this.price(v);
    let best = { cost: buy, recipe: null };
    if (!busy.has(v)) {
      const inside = new Set(busy).add(v);
      for (const recipe of this.by.get(v) || []) {
        const made = this.craft(recipe, inside).cost;
        if (made != null && (best.cost == null || made / recipe.q < best.cost)) best = { cost: made / recipe.q, recipe };
      }
    }
    if (!busy.size) this.memo.set(v, best); // a medias de una cadena puede faltar lo que se está mirando
    return best;
  }

  // Lo que cuesta fabricar una vez. missing: los materiales directos sin precio.
  craft(recipe, busy = new Set([recipe.v])) {
    let cost = 0;
    const missing = [];
    for (const [v, q] of recipe.m) {
      const one = this.best(v, busy).cost;
      if (one == null) missing.push(v);
      else cost += one * q;
    }
    return { cost: missing.length ? null : cost, missing };
  }
}

// El resultado de fabricar times veces y venderlo todo. market: si se vende en el bazar (si no, no hay tasas).
export function profitOf(recipe, costs, { times, medal, days, market = true }) {
  const { cost: one, missing } = costs.craft(recipe);
  const asked = costs.price(recipe.v);
  const cap = medal ? MAX_PRICE.medal : MAX_PRICE.plain;
  const capped = market && asked > cap;
  const price = capped ? cap : asked;
  const units = recipe.q * times;
  const cost = one == null ? null : one * times;
  const sale = price == null ? null : price * units;
  const fees = market ? marketFees(price, units, medal, days) : { publish: 0, sale: 0, offers: 0 };
  const gain = cost == null || sale == null ? null : sale - fees.publish - fees.sale - cost;
  return { units, price, capped, cost, sale, fees, gain, percent: gain == null || !cost ? null : gain / cost * 100, unit: gain == null ? null : gain / units, missing, noSale: price == null };
}

// Ordena los resultados; los que no se pueden calcular van siempre al final.
export function sortRows(rows, by) {
  const value = { gain: (r) => r.gain, percent: (r) => r.percent, unit: (r) => r.unit, cost: (r) => (r.cost == null ? null : -r.cost), sale: (r) => r.sale }[by];
  const name = (a, b) => a.name.localeCompare(b.name, "es");
  if (!value) return [...rows].sort(name);
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return (x == null) - (y == null) || (a.gain == null) - (b.gain == null) || (x == null ? 0 : y - x) || name(a, b);
  });
}

const whole = (n) => fmt.format(Math.round(n));
const signed = (n) => `${Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : ""}${whole(Math.abs(n))}`;
const signedPercent = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt.format(Math.round(Math.abs(n) * 10) / 10)} %`;
const tone = (n) => (n == null ? "" : Math.round(n) > 0 ? "rl-gain" : Math.round(n) < 0 ? "rl-loss" : "");
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export class Profit {
  constructor(op, page) {
    this.op = op;
    this.page = page;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(SAVED) || "{}") || {}; } catch { /* estaba estropeado: se empieza de cero */ }
    this.st = {
      sort: SORTS.some(([id]) => id === saved.sort) ? saved.sort : "gain",
      groups: Array.isArray(saved.groups) ? saved.groups : [], // los tipos elegidos; ninguno: todos
      medal: !!saved.medal,
      days: DAYS.includes(saved.days) ? saved.days : 30,
      times: 1, text: "", pick: null,
    };
  }

  save() {
    const { sort, groups, medal, days } = this.st;
    localStorage.setItem(SAVED, JSON.stringify({ sort, groups, medal, days }));
  }

  get shown() { return !this.page.classList.contains("hidden"); }

  // recipes: [{ v, q, g: [tipos], m }]; types: los tipos en el orden de los botones. Se llama cada vez que se entra en la página.
  open(recipes, types) {
    if (!this.recipes) {
      this.recipes = recipes;
      this.types = types;
      this.build();
    }
    this.rowsKey = "";
    this.render();
  }

  build() {
    const { st } = this;
    const change = () => { this.save(); this.render(); };
    const select = (label, list, value, onchange) => {
      const box = el("select", { "aria-label": label, onchange: () => onchange(box.value) }, list.map(([id, text]) => el("option", { value: String(id), text })));
      box.value = String(value);
      return box;
    };
    st.groups = st.groups.filter((g) => this.types.includes(g)); // puede haber guardado un tipo que ya no existe
    const typeButton = (id, text, count) => el("button", { type: "button", class: "av-tab", onclick: () => { this.toggleType(id); change(); } },
      el("span", { text }), el("span", { class: "av-tab-count", text: String(count) }));
    this.typeButtons = [["", typeButton("", "Todos", this.recipes.length)], ...this.types.map((g) => [g, typeButton(g, g, this.recipes.filter((r) => r.g.includes(g)).length)])];
    this.server = el("div", { class: "muted small" });
    this.search = el("input", { type: "search", placeholder: "Buscar por nombre o material", "aria-label": "Buscar crafteos por nombre o material", oninput: () => { st.text = this.search.value; this.render(); } });
    this.days = select("Días de publicación", DAYS.map((d) => [d, d === 1 ? "1 día" : `${d} días`]), st.days, (v) => { st.days = Number(v); change(); });
    const medal = el("input", { type: "checkbox", checked: st.medal, onchange: () => { st.medal = medal.checked; change(); } });
    const times = el("input", { type: "number", min: "1", max: "99999", step: "1", value: "1", oninput: () => { st.times = Math.min(99999, Math.max(1, Math.round(Number(times.value)) || 1)); this.render(); } });
    times.addEventListener("change", () => { times.value = String(st.times); });
    this.table = el("tbody");
    this.count = el("div", { class: "muted small", role: "status" });
    this.sideHead = el("div", { class: "op-title", text: "Elige un crafteo" });
    this.summary = el("div", { class: "op-stack" });
    this.rowsBox = el("div", { class: "op-prices" });
    this.reload = el("button", { type: "button", title: "Busca en NosBazar los precios de este crafteo y sustituye los que haya", text: "↻ Actualizar precios", onclick: () => this.op.updatePrices(this.sellable([this.picked])) });
    this.side = el("section", { class: "op-pane" }, this.sideHead, el("div", { class: "op-body" }, this.summary, this.rowsBox, this.op.progressBox(), el("div", { class: "row" }, this.reload)));
    this.page.replaceChildren(
      el("div", { class: "av-head" }, el("b", { text: "⚒ Beneficio de crafteo" })),
      this.server,
      el("div", { class: "av-tabs bn-types", role: "group", "aria-label": "Tipos de crafteo; puedes elegir varios" }, this.typeButtons.map(([, button]) => button)),
      el("div", { class: "bn-bar" },
        this.search,
        el("label", {}, "Ordenar por", select("Ordenar por", SORTS, st.sort, (v) => { st.sort = v; change(); })),
        el("label", {}, "Veces", times),
        el("label", { class: "op-check", title: "Con medalla del bazar: publicar cuesta menos y no se paga el 5 % al vender" }, medal, "Medalla"),
        el("label", {}, "Publicado", this.days),
        el("button", { type: "button", class: "primary", title: "Busca en NosBazar los precios de todos los crafteos que se ven y de sus materiales", text: "↻ Actualizar todos", onclick: () => this.op.updatePrices(this.sellable(this.visible().map((r) => r.recipe))) })),
      el("div", { class: "op-layout" },
        el("div", { class: "op-left" }, el("section", { class: "op-pane" }, el("div", { class: "op-title", text: "Crafteos" }), el("div", { class: "op-body" },
          el("div", { class: "sl-scroll" }, el("table", { class: "sl-table bn-table" }, el("thead", {}, el("tr", {}, ["Objeto", "Coste", "Venta", "Tasas", "Ganancia", "%"].map((t) => el("th", { text: t })))), this.table)),
          this.count,
          el("div", { class: "muted small", text: "Si un material también se puede fabricar, se cuenta lo que salga más barato. Las tasas son las del bazar: sin medalla, el 0,5 % por publicar y el 5 % al vender; con medalla, el 0,05 % por día de publicación." })))),
        el("div", { class: "op-right" }, this.side)));
  }

  // Añade o quita un tipo de los elegidos; «Todos» los quita.
  toggleType(id) {
    const { groups } = this.st;
    this.st.groups = !id ? [] : groups.includes(id) ? groups.filter((g) => g !== id) : [...groups, id];
  }

  // Si el objeto se vende en el bazar; los pergaminos de producción se venden sellados.
  market(v) { return !!this.op.marketItem(v); }

  // Todos los resultados, calculados con los precios de ahora.
  results() {
    const costs = this.costs = new Costs(this.recipes, (v) => this.op.price(v));
    const { times, medal, days } = this.st;
    // Lo que se hace de varias maneras lleva al lado el material que las distingue.
    const label = ({ v, m }) => itemInfo(v).n + (costs.by.get(v).length > 1 ? ` (con ${itemInfo(m[0][0]).n})` : "");
    return this.recipes.map((recipe) => ({ recipe, name: label(recipe), ...profitOf(recipe, costs, { times, medal, days, market: this.market(recipe.v) }) }));
  }

  visible(rows = this.results()) {
    const { groups, text, sort } = this.st;
    const wanted = plain(text.trim());
    return sortRows(rows.filter(({ recipe, name }) => (!groups.length || recipe.g.some((g) => groups.includes(g)))
      && (!wanted || plain(name).includes(wanted) || recipe.m.some(([v]) => plain(itemInfo(v).n).includes(wanted)))), sort);
  }

  // Lo que se enseña de un crafteo: sus materiales y, debajo de cada uno, los de los que también se pueden fabricar.
  lines(recipe) {
    const out = [];
    const seen = new Set([recipe.v]);
    const direct = new Set(recipe.m.map(([v]) => v));
    const walk = (list, depth, times) => {
      for (const [v, q] of list) {
        if (seen.has(v) || (depth && direct.has(v))) continue;
        seen.add(v);
        out.push({ v, q: q * times, depth });
        const inner = this.costs.best(v).recipe || this.costs.by.get(v)?.[0]; // con varias recetas, la que sale mejor
        if (inner) walk(inner.m, depth + 1, q * times / inner.q);
      }
    };
    walk(recipe.m, 0, 1);
    return out;
  }

  // Para actualizar precios: lo fabricado se busca por unidad; los materiales, para la cantidad que hace falta.
  sellable(recipes) {
    const list = new Map();
    const add = (v, q) => { if (this.market(v)) list.set(v, Math.max(Math.ceil(q), list.get(v) || 1)); };
    for (const recipe of recipes) for (const { v, q } of this.lines(recipe)) add(v, q * this.st.times);
    for (const { v } of recipes) if (!list.has(v)) add(v, 1);
    return [...list];
  }

  // Los precios han cambiado desde fuera: lo llama el Optimizer.
  refresh() { if (this.recipes && this.shown) this.render(); }

  render() {
    this.server.textContent = this.op.serverText();
    for (const [id, button] of this.typeButtons) {
      const on = id ? this.st.groups.includes(id) : !this.st.groups.length;
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", String(on));
    }
    this.days.disabled = !this.st.medal;
    this.days.value = String(this.st.medal ? this.st.days : 1);
    const all = this.results();
    const rows = this.visible(all);
    if (!rows.some((r) => r.recipe === this.st.pick)) this.st.pick = rows[0]?.recipe || null;
    this.picked = this.st.pick;
    const focused = this.table.contains(document.activeElement);
    const money = (n) => (n == null ? "-" : whole(n));
    this.table.replaceChildren(...rows.map((r) => {
      const pick = () => { this.st.pick = r.recipe; this.render(); };
      const button = el("button", { type: "button", class: "ghost bn-pick", "aria-pressed": String(r.recipe === this.picked), onclick: (e) => { e?.stopPropagation?.(); pick(); } },
        iconEl(itemInfo(r.recipe.v).i), el("span", { text: `${r.name}${r.units > 1 ? ` × ${fmt.format(r.units)}` : ""}` }));
      return el("tr", { class: r.recipe === this.picked ? "on" : "", onclick: pick },
        el("th", {}, button),
        el("td", { text: money(r.cost) }),
        el("td", { text: money(r.sale) }),
        el("td", { text: r.sale == null ? "-" : whole(r.fees.publish + r.fees.sale) }),
        el("td", { class: tone(r.gain), text: r.gain == null ? "Falta precio" : signed(r.gain) }),
        el("td", { class: tone(r.gain), text: r.percent == null ? "-" : signedPercent(r.percent) }));
    }));
    if (focused) this.table.querySelector(".on button")?.focus(); // las filas se han rehecho
    const missing = rows.filter((r) => r.gain == null).length;
    this.count.textContent = !rows.length ? "Ningún crafteo coincide con lo buscado." : `${fmt.format(rows.length)} ${rows.length === 1 ? "crafteo" : "crafteos"}${missing ? ` · a ${fmt.format(missing)} les falta algún precio` : ""}`;
    this.renderSide(rows.find((r) => r.recipe === this.picked));
  }

  renderSide(result) {
    this.side.classList.toggle("hidden", !result);
    if (!result) { this.rowsKey = ""; return; }
    const { recipe } = result;
    this.sideHead.textContent = result.name;
    // Las filas solo se rehacen si cambian los objetos: así no se pierde lo que se está escribiendo.
    const key = `${this.op.serverId}|${this.recipes.indexOf(recipe)}`;
    if (key !== this.rowsKey) {
      this.rowsKey = key;
      this.sideLines = [{ v: recipe.v, q: recipe.q, product: true, depth: 0 }, ...this.lines(recipe)];
      this.rows = new Map(this.sideLines.map(({ v, q, product, depth }) => {
        const row = this.op.priceRow(v, () => (product ? 1 : Math.ceil(q * this.st.times)), () => this.op.pricesChanged(), { depth });
        row.have.parentElement?.classList.add("hidden"); // aquí no se descuenta lo que se tiene
        return [v, row];
      }));
      const [sale, ...materials] = [...this.rows.values()].map((r) => r.box);
      this.rowsBox.replaceChildren(el("b", { text: "Precio de venta" }), sale, el("b", { text: "Materiales" }), ...materials);
    }
    for (const { v, q, product } of this.sideLines) {
      const row = this.rows.get(v);
      this.op.fillRow(row);
      const price = this.op.price(v);
      if (product) {
        row.need.textContent = `${fmt.format(recipe.q)} por crafteo`;
        row.sum.textContent = price == null ? "-" : whole(price * result.units);
        continue;
      }
      const need = q * this.st.times;
      const { cost, recipe: made } = this.costs.best(v);
      const can = this.costs.by.has(v);
      row.need.textContent = `${fmt.format(Math.round(need * 100) / 100)}${this.st.times > 1 ? " en total" : ""}${!can || cost == null ? "" : made ? ` · mejor fabricarlo, sale a ${whole(cost)}` : " · mejor comprarlo hecho"}`;
      row.sum.textContent = cost == null ? "-" : whole(cost * need);
    }
    const line = (label, text, cls = "") => el("div", { class: "op-total" }, el("span", { text: label }), el("b", { class: cls, text }));
    const { fees } = result;
    const market = this.market(recipe.v);
    const notes = [];
    if (result.capped) notes.push(`${this.st.medal ? "El bazar no deja" : "Sin medalla no se puede"} vender a más de ${fmt.format(result.price)} la unidad: se calcula con ese precio.`);
    if (!market) notes.push("No se vende en el bazar: se calcula sin tasas con el precio que escribas.");
    if (result.noSale) notes.push("Falta el precio de venta.");
    if (result.missing.length) notes.push(`Falta el precio de ${result.missing.map((v) => itemInfo(v).n).join(", ")}.`);
    this.summary.replaceChildren(
      line(`Venta de ${fmt.format(result.units)}`, result.sale == null ? "-" : whole(result.sale)),
      ...(market ? [line(fees.offers > 1 ? `Publicar ${fmt.format(fees.offers)} anuncios` : "Publicar", result.sale == null ? "-" : `−${whole(fees.publish)}`),
        ...(this.st.medal ? [] : [line("Tasa de venta (5 %)", result.sale == null ? "-" : `−${whole(fees.sale)}`)])] : []),
      line("Materiales", result.cost == null ? "-" : `−${whole(result.cost)}`),
      el("div", { class: "op-total big" }, el("span", { text: result.gain < 0 ? "Pérdida" : "Ganancia" }), el("b", { class: tone(result.gain), text: result.gain == null ? "-" : `${signed(result.gain)}${result.percent == null ? "" : ` (${signedPercent(result.percent)})`}` })),
      ...(result.gain != null && result.units > 1 ? [line("Por unidad", signed(Math.abs(result.unit) < 1 ? 0 : result.unit), tone(result.unit))] : []),
      ...notes.map((text) => el("div", { class: "op-missing small", text })));
    this.reload.classList.toggle("hidden", !this.sellable([recipe]).length);
  }
}
