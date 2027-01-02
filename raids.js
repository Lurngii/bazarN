// Raids: la lista y la página de cada uno, con lo que pide, sus cajas y sus monstruos.
// Los datos están en datos/raids.json y son los de nosapki.com.
import { el, iconEl, localReady } from "./bazar.js";
import { detailHead, failed, loadMaps, pane } from "./mapas.js";
import { loadMonsters, mobCard } from "./monstruos.js";
import { loadPlans, plansEl } from "./planos.js";
import { blocksEl } from "./ts.js";

let loaded = null;
export async function loadRaids() {
  if (loaded) return loaded;
  const r = await fetch("datos/raids.json");
  if (!r.ok) throw new Error("No puedo leer los datos de los raids.");
  return loaded = await r.json();
}

export class Raids {
  constructor(sheets, pages, listPage, page) {
    this.sheets = sheets;
    this.pages = pages;
    this.listPage = listPage;
    this.page = page;
    pages.add("raids", { box: listPage, open: () => this.openList() });
    pages.add("raid-", { of: "raids", box: page, open: (id) => this.open(id) });
  }

  async openList() {
    if (this.ready) return true;
    try {
      const raids = await loadRaids();
      await localReady;
      this.ready = true;
      this.listPage.replaceChildren(el("div", { class: "av-head" }, el("b", { text: "Raids" })), el("div", { class: "muted small", text: "Pulsa un raid para ver lo que pide, sus cajas y sus monstruos." }),
        el("div", { class: "fo-results" }, raids.map((raid) => el("button", { type: "button", class: "fo-result", onclick: () => this.pages.go(`raid-${raid.id}`) },
          iconEl(raid.icon), el("span", {}, el("b", { text: raid.name }), el("span", { class: "muted small", text: raid.level }))))));
    } catch (e) {
      this.listPage.replaceChildren(...failed("Raids", `${e.message} Sal de esta página y vuelve a entrar.`));
    }
    return true;
  }

  async open(id) {
    let raids = null, maps = null, mobs = null, plans = null;
    try { [raids, maps, mobs, plans] = await Promise.all([loadRaids(), loadMaps(), loadMonsters(), loadPlans()]); await localReady; } catch (e) { this.page.replaceChildren(...failed("Raid", e.message)); return true; }
    const raid = raids.find((r) => r.id === id);
    if (!raid) { this.page.replaceChildren(detailHead(this.pages, "raids", "Raids", "Raid"), el("div", { class: "danger-text", text: "No conozco ese raid." })); return true; }
    const drawn = plansEl(plans, raid.id, mobs);
    this.page.replaceChildren(
      detailHead(this.pages, "raids", "Raids", raid.name),
      blocksEl(raid.blocks, maps, this.sheets, this.pages),
      pane("Planos", ...(drawn ? [drawn, el("div", { class: "muted small", text: "Dibujados con los mapas del juego." })]
        : [el("div", { class: "small", text: "De momento no tenemos el plano de este raid." })])),
      raid.mobs.length ? pane("Monstruos", el("div", { class: "fo-results mo-grid" }, raid.mobs.map((mob) => mobCard(mobs, mobs.byId.get(mob), this.pages)))) : "");
    return true;
  }
}
