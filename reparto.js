// Reparto del loot: lo que ha recogido cada uno del grupo en unos mapas, lo que le toca y quién tiene que dar qué a quién.
// La otra pestaña saca el bono de oro de lo que se ve en el juego: [oro del suelo] + [extra del bono].
import { allItems, el, fillSelect, fmt, iconEl, itemInfo, localReady, matchNames, suggestField } from "./bazar.js";
import { MapPicker, failed, loadMapDrops, loadMaps, pane } from "./mapas.js";
import { loadMonsters } from "./monstruos.js";
import { parsePrice } from "./avisos.js";

const SAVED = "gv.reparto";
const GOLD = 1046;
const SEED = 1012; // la Semilla del poder cae en todas partes: sale siempre
const BOUND = new Set([1114]); // la tarjeta del especialista de la recarga: no se puede dar a otro
const MEMBERS = [2, 10];
const MAX_HISTORY = 50;
const MAX_BONUS = 2; // 200 %
const byName = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const join = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}` : names[0] || "");

// ---------------------------------------------------------------- las cuentas
// El bono escrito, en tanto por uno: «50%» y «0,5» son lo mismo. Sin % y hasta 2 es un multiplicador; por encima, un porcentaje.
// unit, «%» o «x», obliga a una de las dos cosas. 0 si está vacío, NaN si no se entiende o pasa del 200 %.
export function parseBonus(text, unit) {
  const s = text.replace(/\s/g, "").replace(/[,'’´]/, ".").replace(/^[x×](?=\d)/i, "");
  if (!s) return 0;
  const m = /^(\d+(?:\.\d+)?)(%?)$/.exec(s);
  if (!m) return NaN;
  const n = m[2] || unit === "%" || (!unit && Number(m[1]) > MAX_BONUS) ? Number(m[1]) / 100 : Number(m[1]);
  return n <= MAX_BONUS ? n : NaN;
}

// El oro escrito. «500 + 250», como sale en el juego, da también el bono: { total, bonus }. total es NaN si no se entiende.
export function parseGold(text) {
  if (!text.trim()) return { total: 0 };
  const parts = text.split("+").map(parsePrice);
  if (parts.length > 2 || parts.some(Number.isNaN)) return { total: NaN };
  return parts.length === 1 ? { total: parts[0] } : { total: parts[0] + parts[1], bonus: parts[0] ? parts[1] / parts[0] : 0 };
}

// El oro de un miembro: { total, ground, extra, rate, bad }. Lo que ha escrito es lo del suelo y el bono se suma; con has, ya va dentro y se descuenta.
export function goldOf({ gold = "", bonus = "", unit, has }) {
  const typed = parseGold(gold), rate = typed.bonus ?? parseBonus(bonus, unit);
  const bad = Number.isNaN(typed.total) ? "No entiendo el oro" : Number.isNaN(rate) ? `El bono va de 0 a ${unit === "x" ? "2" : "200 %"}` : rate > MAX_BONUS ? "Pasa del 200 %" : "";
  const n = typed.total || 0, by = rate || 0, whole = has || typed.bonus != null;
  const ground = whole ? Math.round(n / (1 + by)) : n;
  const total = whole ? n : n + Math.floor(n * by + 1e-6);
  return { total, ground, extra: total - ground, rate: by, bad };
}

// Al salir de una casilla de oro, pone los puntos de los miles si solo lleva cifras.
const dotted = (input) => { if (/^[\d\s+]+$/.test(input.value)) input.value = input.value.replace(/\d{4,}/g, (n) => fmt.format(Number(n))); };

// Reparte a partes iguales lo que tiene cada uno: { total, each, left, give: [[de, a, cuánto]], keep: lo que tiene cada uno al final }.
// Lo que no se puede dividir se lo queda quien ya lo tenía.
export function splitLoot(amounts) {
  const total = amounts.reduce((a, b) => a + b, 0);
  const each = Math.floor(total / amounts.length);
  const keep = [...amounts];
  const give = [];
  for (let to = 0; to < keep.length; to++) for (let from = 0; from < keep.length && keep[to] < each; from++) {
    const n = Math.min(keep[from] - each, each - keep[to]);
    if (n <= 0) continue;
    keep[from] -= n;
    keep[to] += n;
    give.push([from, to, n]);
  }
  return { total, each, left: total - each * amounts.length, give, keep };
}

const leftOver = ({ left }) => `${left === 1 ? "sobra" : "sobran"} ${fmt.format(left)}`;
const percent = (n) => `${fmt.format(Math.round(n * 1000) / 10)} %`;

// ---------------------------------------------------------------- la página
export class Loot {
  constructor(sheets, pages, page) {
    this.sheets = sheets;
    this.page = page;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch { /* estropeado: se empieza de cero */ }
    this.st = { maps: [], extra: [], hidden: [], history: [], withTrades: false, members: [{}, {}, {}], tab: "split", ...saved };
    if (this.st.noHeals) { this.st.hidden = this.st.hidden.filter((v) => v < 1002 || v > 1004); delete this.st.noHeals; } // las pociones de curación ya no están entre los drops
    for (const m of this.st.members) {
      m.got ||= {};
      if (!m.unit && m.gold && m.bonus) m.has = true; // antes, lo escrito llevaba siempre el bono
      m.unit ||= m.bonus && !m.bonus.includes("%") && parseBonus(m.bonus) === parseBonus(m.bonus, "x") ? "x" : "%"; // lo guardado antes no lo decía
    }
    this.text = "";
    pages.add("reparto", { box: page, open: () => this.open() });
  }

  save() { try { localStorage.setItem(SAVED, JSON.stringify(this.st)); } catch { /* sin sitio: se queda sin guardar */ } }

  nameOf(i, { members } = this.st) { return members[i].name?.trim() || `Miembro ${i + 1}`; }

  async open() {
    if (this.table) return true;
    try { [this.maps, this.mobs, this.drops] = await Promise.all([loadMaps(), loadMonsters(), loadMapDrops()]); await localReady; } catch (e) {
      this.page.replaceChildren(...failed("Reparto de loot", `${e.message} Sal de esta página y vuelve a entrar.`));
      return true;
    }
    const { st } = this;
    const usable = (map) => map.mobs.length || this.drops.of.has(map.id);
    st.maps = st.maps.filter((id) => this.maps.byId.has(id) && usable(this.maps.byId.get(id)));
    const picker = this.picker = new MapPicker({ id: "ltMaps", maps: this.maps, mobs: this.mobs, usable, picked: st.maps, onChange: (ids) => { st.maps = ids; this.render(); } });
    this.table = el("div", { class: "sl-scroll lt-scroll" });
    this.goldTable = el("div", { class: "sl-scroll" });
    this.result = el("div", { class: "lt-result" });
    this.past = el("div", { class: "lt-past" });
    this.restore = el("button", { type: "button", onclick: () => { st.hidden = []; this.render(); } });
    this.resetSaid = el("span", { class: "small muted", role: "status" });
    this.size = el("span", { class: "sl-step" });
    const search = el("input", { type: "search", placeholder: "Buscar en la lista", "aria-label": "Buscar en la lista de objetos", oninput: () => { this.text = search.value; this.filter(); } });
    const only = el("input", { type: "checkbox", onchange: () => { this.only = only.checked; this.filter(); } });
    const panes = {
      split: el("div", { class: "lt-tab" }, pane("Mapas en los que habéis farmeado", picker.box),
        pane("Grupo", el("div", { class: "bn-bar" }, "Sois", this.size, el("button", { type: "button", class: "op-button", text: "Vaciar y guardar en el historial", onclick: () => this.reset() }), this.resetSaid),
          el("div", { class: "small muted", text: "Vacía el oro y los objetos para empezar otra sesión. El grupo se queda como está." })),
        pane("Oro", el("div", { class: "small muted", text: "Se reparte todo el oro, con el bono de cada uno. Escribe el oro del suelo y tu bono se suma; marca «Ya lleva el bono» si lo que escribes es lo que recibiste. También puedes escribirlo como sale en el juego: 500 + 250." }), this.goldTable),
        pane("Objetos", el("div", { class: "bn-bar lt-bar" }, search, this.addField(), el("label", { class: "op-check" }, only, "Solo lo apuntado"), this.restore), this.table),
        pane("Reparto", this.result), pane("Historial", this.past)),
      bonus: el("div", { class: "lt-tab" }, this.bonusPane()),
    };
    const tabs = [["split", "Repartir el loot"], ["bonus", "Bono de oro"]].map(([key, text]) => [key, el("button", { type: "button", class: "av-tab", text, onclick: () => choose(key) })]);
    const choose = (key) => {
      st.tab = key;
      for (const [k, button] of tabs) { button.classList.toggle("on", k === key); button.setAttribute("aria-pressed", String(k === key)); panes[k].classList.toggle("hidden", k !== key); }
      this.save();
    };
    this.page.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Reparto de loot" })), el("div", { class: "av-tabs" }, tabs.map(([, button]) => button)), panes.split, panes.bonus);
    choose(panes[st.tab] ? st.tab : "split");
    this.render();
    return true;
  }

  // Para apuntar algo que no cae en los mapas elegidos.
  addField() {
    const all = allItems().filter(({ v }) => !BOUND.has(v));
    const input = el("input", { type: "text", placeholder: "Añadir otro objeto", autocomplete: "off" });
    const { box, open, close } = suggestField(input, {
      id: "ltItems", label: "Añadir otro objeto", listLabel: "Objetos que coinciden",
      find: (text) => matchNames(all, text),
      row: ({ v, n }) => [iconEl(itemInfo(v).i), el("span", { text: n })],
      choose: ({ v }) => {
        input.value = "";
        this.st.hidden = this.st.hidden.filter((x) => x !== v);
        if (v !== GOLD && v !== SEED && !this.st.extra.includes(v)) this.st.extra.push(v);
        this.render();
        this.rows.find((r) => r.v === v)?.row.scrollIntoView?.({ block: "nearest" });
      },
    });
    input.addEventListener("input", () => (input.value.trim() ? open() : close()));
    input.addEventListener("blur", close);
    return box;
  }

  // Guarda el reparto en el historial y deja el oro y los objetos a cero; los nombres y los bonos se quedan.
  reset() {
    const kept = this.keep();
    for (const m of this.st.members) { m.got = {}; m.gold = ""; }
    this.resetSaid.textContent = kept ? "Guardado en el historial." : "No había nada apuntado.";
    this.render();
  }

  // Apunta en el historial lo que hay ahora. Devuelve si había algo.
  keep() {
    const { st } = this;
    if (!this.split().length) return false;
    st.history = [{ at: Date.now(), maps: [...st.maps], members: st.members.map((m) => ({ ...m, got: { ...m.got } })) }, ...st.history].slice(0, MAX_HISTORY);
    return true;
  }

  // Quita un objeto de la lista, con lo apuntado.
  hide(v) {
    const { st } = this;
    for (const m of st.members) delete m.got[v];
    st.extra = st.extra.filter((x) => x !== v);
    if (!st.hidden.includes(v)) st.hidden.push(v);
    this.render();
  }

  // Los objetos de la lista, por grupos: [[título, [objeto]]]. Lo apuntado de un mapa que ya no está elegido sigue saliendo.
  groups() {
    const { st } = this;
    const seen = new Set([GOLD, SEED, ...BOUND, ...st.hidden]);
    const fresh = (list) => [...new Set(list)].filter((v) => !seen.has(v) && seen.add(v)).sort((a, b) => byName.compare(itemInfo(a).n, itemInfo(b).n));
    const maps = st.maps.map((id) => this.maps.byId.get(id));
    const drops = maps.map(({ id }) => this.drops.of.get(id)).filter(Boolean);
    const mobs = maps.flatMap((map) => map.mobs.flatMap(([id]) => this.mobs.byId.get(id).drops.map((d) => d.item)));
    const own = fresh(mobs), ofMap = fresh(drops.flatMap((d) => [...d.own, ...d.common]));
    const noted = st.members.flatMap((m) => Object.keys(m.got).filter((v) => m.got[v]).map(Number));
    return [["Añadidos por ti", fresh([...st.extra, ...noted])], ["De los monstruos", own], ["Comunes de la zona", [...(st.hidden.includes(SEED) ? [] : [SEED]), ...ofMap]]].filter(([, list]) => list.length);
  }

  render() {
    const { st } = this;
    const resize = (n) => { while (st.members.length < n) st.members.push({ got: {}, unit: "%" }); st.members.length = n; this.render(); };
    const count = st.members.length;
    this.size.replaceChildren(el("button", { type: "button", text: "−", "aria-label": "Uno menos", disabled: count <= MEMBERS[0], onclick: () => resize(count - 1) }), el("b", { text: String(count) }),
      el("button", { type: "button", text: "+", "aria-label": "Uno más", disabled: count >= MEMBERS[1], onclick: () => resize(count + 1) }));
    this.heads = [];
    this.goldNotes = st.members.map(() => el("td", { class: "small" }));
    const gold = st.members.map((m, i) => {
      const input = el("input", { type: "text", class: "lt-gold", value: m.gold || "", placeholder: "0", autocomplete: "off", "aria-label": `Oro de ${this.nameOf(i)}`, oninput: () => { m.gold = input.value; this.update(); }, onblur: () => { dotted(input); m.gold = input.value; } });
      const has = el("input", { type: "checkbox", onchange: () => { m.has = has.checked; this.update(); } });
      has.checked = !!m.has;
      const unit = el("select", { "aria-label": `Cómo escribes el bono de ${this.nameOf(i)}`, onchange: () => { m.unit = unit.value; hint(); this.update(); } });
      fillSelect(unit, [["%", "% (0 a 200)"], ["x", "× (0 a 2)"]], m.unit || "%");
      const hint = () => { bonus.placeholder = m.unit === "x" ? "1,5" : "150"; };
      const bonus = el("input", { type: "text", class: "lt-bonus", value: m.bonus || "", autocomplete: "off", "aria-label": `Bono de oro de ${this.nameOf(i)}`, oninput: () => { m.bonus = bonus.value; this.update(); } });
      hint();
      const name = el("input", { type: "text", class: "lt-name", value: m.name || "", placeholder: `Miembro ${i + 1}`, maxlength: 20, autocomplete: "off", "aria-label": `Nombre del miembro ${i + 1}`, oninput: () => { m.name = name.value; for (const [k, head] of this.heads) if (k === i) head.textContent = this.nameOf(i); this.update(); } });
      return el("tr", {}, el("th", {}, name), el("td", {}, input), el("td", {}, el("span", { class: "lt-rate" }, el("label", { class: "op-check small lt-has" }, "Ya lleva el bono", has), bonus, unit)), this.goldNotes[i]);
    });
    this.goldTable.replaceChildren(el("table", { class: "sl-table" }, el("thead", {}, el("tr", {}, ["Nombre", "Oro", "Bono de oro", "Del suelo + extra = total"].map((text) => el("th", { text })))), el("tbody", {}, gold)));

    this.rows = [];
    const head = (i) => { const cell = el("th", { text: this.nameOf(i) }); this.heads.push([i, cell]); return cell; };
    const line = (v) => {
      const { n, i: icon } = itemInfo(v);
      const sum = el("td", { class: "lt-sum" });
      const cells = st.members.map((m, i) => {
        const input = el("input", { type: "number", min: 0, step: 1, placeholder: "0", value: m.got[v] || "", "aria-label": `${n}: ${this.nameOf(i)}`, oninput: () => {
          const q = Math.max(0, Math.floor(Number(input.value) || 0));
          if (q) m.got[v] = q; else delete m.got[v];
          this.update();
        } });
        return el("td", {}, input);
      });
      const row = el("tr", {}, el("td", {}, el("button", { type: "button", class: "lt-hide", text: "✕", title: "Quitar de la lista", "aria-label": `Quitar de la lista: ${n}`, onclick: () => this.hide(v) })),
        el("th", {}, el("button", { type: "button", class: "ts-item", title: `${n}: ver su ficha`, onclick: () => this.sheets.open(v) }, iconEl(icon), el("span", { text: n }))), cells, sum);
      this.rows.push({ v, key: plain(n), row, sum });
      return row;
    };
    const groups = this.groups().map(([title, list]) => el("tbody", {}, el("tr", { class: "sl-compare-group" }, el("th", { colspan: count + 3, text: title })), list.map(line)));
    this.table.replaceChildren(groups.length ? el("table", { class: "sl-table lt-items" }, el("thead", {}, el("tr", {}, el("th", { text: "Quitar" }), el("th", { class: "lt-object", text: "Objeto" }), st.members.map((_, i) => head(i)), el("th", { text: "Total" }))), groups)
      : el("div", { class: "muted", text: "No queda ningún objeto en la lista." }),
    ...(st.maps.length ? [] : [el("div", { class: "muted lt-empty", text: "Elige los mapas y aquí saldrá todo lo que puede caer en ellos." })]));
    this.restore.textContent = `Volver a mostrar los quitados (${st.hidden.length})`;
    this.restore.classList.toggle("hidden", !st.hidden.length);
    this.filter();
    this.update();
    this.renderPast();
  }

  filter() {
    const words = plain(this.text.trim()).split(/\s+/);
    for (const { v, key, row } of this.rows) row.classList.toggle("hidden", !words.every((w) => key.includes(w)) || (!!this.only && !this.st.members.some((m) => m.got[v])));
    for (const body of this.table.querySelectorAll?.("tbody") || []) body.classList.toggle("hidden", ![...body.rows].slice(1).some((r) => !r.classList.contains("hidden")));
  }

  // Lo que se reparte: [{ v, name, total, each, left, give, keep }], el oro primero.
  split(st = this.st) {
    const lines = [{ v: GOLD, name: "oro", ...splitLoot(st.members.map((m) => goldOf(m).total)) }];
    for (const v of new Set(st.members.flatMap((m) => Object.keys(m.got).map(Number)).filter((v) => !BOUND.has(v)))) lines.push({ v, name: itemInfo(v).n, ...splitLoot(st.members.map((m) => m.got[v] || 0)) });
    return lines.filter(({ total }) => total).sort((a, b) => (b.v === GOLD) - (a.v === GOLD) || byName.compare(a.name, b.name));
  }

  // Quién da qué a quién: [[de, a, [línea, cuánto]…]].
  trades(lines) {
    const pairs = new Map();
    for (const line of lines) for (const [from, to, n] of line.give) {
      const key = `${from}-${to}`;
      if (!pairs.has(key)) pairs.set(key, [from, to]);
      pairs.get(key).push([line, n]);
    }
    return [...pairs.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  // Quién se queda lo que no se puede dividir.
  leftText(line) {
    if (!line.left) return "";
    const who = line.keep.flatMap((n, i) => (n > line.each ? [this.nameOf(i)] : []));
    return `${leftOver(line)} (${line.left === 1 ? "lo" : "los"} tiene${who.length > 1 ? "n" : ""} ${join(who)})`;
  }

  update() {
    const { st } = this;
    st.members.forEach((m, i) => {
      const { total, ground, extra, rate, bad } = goldOf(m);
      const note = this.goldNotes[i];
      note.textContent = bad || (total ? `${fmt.format(ground)} + ${fmt.format(extra)} = ${fmt.format(total)}${rate ? ` (${percent(rate)})` : ""}` : "");
      note.className = bad ? "small danger-text" : "small";
    });
    for (const { v, sum } of this.rows) sum.textContent = fmt.format(st.members.reduce((n, m) => n + (m.got[v] || 0), 0));
    if (this.only) this.filter();
    this.renderResult();
    this.save();
  }

  renderResult() {
    const { st } = this;
    const lines = this.split();
    if (!lines.length) { this.result.replaceChildren(el("div", { class: "muted", text: "Apunta el oro o algún objeto para ver el reparto." })); return; }
    const trades = this.trades(lines);
    const thing = (line, n, extra) => el("div", { class: "lt-thing" }, iconEl(itemInfo(line.v).i), el("span", {}, el("b", { text: fmt.format(n) }), line.v === GOLD ? " de oro" : ` × ${line.name}`, extra ? el("span", { class: "muted small", text: ` ${extra}` }) : null));
    const withTrades = el("input", { type: "checkbox", onchange: () => { st.withTrades = withTrades.checked; this.save(); } });
    withTrades.checked = st.withTrades;
    const open = this.result.querySelector?.("details")?.open; // sigue como lo dejó
    this.result.replaceChildren(
      el("h3", { text: "Cada uno se lleva" }),
      el("div", { class: "lt-things" }, lines.map((line) => thing(line, line.each, [`de ${fmt.format(line.total)}`, this.leftText(line)].filter(Boolean).join("; ")))),
      el("details", { class: "lt-who", open: open ? "" : null }, el("summary", { text: "Quién da qué a quién" }), ...(trades.length ? trades.map(([from, to, ...list]) => el("div", { class: "lt-trade" }, el("div", {}, el("b", { text: this.nameOf(from) }), " da a ", el("b", { text: this.nameOf(to) })), el("div", { class: "lt-things" }, list.map(([line, n]) => thing(line, n)))))
        : [el("div", { class: "muted", text: "Nadie tiene que dar nada: ya está repartido." })])),
      el("div", { class: "row lt-copy" }, ...this.copyButton("Copiar el resumen", () => this.summary()), el("label", { class: "op-check" }, withTrades, "Copiar también quién da qué a quién")));
  }

  // El botón de copiar y su aviso. Si el navegador no deja, sale el texto para copiarlo a mano.
  copyButton(text, summary) {
    const said = el("span", { class: "small muted", role: "status" });
    return [el("button", { type: "button", class: "op-button", text, onclick: async () => {
      try { await navigator.clipboard.writeText(summary()); said.textContent = "Copiado."; } catch { said.replaceChildren(el("textarea", { readonly: "", rows: 8, text: summary() })); }
    } }), said];
  }

  renderPast() {
    const { st } = this;
    const drop = (entry) => { st.history = st.history.filter((x) => x !== entry); };
    this.past.replaceChildren(...(st.history.length ? st.history.map((entry) => {
      const lines = this.split(entry);
      const gold = lines.find(({ v }) => v === GOLD)?.total || 0, items = lines.filter(({ v }) => v !== GOLD).length;
      const maps = entry.maps.map((id) => this.maps.byId.get(id)?.name).filter(Boolean);
      return el("details", { class: "lt-who" },
        el("summary", {}, el("b", { text: new Date(entry.at).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) }), ` · ${maps.length ? `${join(maps)} · ` : ""}${fmt.format(gold)} de oro y ${items === 1 ? "1 objeto" : `${items} objetos`}`),
        el("pre", { class: "lt-text", text: this.summary(entry, true) }),
        el("div", { class: "row" }, ...this.copyButton("Copiar", () => this.summary(entry)),
          el("button", { type: "button", text: "Recuperar", title: "Vuelve a ponerlo en la tabla. Lo que haya ahora se guarda en el historial.", onclick: () => {
            this.keep();
            drop(entry);
            st.members = entry.members.map((m) => ({ ...m, got: { ...m.got } }));
            st.hidden = st.hidden.filter((v) => !st.members.some((m) => m.got[v]));
            st.maps = entry.maps.filter((id) => this.maps.byId.has(id));
            this.picker.set(st.maps);
            this.render();
          } }),
          el("button", { type: "button", text: "Borrar", onclick: () => { drop(entry); this.save(); this.renderPast(); } })));
    }) : [el("div", { class: "muted", text: "Aquí se guardan los repartos cuando vacías la tabla." })]));
  }

  // El reparto en texto, para pegarlo en un chat.
  summary(st = this.st, withTrades = this.st.withTrades) {
    const lines = this.split(st);
    const amount = (line, n) => `${fmt.format(n)} ${line.v === GOLD ? "de oro" : `× ${line.name}`}`;
    const maps = st.maps.map((id) => this.maps.byId.get(id)?.name).filter(Boolean);
    return [
      `Reparto de loot${maps.length ? `: ${join(maps)}` : ""}`,
      `Entre ${st.members.length}: ${join(st.members.map((_, i) => this.nameOf(i, st)))}`,
      "", "Cada uno se lleva:",
      ...lines.map((line) => `- ${amount(line, line.each)} (de ${fmt.format(line.total)}${line.left ? `; ${leftOver(line)}` : ""})`),
      ...(withTrades ? this.trades(lines) : []).flatMap(([from, to, ...list]) => ["", `${this.nameOf(from, st)} da a ${this.nameOf(to, st)}:`, ...list.map(([line, n]) => `- ${amount(line, n)}`)]),
    ].join("\n");
  }

  bonusPane() {
    const text = (label, placeholder) => el("input", { type: "text", placeholder, autocomplete: "off", "aria-label": label, oninput: () => show() });
    const money = (...args) => { const input = text(...args); input.addEventListener("blur", () => dotted(input)); return input; };
    const ground = money("Oro del suelo", "500"), extra = money("Oro extra", "250");
    const base = money("Oro del suelo", "500"), bonus = text("Bono", "50 % o 0,5");
    const found = el("div", { class: "lt-answer", role: "status" }), made = el("div", { class: "lt-answer", role: "status" });
    const say = (box, main, note = "", bad = false) => box.replaceChildren(el("b", { class: bad ? "danger-text" : null, text: main }), el("span", { class: "small muted", text: note }));
    const show = () => {
      const typed = parseGold(ground.value), b = parsePrice(extra.value);
      // También vale pegar «500 + 250» en la primera casilla.
      const [floor, plus] = typed.bonus != null ? [typed.total / (1 + typed.bonus), typed.total - typed.total / (1 + typed.bonus)] : [typed.total, b];
      if (!ground.value.trim() || (typed.bonus == null && !extra.value.trim())) say(found, "", "Escribe las dos cantidades que salen al recoger el oro.");
      else if (!(floor > 0) || Number.isNaN(plus)) say(found, "No entiendo esas cantidades", "", true);
      else {
        const rate = plus / floor;
        say(found, `Tu bono es del ${percent(rate)}`, `Multiplicador: ${fmt.format(Math.round(rate * 1000) / 1000)}. En total recoges ${fmt.format(Math.round(floor + plus))}.`);
        if (rate > MAX_BONUS + 0.005) say(found, `Sale un ${percent(rate)}`, "El máximo es 200 %: revisa las cantidades.", true);
      }
      const from = parseGold(base.value).total, rate = parseBonus(bonus.value);
      if (!base.value.trim() || !bonus.value.trim()) say(made, "", "Escribe el oro del suelo y tu bono.");
      else if (Number.isNaN(from)) say(made, "No entiendo el oro", "", true);
      else if (Number.isNaN(rate)) say(made, "El bono va de 0 a 200 %", "", true);
      else say(made, `${fmt.format(from)} + ${fmt.format(Math.floor(from * rate + 1e-6))}`, `Con un bono del ${percent(rate)} recoges ${fmt.format(from + Math.floor(from * rate + 1e-6))} en total.`);
    };
    show();
    const field = (label, input) => el("label", { class: "dm-field" }, label, input);
    return [pane("¿Cuánto bono de oro tienes?", el("div", { class: "small muted", text: "Al recoger oro el juego dice [oro del suelo] + [extra de tu bono]." }), el("div", { class: "lt-sumline" }, field("Oro del suelo", ground), el("b", { text: "+" }), field("Extra", extra)), found),
      pane("¿Cuánto oro extra da un bono?", el("div", { class: "lt-sumline" }, field("Oro del suelo", base), el("b", { text: "×" }), field("Bono", bonus)), made)];
  }
}
