// La página de un monstruo: su dibujo, lo que dice el juego de él, lo que suelta y dónde sale.
import { el, fmt, iconEl, itemInfo, localReady } from "./bazar.js";
import { detailHead, dots, failed, loadMaps, mapEl, pane } from "./mapas.js";
import { effectText, loadEffects } from "./efectos.js";
import { loadMonsters, monsterBlocks, monsterEffects, pictureEl } from "./monstruos.js";
import { loadRaids } from "./raids.js";
import { loadTs, tsFace } from "./ts.js";

export class MonsterPage {
  constructor(sheets, pages, page) {
    this.sheets = sheets;
    this.pages = pages;
    this.page = page;
    pages.add("monstruo-", { of: "monstruos", box: page, open: (id) => this.open(id) });
  }

  async open(id) {
    let mobs = null, maps = null, raids = null, ts = null, known = null;
    try { [mobs, maps, raids, ts, known] = await Promise.all([loadMonsters(), loadMaps(), loadRaids(), loadTs(), loadEffects()]); await localReady; } catch (e) { this.page.replaceChildren(...failed("Monstruo", e.message)); return true; }
    const mob = mobs.byId.get(id);
    if (!mob) { this.page.replaceChildren(detailHead(this.pages, "monstruos", "Monstruos", "Monstruo"), el("div", { class: "danger-text", text: "No conozco ese monstruo." })); return true; }
    const places = maps.ofMob.get(id) || [];
    const total = places.reduce((n, { count }) => n + count, 0);
    const inRaids = raids.filter((r) => r.mobs.includes(id)), inTs = ts.list.filter((t) => t.mobs.includes(id));
    const effects = monsterEffects(mob);
    const other = inRaids.length || inTs.length;
    this.page.replaceChildren(
      detailHead(this.pages, "monstruos", "Monstruos", ""),
      el("div", { class: "mo-page" },
        el("div", { class: "mo-face" }, pictureEl(mobs, mob) || el("div", { class: "fo-note", text: "El juego no tiene dibujo de este monstruo." }), el("h2", { text: mob.name })),
        el("div", { class: "mo-main" },
          el("div", { class: "mo-sheet" },
            el("div", { class: "mo-stats" }, monsterBlocks(mob).map(([title, rows]) => el("section", { class: "mo-box" }, el("h3", { text: title }),
              rows.map(([label, values, cls]) => [el("div", { class: `mo-label ${cls || ""}`, text: label }),
                el("div", { class: `mo-value ${cls || ""}` }, values.map((value) => (Array.isArray(value) ? el("div", {}, el("span", { class: "mo-lead" }, value[0]), value[1] ? el("span", { text: value[1] }) : null) : el("div", { text: value }))))]).flat()))),
            effects.length ? el("section", { class: "mo-box" }, el("h3", { text: "Efectos" }), effects.map(([when, texts]) => [el("div", { class: "mo-label", text: when }), el("div", { class: "mo-value mo-effects" }, texts.map((text) => el("p", {}, effectText(known, text, (effect) => this.sheets.openEffect(effect)))))]).flat()) : null,
            el("section", { class: "mo-box" }, el("h3", { text: "Suelta" }),
              mob.drops.length ? el("div", { class: "mo-drops" }, mob.drops.map((d) => el("button", { type: "button", class: "ts-item", title: "Ver su ficha", onclick: () => this.sheets.open(d.item) },
                iconEl(itemInfo(d.item).i), el("span", { text: `${itemInfo(d.item).n}${d.amount > 1 ? ` x${fmt.format(d.amount)}` : ""}` }), el("span", { class: "fo-damage", text: `${fmt.format(d.chance)}%` }))))
                : el("div", { class: "mo-value muted", text: "No suelta ningún objeto." })),
            el("button", { type: "button", title: "Elegirlo en el simulador de daño", text: "Calcular el daño que le hago", onclick: () => this.sheets.toDamage(mob.dano) }))),
        el("div", { class: "mo-places" },
          pane("Dónde aparece",
            el("div", { class: "muted small", text: places.length ? `${fmt.format(total)} en ${places.length} ${places.length === 1 ? "mapa" : "mapas"}. Pulsa el nombre de un mapa para ver todos sus monstruos.` : other ? "No sale en ningún mapa: solo en lo de abajo." : "No se conoce ningún sitio en el que aparezca. Puede ser de un evento o de una misión." }),
            el("div", { class: "mo-maps" }, places.map(({ map, count, spots }) => el("div", { class: "mo-map" },
              el("button", { type: "button", text: `${map.name} (x${fmt.format(count)})`, title: "Ver el mapa", onclick: () => this.pages.go(`mapa-${map.id}`) }),
              // Todos en un recuadro igual, y dentro el mapa entero con su forma.
              el("div", { class: "mo-map-box", style: `--part:${(Math.min(1, map.width / map.height) * 100).toFixed(2)}%` }, mapEl(map, 330, dots(map, spots, "#ff3b3b", mob.name))))))),
          inTs.length ? pane("TS en los que aparece", el("div", { class: "ts-list" }, inTs.map((t) => el("button", { type: "button", class: "ts-card", title: `Ver el TS ${t.group}: ${t.name}`, onclick: () => this.pages.go(`ts-${t.id}`) }, ...tsFace({ ...t, name: `${t.group}: ${t.name}` }))))) : null,
          inRaids.length ? pane("Raids en los que aparece", el("div", { class: "ts-list" }, inRaids.map((r) => el("button", { type: "button", class: "ts-card", title: `Ver el raid ${r.name}`, onclick: () => this.pages.go(`raid-${r.id}`) }, iconEl(r.icon), el("b", { text: r.name }), el("span", { class: "muted small", text: "Raid" }))))) : null)));
    return true;
  }
}
