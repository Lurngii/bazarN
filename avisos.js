// Avisos: búsquedas que se repiten cada cierto tiempo y avisan cuando aparece algo que cumple lo pedido.
// Funcionan mientras la app esté abierta (también minimizada). Se guardan en IndexedDB, en este ordenador.
import { LOCAL_APP, apiSearch, containedVnum, contentName, nameMatches, dbSetting, el, fillSelect, fmt, iconEl, itemInfo, loadItems, matchesLocal, sleep, vnumsOf } from "./bazar.js";

const MAX_ALERTS = 30;            // entre todas las pestañas; se revisan de uno en uno
const MAX_TABS = 20;
const NEW_TAB = "nueva";          // opción «Nueva pestaña…» al crear un aviso
const MAX_PAGES = 10;             // páginas por rareza en cada revisión, para no cargar a NosBazar
const MAX_PAGES_CONTENT = 30;     // buscando un contenido concreto hay que mirar más: el bazar no filtra por él
const MAX_HITS = 200;             // coincidencias que se guardan de cada aviso
const TICK_MS = 15000;
const FORGET_MS = 24 * 3600000;   // un anuncio que lleva un día sin verse se olvida y puede volver a avisar
const INTERVALS = [[5, "5 minutos"], [10, "10 minutos"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [180, "3 horas"]];

const PRICE_MODES = [
  ["any", "Aparezca algo con estas características (sin precio)"],
  ["below", "Aparezca por debajo de un precio"],
  ["above", "Aparezca por encima de un precio"],
  ["min", "El más barato suba por encima de un precio"],
  ["range", "El más barato baje o suba de una franja"],
];
// Estos dos no miran cada anuncio, sino cómo se mueve el precio del más barato.
const followsCheapest = ({ mode }) => mode === "min" || mode === "range";

// Dónde está el más barato respecto a lo pedido: «in» es lo normal y lo demás avisa.
const zoneOf = ({ mode, price, priceTo }, item) => (item.bazar_price > (mode === "range" ? priceTo : price) ? "above"
  : mode === "range" && item.bazar_price < price ? "below" : "in");

// ---------------------------------------------------------------- precios
// «1.200.000», «500k», «1,5kk»…
export function parsePrice(text) {
  const s = text.trim().toLowerCase().replace(/\s/g, "");
  const m = /^(\d+(?:[.,]\d+)?)(k{1,3}|m)$/.exec(s);
  // En «1.500k» el punto separa miles; en «1,5kk», decimales.
  const number = (n) => Number(/[.,]\d{3}$/.test(n) ? n.replace(/\D/g, "") : n.replace(",", "."));
  if (m) return Math.round(number(m[1]) * (m[2] === "m" ? 1e6 : 1000 ** m[2].length));
  return /^\d[\d.,]*$/.test(s) ? Number(s.replace(/\D/g, "")) : NaN;
}

const priceText = ({ mode, price, priceTo }) => (mode === "any" ? "cuando aparezca, a cualquier precio"
  : mode === "range" ? `cuando el más barato salga de la franja ${fmt.format(price)} – ${fmt.format(priceTo)}`
  : `${{ below: "por debajo de", above: "por encima de", min: "cuando el más barato supere" }[mode]} ${fmt.format(price)}`);

const priceOk = ({ mode, price }, item) => (mode === "below" ? item.bazar_price < price : mode === "above" ? item.bazar_price > price : true);

// Los anuncios no traen un número propio: se reconocen por vendedor, objeto, precio y características.
function itemKey(it) {
  const text = [it.owner_name, it.item_vnum, it.bazar_price, JSON.stringify(it.data ?? null)].join("|");
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) {
    a = (Math.imul(a, 33) ^ text.charCodeAt(i)) >>> 0;
    b = (Math.imul(b, 31) ^ text.charCodeAt(i)) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

const pagesFor = (a) => (a.search.inside?.length || a.search.filters.sp?.name || a.search.filters.sp?.card > 0 ? MAX_PAGES_CONTENT : MAX_PAGES);

// Una especialista se nombra sola; de mascotas, compañeros y monturas se dice también la perla.
const nameOf = (it) => {
  const own = itemInfo(it.item_vnum).n;
  const inside = contentName(it);
  if (!inside || inside === own) return own;
  return /specialist$/.test(it.data?.kind) ? inside : `${inside} (${own})`;
};

function ago(time) {
  const min = Math.round((Date.now() - time) / 60000);
  return min < 1 ? "ahora mismo" : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
}

// ---------------------------------------------------------------- sonido
// Los sonidos incluidos se generan aquí: [nota en Hz, inicio y duración en segundos].
const TONES = {
  bell: { type: "sine", notes: [[880, 0, 0.5], [1318.5, 0.14, 0.7], [1760, 0.28, 0.9]] },
  coin: { type: "square", notes: [[987.8, 0, 0.09], [1318.5, 0.09, 0.45]] },
  alarm: { type: "triangle", notes: [[740, 0, 0.18], [988, 0.2, 0.18], [740, 0.4, 0.18], [988, 0.6, 0.3]] },
};
export const SOUNDS = [["bell", "Campanilla (por defecto)"], ["coin", "Moneda"], ["alarm", "Alarma"], ["custom", "Mi sonido"], ["none", "Sin sonido"]];
const SAME = "general"; // en una pestaña: el sonido general, el de «Todos»
const MAX_SOUND_BYTES = 5 * 1024 * 1024;

// Lo que suena en una pestaña: lo suyo y, si no ha elegido nada, lo general. file: dónde está guardado su archivo.
export function soundOf(settings, tab) {
  const own = !!tab?.sound;
  return {
    sound: own ? tab.sound : settings.sound,
    soundName: own ? tab.soundName || "" : settings.soundName,
    volume: tab?.volume ?? settings.volume,
    file: own ? `sonido-${tab.id}` : "sonido",
  };
}

let audio = null;
const audioContext = () => audio ||= new AudioContext();
// El navegador solo deja sonar tras una primera pulsación en la página (el .exe no tiene ese límite).
document.addEventListener("pointerdown", () => audioContext().resume(), { once: true });

export async function playSound({ sound, volume, file }) {
  if (sound === "none") return;
  const ctx = audioContext();
  if (ctx.state === "suspended") await Promise.race([ctx.resume(), sleep(500)]);
  const master = ctx.createGain();
  master.gain.value = volume / 100;
  master.connect(ctx.destination);
  if (sound === "custom") {
    const saved = await dbSetting(file);
    if (saved) {
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await saved.file.arrayBuffer());
      source.connect(master);
      source.start();
      source.stop(ctx.currentTime + 15); // por si han elegido una canción entera
      return;
    }
  }
  const { type, notes } = TONES[sound] || TONES.bell;
  for (const [hz, start, length] of notes) {
    const t = ctx.currentTime + 0.03 + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(type === "square" ? 0.15 : 0.4, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
}

// ---------------------------------------------------------------- avisos
export class Alerts {
  constructor(view, root) {
    this.view = view;
    this.list = [];
    this.tabs = [];        // pestañas del usuario: { id, name } y, si tienen sonido propio, { sound, volume, soundName }. Cada aviso guarda en «tab» la suya, o nada
    this.settings = { sound: "bell", volume: 70, soundName: "", tab: "" }; // tab: la pestaña abierta («» es Todos)
    this.ready = false;
    this.leader = false;   // solo una ventana hace las búsquedas
    this.desktop = false;  // abierta desde el .exe: Windows avisa a través de él
    this.running = null;
    this.build(root);
    view.onCreateAlert = () => this.openEditor();
    this.start();
  }

  async start() {
    await this.load();
    this.render();
    const lead = async () => {
      await this.load(); // otra ventana puede haberlos cambiado
      this.leader = true;
      this.desktop = await this.tellDesktop("", "", this.unread);
      this.render();
      this.tick();
      return new Promise(() => {}); // el turno se conserva hasta cerrar la ventana
    };
    if (navigator.locks) navigator.locks.request("bazar-avisos", lead);
    else lead();
    setInterval(() => this.tick(), TICK_MS);
  }

  async load() {
    try {
      this.list = (await dbSetting("avisos")) || [];
      this.tabs = (await dbSetting("avisos-pestanas")) || [];
      this.settings = { ...this.settings, ...(await dbSetting("avisos-ajustes")) };
    } catch (e) {
      console.warn("No puedo leer los avisos:", e);
    }
    this.ready = true;
  }

  save() {
    dbSetting("avisos", this.list).catch((e) => console.warn("No puedo guardar los avisos:", e));
  }

  saveSettings() {
    dbSetting("avisos-ajustes", this.settings).catch((e) => console.warn("No puedo guardar los ajustes:", e));
  }

  saveTabs() {
    dbSetting("avisos-pestanas", this.tabs).catch((e) => console.warn("No puedo guardar las pestañas:", e));
  }

  // ---- pestañas
  tabOf(a) { return this.tabs.find((t) => t.id === a.tab) || null; }

  get tab() { return this.tabs.find((t) => t.id === this.settings.tab) || null; } // null: Todos

  // Avisos de la pestaña abierta.
  get shown() {
    const { tab } = this;
    return tab ? this.list.filter((a) => a.tab === tab.id) : this.list;
  }

  selectTab(id) {
    this.settings.tab = id;
    this.saveSettings();
    this.closeTabForm();
    this.soundNote.textContent = "";
    this.render();
    this.markRead();
  }

  // Por qué no vale ese nombre, o nada si vale.
  tabNameError(name, own = null) {
    if (!name) return "Escribe un nombre para la pestaña.";
    const same = (other) => other.toLowerCase() === name.toLowerCase();
    if (same("Todos") || this.tabs.some((t) => t !== own && same(t.name))) return `Ya hay una pestaña «${name}».`;
    return !own && this.tabs.length >= MAX_TABS ? `Puedes tener hasta ${MAX_TABS} pestañas.` : "";
  }

  addTab(name) {
    const tab = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name };
    this.tabs.push(tab);
    this.saveTabs();
    return tab;
  }

  // El mismo recuadro sirve para crear una pestaña y para cambiarle el nombre.
  openTabForm(tab = null) {
    this.renaming = tab;
    this.tabName.value = tab?.name || "";
    this.tabSave.textContent = tab ? "Guardar" : "Crear";
    this.tabError.textContent = "";
    this.tabForm.classList.remove("hidden");
    this.tabName.focus();
    this.tabName.select();
  }

  closeTabForm() {
    this.tabForm.classList.add("hidden");
    this.askDeleteTab(false);
  }

  saveTabForm() {
    const name = this.tabName.value.trim();
    const error = this.tabNameError(name, this.renaming);
    if (error) { this.tabError.textContent = error; this.tabName.focus(); return; }
    if (this.renaming) {
      this.renaming.name = name;
      this.saveTabs();
      this.closeTabForm();
      this.render();
    } else this.selectTab(this.addTab(name).id);
  }

  askDeleteTab(sure) {
    this.tabDelete.dataset.sure = sure ? "1" : "";
    this.tabDelete.textContent = sure ? "¿Borrar? Sus avisos pasan a Todos" : "Borrar pestaña";
    this.tabDelete.classList.toggle("danger", sure);
  }

  // Borra la pestaña, no sus avisos: se quedan en Todos.
  deleteTab() {
    if (!this.tabDelete.dataset.sure) { this.askDeleteTab(true); return; }
    const { tab } = this;
    if (!tab) return;
    for (const a of this.list) if (a.tab === tab.id) a.tab = "";
    this.tabs = this.tabs.filter((t) => t !== tab);
    if (tab.soundName) dbSetting(`sonido-${tab.id}`, null).catch((e) => console.warn("No puedo borrar el sonido de la pestaña:", e));
    this.save();
    this.saveTabs();
    this.selectTab("");
  }

  get unread() { return this.list.reduce((n, a) => n + a.unread, 0); }

  // ---- revisión periódica
  async tick() {
    if (!this.ready || !this.leader || this.running) return;
    const due = this.list
      .filter((a) => a.on && a.tried + a.every * 60000 <= Date.now())
      .sort((a, b) => a.tried - b.tried)[0];
    if (!due) {
      if (this.dialog.open) this.render();
      return;
    }
    this.running = due;
    due.tried = Date.now();
    this.render();
    const version = due.version;
    try {
      const result = await this.check(due);
      // Si mientras tanto se ha borrado, pausado o cambiado, el resultado ya no vale.
      if (this.list.includes(due) && due.version === version) this.apply(due, result);
    } catch (e) {
      due.error = String(e.message || e);
    } finally {
      this.running = null;
      this.save();
      this.render();
    }
    this.tick(); // por si hay otro esperando
  }

  // Descarga lo necesario y devuelve lo que cumple el aviso.
  async check(a) {
    await loadItems([]); // espera a los nombres: hacen falta para filtrar por contenido
    const maxPages = pagesFor({ search: { filters: a.search.filters } });
    const found = [];
    let cut = false;
    const order = a.mode === "above" ? 1 : 0; // el juego ordena por precio: así se puede parar antes
    // La búsqueda normal y, si el nombre puede estar dentro de una perla, también esas perlas.
    const { server, lang, filters } = a.search.loaded;
    const passes = [...a.search.rares.map((rare) => ({ filters: { ...filters, rare } })), ...(a.search.inside || [])];
    const known = new Set();
    for (const pass of passes) {
      const isInside = !!pass.text;
      let pageSize = 0;
      for (let index = 0; ; index++) {
        while (this.view.busy) await sleep(2000); // primero, las búsquedas que haces tú
        const { items } = await apiSearch({ ...(isInside ? { server, lang } : a.search.loaded), filters: { ...pass.filters, index, order } });
        if (a.search.filters.sp || isInside) await loadItems(vnumsOf(items));
        const matching = items.filter((it) => matchesLocal(it, a.search.filters)
          && (!isInside || (nameMatches(contentName(it), pass.text, pass.exact) && !known.has(itemKey(it)))));
        if (!isInside) for (const it of items) known.add(itemKey(it));
        found.push(...matching.filter((it) => priceOk(a, it)));
        pageSize = Math.max(pageSize, items.length);
        if (!items.length || items.length < pageSize) break;
        if (followsCheapest(a) && matching.length) break; // ya está el más barato
        if ((a.mode === "below" || a.mode === "above") && !priceOk(a, items[items.length - 1])) break; // el resto no llega al precio
        if (index === (isInside ? MAX_PAGES_CONTENT : maxPages) - 1) { cut = true; break; }
      }
    }
    await loadItems(vnumsOf(found));
    return { found, cut };
  }

  apply(a, { found, cut }) {
    const now = Date.now();
    let fresh = [];
    if (followsCheapest(a)) {
      const cheapest = found.sort((x, y) => x.bazar_price - y.bazar_price)[0];
      const zone = cheapest ? zoneOf(a, cheapest) : "";
      // Avisa al salir de la franja (o pasar de un lado a otro), no en cada revisión.
      if (cheapest && zone !== "in" && zone !== a.zone) fresh = [cheapest];
      a.zone = zone;
      a.hits = cheapest ? [cheapest] : [];
      a.count = a.hits.length;
    } else {
      for (const it of found) {
        const key = itemKey(it);
        if (!a.seen[key]) fresh.push(it);
        a.seen[key] = now;
      }
      for (const [key, time] of Object.entries(a.seen)) if (now - time > FORGET_MS) delete a.seen[key];
      a.hits = found.slice(0, MAX_HITS);
      a.count = found.length;
    }
    a.last = now;
    a.error = "";
    a.cut = cut;
    if (!fresh.length) return;
    a.unread += fresh.length;
    a.fresh = fresh.slice(0, 5);
    a.freshAt = now;
    this.notify(a, fresh);
  }

  // ---- notificaciones
  notify(a, fresh) {
    const [first] = fresh;
    const more = fresh.length > 1 ? ` y ${fresh.length - 1} más` : "";
    const text = followsCheapest(a)
      ? `${nameOf(first)}: el más barato está ${a.zone === "below" ? "por debajo de la franja" : a.mode === "range" ? "por encima de la franja" : "ya"} a ${fmt.format(first.bazar_price)}`
      : `${nameOf(first)} por ${fmt.format(first.bazar_price)} (${first.owner_name})${more}`;
    const tab = this.tabOf(a);
    playSound(soundOf(this.settings, tab)).catch((e) => console.warn("No puedo reproducir el sonido:", e));
    this.system(tab ? `${tab.name} · ${a.name}` : a.name, text);
  }

  // open: qué enseñar al pulsar la notificación.
  async system(title, text, open = () => this.open()) {
    if (await this.tellDesktop(title, text, this.unread)) return;
    if ("Notification" in window && Notification.permission === "granted") {
      const options = { body: text, icon: "icons/icon-192.png" };
      try {
        const n = new Notification(title, options);
        n.onclick = () => { window.focus(); open(); n.close(); };
      } catch {
        // En los móviles solo se pueden enseñar a través del service worker.
        (await navigator.serviceWorker?.getRegistration())?.showNotification(title, options);
      }
    }
  }

  // Aviso al .exe: enseña la notificación de Windows y marca su icono de la barra. Sin título, solo actualiza el número.
  async tellDesktop(title, text, count) {
    if (!LOCAL_APP) return false;
    try {
      const r = await fetch("aviso", { method: "POST", headers: { "X-Bazar-Avisos": String(count) }, body: title ? `${title}\n${text}` : "" });
      return r.status === 204;
    } catch {
      return false;
    }
  }

  // ---- interfaz
  build(root) {
    this.badge = el("span", { class: "av-badge hidden" });
    this.bell = el("button", { type: "button", class: "av-bell", title: "Avisos", "aria-label": "Avisos", onclick: () => this.open() }, "🔔", this.badge);

    this.listBox = el("div", { class: "av-list" });
    this.tabBar = el("div", { class: "av-tabs", role: "group", "aria-label": "Pestañas de avisos" });
    this.tabRename = el("button", { type: "button", text: "Cambiar nombre", onclick: () => this.openTabForm(this.tab) });
    this.tabDelete = el("button", { type: "button", text: "Borrar pestaña", onclick: () => this.deleteTab() });
    this.tabTools = el("div", { class: "row av-tab-tools" }, this.tabRename, this.tabDelete);
    this.tabName = el("input", { type: "text", maxlength: "30", placeholder: "Ej.: Intereses, Reventa…", "aria-label": "Nombre de la pestaña", autocomplete: "off" });
    this.tabSave = el("button", { type: "submit", class: "primary" });
    this.tabError = el("div", { class: "danger-text small", role: "alert" });
    this.tabForm = el("form", { class: "av-tab-form hidden", onsubmit: (e) => { e.preventDefault(); this.saveTabForm(); } },
      el("div", { class: "row" }, this.tabName, this.tabSave, el("button", { type: "button", text: "Cancelar", onclick: () => this.closeTabForm() })), this.tabError);
    this.note = el("div", { class: "muted small" });

    this.sound = el("select", { "aria-label": "Sonido", onchange: () => this.pickSound() });
    this.volume = el("input", { type: "range", min: "5", max: "100", step: "5", "aria-label": "Volumen",
      onchange: () => { this.changeSound({ volume: Number(this.volume.value) }); this.test(); } });
    this.file = el("input", { type: "file", accept: "audio/*", class: "hidden", onchange: () => this.loadSound() });
    this.fileButton = el("button", { type: "button", text: "Elegir archivo…", onclick: () => this.file.click() });
    this.soundTitle = el("b");
    this.soundHelp = el("div", { class: "muted small" });
    this.soundNote = el("div", { class: "muted small", role: "status" });
    this.permission = el("button", { type: "button", text: "Permitir notificaciones", onclick: async () => { await Notification.requestPermission(); this.render(); } });

    this.dialog = el("dialog", { class: "bz-dialog av-dialog card", onclose: () => { this.closeTabForm(); this.markRead(); } },
      el("div", { class: "av-head" }, el("b", { text: "🔔 Avisos" }), el("span", { class: "spacer" }),
        el("button", { type: "button", class: "primary", text: "Nuevo aviso", onclick: () => this.openEditor() }),
        el("button", { type: "button", text: "Cerrar", onclick: () => this.dialog.close() })),
      this.tabBar, this.tabForm, this.tabTools, this.note, this.listBox,
      el("div", { class: "av-sound" },
        this.soundTitle, this.soundHelp,
        el("div", { class: "row" }, this.sound, this.fileButton, this.file, el("button", { type: "button", text: "Probar", onclick: () => this.test() })),
        el("label", { class: "row small muted" }, "Volumen", this.volume),
        this.soundNote, this.permission));

    // Crear o editar un aviso.
    this.formTitle = el("b");
    this.formSearch = el("div", { class: "av-summary" });
    this.formName = el("input", { type: "text", maxlength: "80", required: true });
    this.formMode = el("select", { onchange: () => this.modeChanged() });
    fillSelect(this.formMode, PRICE_MODES, "any");
    this.formPrice = el("input", { type: "text", inputmode: "decimal", placeholder: "Ej.: 1.200.000, 500k o 1,5kk", autocomplete: "off" });
    this.formPriceLabel = el("span");
    this.formPriceField = el("label", { class: "bz-field" }, this.formPriceLabel, this.formPrice);
    this.formPriceTo = el("input", { type: "text", inputmode: "decimal", placeholder: "Ej.: 2.000.000, 800k o 2kk", autocomplete: "off" });
    this.formPriceToField = el("label", { class: "bz-field" }, el("span", { text: "Hasta (precio por unidad)" }), this.formPriceTo);
    this.formEvery = el("select");
    fillSelect(this.formEvery, INTERVALS, 10);
    this.formTab = el("select", { onchange: () => this.formTabChanged() });
    this.formTabName = el("input", { type: "text", maxlength: "30", placeholder: "Ej.: Intereses, Reventa…", autocomplete: "off" });
    this.formTabNameField = el("label", { class: "bz-field" }, el("span", { text: "Nombre de la pestaña nueva" }), this.formTabName);
    this.formHint = el("div", { class: "muted small" });
    this.formError = el("div", { class: "danger-text small", role: "alert" });
    this.editor = el("dialog", { class: "bz-dialog card" },
      el("form", { onsubmit: (e) => { e.preventDefault(); this.saveEditor(); } },
        this.formTitle, this.formSearch,
        el("label", { class: "bz-field" }, el("span", { text: "Nombre" }), this.formName),
        el("label", { class: "bz-field" }, el("span", { text: "Pestaña" }), this.formTab), this.formTabNameField,
        el("label", { class: "bz-field" }, el("span", { text: "Avisar cuando" }), this.formMode),
        this.formPriceField, this.formPriceToField, this.formHint,
        el("label", { class: "bz-field" }, el("span", { text: "Buscar cada" }), this.formEvery),
        this.formError,
        el("div", { class: "row" }, el("button", { type: "submit", class: "primary", text: "Guardar" }),
          el("button", { type: "button", text: "Cancelar", onclick: () => this.editor.close() }))));

    root.append(this.bell, this.dialog, this.editor);
  }

  open() {
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
    this.markRead();
  }

  // Da por vistos los de la pestaña abierta; los de las demás siguen contando.
  markRead() {
    const seen = this.shown.filter((a) => a.unread);
    if (!seen.length || !this.leader) return;
    for (const a of seen) a.unread = 0;
    this.save();
    this.renderBadge();
    this.renderTabs();
    this.tellDesktop("", "", this.unread);
  }

  renderTabs() {
    const { tab } = this;
    const focused = this.tabBar.contains(document.activeElement);
    const button = (id, name, alerts) => {
      const unread = alerts.reduce((n, a) => n + a.unread, 0);
      const on = id === (tab?.id || "");
      return el("button", { type: "button", class: `av-tab${on ? " on" : ""}`, "aria-pressed": String(on), onclick: () => this.selectTab(id) },
        el("span", { text: name }), el("span", { class: "av-tab-count", text: String(alerts.length) }),
        unread ? el("span", { class: "av-new", text: `${unread} ${unread === 1 ? "nuevo" : "nuevos"}` }) : null);
    };
    this.tabBar.replaceChildren(button("", "Todos", this.list),
      ...this.tabs.map((t) => button(t.id, t.name, this.list.filter((a) => a.tab === t.id))),
      el("button", { type: "button", class: "av-tab av-tab-add", disabled: !this.leader, text: "＋ Nueva pestaña", onclick: () => this.openTabForm() }));
    if (focused) this.tabBar.querySelector(".on").focus();
    this.tabTools.classList.toggle("hidden", !tab || !this.leader);
  }

  renderBadge() {
    const n = this.unread;
    this.badge.textContent = n > 99 ? "99+" : String(n);
    this.badge.classList.toggle("hidden", !n);
    this.bell.title = n ? `Avisos: ${n} sin ver` : "Avisos";
    document.title = n ? `(${n}) Mecapoluto` : "Mecapoluto";
  }

  render() {
    this.renderBadge();
    this.note.textContent = !this.leader && this.ready
      ? "Los avisos ya funcionan en otra ventana de la app. Gestiónalos desde ella."
      : this.list.length
        ? LOCAL_APP ? "Se revisan mientras la app esté abierta, aunque la minimices." : "Se revisan mientras esta página esté abierta."
        : "Todavía no hay avisos. Elige en «Búsquedas» y «Filtros» lo que te interesa y pulsa «Crear aviso».";
    if (this.leader && this.list.length && !this.shown.length) this.note.textContent = "Esta pestaña está vacía. Pulsa «Nuevo aviso», o «Editar» en un aviso que ya tengas para traerlo aquí.";
    this.renderTabs();
    this.listBox.replaceChildren(...this.shown.map((a) => this.renderAlert(a)));
    this.renderSound();
    this.permission.classList.toggle("hidden", this.desktop || !("Notification" in window) || Notification.permission !== "default");
  }

  // El sonido de la pestaña abierta; en «Todos», el general.
  renderSound() {
    const { tab } = this;
    const { sound, soundName, volume } = soundOf(this.settings, tab);
    const own = tab ? tab.sound || SAME : this.settings.sound;
    this.soundTitle.textContent = tab ? `Sonido de «${tab.name}»` : "Sonido general";
    this.soundHelp.textContent = tab ? "Solo para los avisos de esta pestaña." : "Para los avisos sin pestaña y las pestañas que no tengan uno propio.";
    if (document.activeElement !== this.sound) fillSelect(this.sound, tab ? [[SAME, "El general"], ...SOUNDS] : SOUNDS, own);
    if (document.activeElement !== this.volume) this.volume.value = String(volume);
    this.sound.disabled = this.volume.disabled = this.fileButton.disabled = !!tab && !this.leader; // las pestañas solo se cambian desde una ventana
    this.fileButton.classList.toggle("hidden", own !== "custom");
    if (sound === "custom" && soundName) this.soundNote.textContent = `Archivo: ${soundName}`;
  }

  renderAlert(a) {
    const state = this.running === a ? "Buscando…"
      : !a.on ? "En pausa"
        : a.error ? `No ha podido buscar: ${a.error}`
          : a.last ? `${followsCheapest(a) ? (a.count ? `El más barato: ${fmt.format(a.hits[0].bazar_price)}` : "Sin anuncios") : `${fmt.format(a.count)} ${a.count === 1 ? "coincidencia" : "coincidencias"}`} · ${ago(a.last)}${a.cut ? ` · solo las ${pagesFor(a)} primeras páginas` : ""}`
            : "Pendiente de la primera búsqueda";
    const button = (text, onclick, attrs = {}) => el("button", { type: "button", text, disabled: !this.leader, onclick, ...attrs });
    return el("div", { class: `av-item${a.on ? "" : " off"}` },
      el("div", { class: "av-item-name" }, el("b", { text: a.name }), !this.tab && this.tabOf(a) ? el("span", { class: "av-in-tab", text: this.tabOf(a).name }) : null, a.unread ? el("span", { class: "av-new", text: `${a.unread} ${a.unread === 1 ? "nuevo" : "nuevos"}` }) : null),
      el("div", { class: "muted small", text: [a.search.label, a.search.summary].filter(Boolean).join(" · ") }),
      el("div", { class: "small", text: `Avisa ${priceText(a)} · cada ${INTERVALS.find(([v]) => v === a.every)?.[1] || `${a.every} min`}` }),
      el("div", { class: `small ${a.error && a.on ? "danger-text" : "muted"}`, text: state }),
      a.fresh?.length
        ? el("div", { class: "av-fresh" }, el("span", { class: "muted small", text: `Último aviso, ${ago(a.freshAt)}:` }),
          a.fresh.map((it) => el("div", { class: "av-hit" }, iconEl(itemInfo(containedVnum(it) || it.item_vnum).i),
            el("span", { class: "grow", text: nameOf(it) }), el("span", { class: "bz-price", text: fmt.format(it.bazar_price) }), el("span", { class: "muted small", text: it.owner_name }))))
        : null,
      el("div", { class: "row" },
        el("button", { type: "button", text: "Ver resultados", disabled: !a.hits.length, onclick: () => this.show(a) }),
        button("Buscar ahora", () => { a.tried = 0; this.tick(); this.render(); }, { disabled: !this.leader || !a.on || !!this.running }),
        button(a.on ? "Pausar" : "Activar", () => { a.on = !a.on; a.version++; a.tried = 0; this.save(); this.render(); this.tick(); }),
        button("Editar", () => this.openEditor(a)),
        button("Borrar", (e) => {
          // Pide una segunda pulsación para no borrarlo sin querer.
          const b = e.currentTarget;
          if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "¿Borrar?"; b.classList.add("danger"); return; }
          this.list = this.list.filter((x) => x !== a);
          this.save();
          this.render();
          this.tellDesktop("", "", this.unread);
        })));
  }

  // Lleva las coincidencias a la tabla principal.
  show(a) {
    if (this.view.busy) { this.note.textContent = "Espera a que termine la búsqueda en curso."; return; }
    this.view.showItems({ ...a.search, date: a.last }, a.hits, `Coincidencias del aviso «${a.name}», ${ago(a.last)}.`, true);
    location.hash = "#/"; // la tabla está en la página del bazar
    this.dialog.close();
  }

  // ---- crear y editar
  openEditor(alert = null) {
    if (!this.leader || (!alert && this.list.length >= MAX_ALERTS)) {
      this.open();
      if (this.leader) this.note.textContent = `Puedes tener hasta ${MAX_ALERTS} avisos: borra alguno para crear otro.`;
      return;
    }
    this.editing = alert;
    this.draft = alert ? alert.search : this.view.currentSearch();
    if (!Number(this.draft.loaded.server)) { this.view.setStatus("Espera a que se cargue la lista de servidores."); return; }
    this.formTitle.textContent = alert ? "Editar aviso" : "Nuevo aviso";
    this.formSearch.replaceChildren(el("div", { text: this.draft.label }),
      el("div", { class: "muted small", text: this.draft.summary || "Sin filtros de la página." }));
    this.formName.value = alert ? alert.name : this.draft.filters.sp?.name || this.draft.form.name.trim() || this.draft.label;
    fillSelect(this.formTab, [["", "Sin pestaña (solo en Todos)"], ...this.tabs.map((t) => [t.id, t.name]), [NEW_TAB, "＋ Nueva pestaña…"]],
      (alert ? this.tabOf(alert) : this.tab)?.id || "");
    this.formTabName.value = "";
    this.formTabChanged();
    this.formMode.value = alert?.mode || "any";
    this.formPrice.value = alert && alert.mode !== "any" ? fmt.format(alert.price) : "";
    this.formPriceTo.value = alert?.mode === "range" ? fmt.format(alert.priceTo) : "";
    this.formEvery.value = String(alert?.every || 10);
    this.formError.textContent = "";
    this.modeChanged();
    this.editor.showModal();
  }

  formTabChanged() {
    const isNew = this.formTab.value === NEW_TAB;
    this.formTabNameField.classList.toggle("hidden", !isNew);
    if (isNew) this.formTabName.focus();
  }

  modeChanged() {
    const mode = this.formMode.value;
    this.formPriceField.classList.toggle("hidden", mode === "any");
    this.formPriceToField.classList.toggle("hidden", mode !== "range");
    this.formPriceLabel.textContent = mode === "range" ? "Desde (precio por unidad)" : "Precio por unidad";
    this.formHint.textContent = {
      any: "Avisa de cada anuncio nuevo que cumpla la búsqueda y los filtros de arriba, cueste lo que cueste.",
      min: "Avisa una vez cuando el anuncio más barato pase de ese precio.",
      range: "Avisa cuando el anuncio más barato cueste menos que «Desde» o más que «Hasta». Dentro de la franja no avisa.",
    }[mode] || "Avisa de cada anuncio nuevo que cumpla el precio.";
  }

  saveEditor() {
    const mode = this.formMode.value;
    const price = mode === "any" ? 0 : parsePrice(this.formPrice.value);
    if (mode !== "any" && !(price > 0)) {
      this.formError.textContent = "Escribe un precio, por ejemplo 1.200.000 o 500k.";
      this.formPrice.focus();
      return;
    }
    const priceTo = mode === "range" ? parsePrice(this.formPriceTo.value) : 0;
    if (mode === "range" && !(priceTo >= price)) {
      this.formError.textContent = priceTo > 0 ? "«Hasta» tiene que ser igual o mayor que «Desde»." : "Escribe también el precio de «Hasta».";
      this.formPriceTo.focus();
      return;
    }
    let tab = this.formTab.value;
    if (tab === NEW_TAB) {
      const name = this.formTabName.value.trim();
      const error = this.tabNameError(name);
      if (error) { this.formError.textContent = error; this.formTabName.focus(); return; }
      tab = this.addTab(name).id;
    }
    const a = this.editing || { search: this.draft, on: true, version: 0, unread: 0, seen: {}, hits: [], count: 0 };
    // Con otra condición de precio se empieza de cero.
    if (a.mode !== mode || a.price !== price || (a.priceTo || 0) !== priceTo) {
      Object.assign(a, { mode, price, priceTo, seen: {}, zone: "", hits: [], count: 0, fresh: [], last: 0, error: "", tried: 0, version: a.version + 1 });
    }
    a.name = this.formName.value.trim() || this.draft.label;
    a.every = Number(this.formEvery.value);
    a.tab = tab;
    if (!this.editing) this.list.push(a);
    // Se abre donde se vea el aviso recién guardado.
    if (this.tab && this.tab.id !== tab) { this.settings.tab = tab; this.saveSettings(); }
    this.save();
    this.editor.close();
    this.open();
    this.tick();
    if (!this.desktop && "Notification" in window && Notification.permission === "default") Notification.requestPermission().then(() => this.render());
  }

  // ---- sonido
  // Guarda el cambio donde toca: en la pestaña abierta o en los ajustes generales.
  changeSound(change, tab = this.tab) {
    if (tab) { Object.assign(tab, change); this.saveTabs(); } else { Object.assign(this.settings, change); this.saveSettings(); }
  }

  test() {
    playSound(soundOf(this.settings, this.tab)).catch(() => { this.soundNote.textContent = "No puedo reproducir ese sonido."; });
  }

  pickSound() {
    const { value } = this.sound;
    // Al volver al general también se deja su volumen.
    this.changeSound(value === SAME ? { sound: "", volume: undefined } : { sound: value });
    this.soundNote.textContent = "";
    this.render();
    const now = soundOf(this.settings, this.tab);
    if (now.sound === "custom" && !now.soundName) this.soundNote.textContent = "Elige un archivo de audio. Mientras tanto suena la campanilla.";
    else this.test();
  }

  async loadSound() {
    const { tab } = this; // puede cambiarse de pestaña mientras se lee
    const [file] = this.file.files;
    this.file.value = "";
    if (!file) return;
    if (file.size > MAX_SOUND_BYTES) { this.soundNote.textContent = "El archivo es demasiado grande: máximo 5 MB."; return; }
    try {
      await audioContext().decodeAudioData(await file.arrayBuffer()); // comprueba que se puede reproducir
    } catch {
      this.soundNote.textContent = "Ese archivo no es un audio que se pueda reproducir.";
      return;
    }
    await dbSetting(tab ? `sonido-${tab.id}` : "sonido", { file });
    this.changeSound({ soundName: file.name }, tab);
    this.render();
    this.test();
  }
}
