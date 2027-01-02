// Botón «Changelog»: enseña los cambios de cada versión (datos/cambios.txt).
// Tras actualizar lleva una marca hasta que se abre, y lo nuevo desde la versión que se tenía sale señalado.
import { el } from "./bazar.js";

const SEEN_KEY = "gv.bazar.changes"; // última versión cuyos cambios se han visto
const BEFORE = "1.1.5"; // la última sin registro
const NEXT = "próxima"; // lo que aún no se ha publicado; publicar.bat lo cambia por el número

// "# versión" y debajo un resumen de sus cambios, uno por línea con "- Tema: texto".
export function parseChanges(text) {
  const list = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("# ")) list.push({ version: line.slice(2).trim(), changes: [] });
    else if (line.startsWith("- ") && list.length) list[list.length - 1].changes.push(line.slice(2).trim());
  }
  return list.filter((v) => v.changes.length);
}

export function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// Lo publicado después de «seen» y hasta la versión actual.
export const changesSince = (list, seen, current) => list.filter(({ version }) => version !== NEXT && newer(version, seen) && !newer(version, current));

export class Changes {
  constructor(root, version) {
    this.version = version;
    this.fresh = []; // versiones con cambios sin ver
    this.button = el("button", { type: "button", title: "Ver los cambios de cada versión", onclick: () => this.open() }, "Changelog");
    this.body = el("div", { class: "ch-list" });
    this.dialog = el("dialog", { class: "bz-dialog ch-dialog card" },
      el("div", { class: "av-head" }, el("b", { text: "Changelog de Mecapoluto" }), el("span", { class: "spacer" }), el("button", { type: "button", text: "Cerrar", onclick: () => this.dialog.close() })),
      this.body);
    root.append(this.button, this.dialog);
  }

  async load() {
    if (this.list) return;
    const r = await fetch("datos/cambios.txt", { cache: "no-store" });
    if (!r.ok) throw new Error(`Error ${r.status}`);
    this.list = parseChanges(await r.text());
  }

  // Al arrancar: marca el botón si la versión trae cambios sin ver.
  async check() {
    const seen = localStorage.getItem(SEEN_KEY);
    if (seen === this.version) return;
    // Quien ya usaba la app antes de que hubiera registro tiene otros ajustes guardados.
    const known = Object.keys(localStorage).some((key) => key.startsWith("gv.bazar."));
    await this.load();
    this.fresh = seen || known ? changesSince(this.list, seen || BEFORE, this.version) : [];
    if (this.fresh.length) this.button.classList.add("ch-new");
    else localStorage.setItem(SEEN_KEY, this.version);
  }

  async open() {
    try {
      await this.load();
      this.body.replaceChildren(...this.list.map((v) => el("section", {},
        el("h3", {}, v.version === NEXT ? "Próxima versión" : `Versión ${v.version}`, this.fresh.includes(v) ? el("span", { class: "ch-tag", text: "Nuevo" }) : null),
        el("ul", {}, v.changes.map((text) => { const [, about, rest] = text.match(/^([^:.]{1,40}): (.*)$/) || []; return el("li", {}, about ? [el("b", { text: `${about}: ` }), rest] : text); })))));
      localStorage.setItem(SEEN_KEY, this.version);
      this.fresh = [];
      this.button.classList.remove("ch-new");
    } catch {
      this.body.replaceChildren(el("p", { text: "No he podido cargar las novedades. Prueba otra vez." }));
    }
    if (!this.dialog.open) this.dialog.showModal();
  }
}