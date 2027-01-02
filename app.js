// Mecapoluto: app independiente que consulta el bazar del juego a través de la API de NosBazar.
import { BazarView } from "./bazar.js";
import { Alerts } from "./avisos.js";
import { Updates } from "./actualizar.js";
import { Optimizer } from "./optimizar.js";
import { Changes } from "./cambios.js";
import { Pages } from "./paginas.js";
import { Schedule } from "./horarios.js";
import { Sheets } from "./ficha.js";
import { Monsters } from "./monstruos.js";
import { Effects } from "./efectos.js";
import { MonsterPage } from "./monstruo.js";
import { Maps } from "./mapas.js";
import { TimeSpaces } from "./ts.js";
import { Raids } from "./raids.js";
import { Experience } from "./experiencia.js";
import { Loot } from "./reparto.js";

const view = new BazarView(document.getElementById("bazarView"));
let items = null;
view.onOpenItem = (vnum) => items.open(vnum);
view.show();
const pages = new Pages(view.root);
const home = document.getElementById("home");
home.addEventListener("click", () => pages.go(""));
pages.link(home, [""]);
const optimizer = new Optimizer(view, { root: document.getElementById("optimizer"), page: document.getElementById("optimizerPage"), wheelRoot: document.getElementById("wheel"), wheelPage: document.getElementById("wheelPage"), pointsPage: document.getElementById("pointsPage"), damagePage: document.getElementById("damagePage"), materialsPage: document.getElementById("materialsPage"), profitPage: document.getElementById("profitPage") }, pages);
const alerts = new Alerts(view, document.getElementById("alerts"));
alerts.goTo = (id) => pages.go(id);
new Schedule(document.getElementById("schedulePage"), pages, alerts);
items = new Sheets(optimizer, pages, document.getElementById("itemsPage"));
optimizer.damage.onOpenMonster = (id) => items.openMonster(id);
const box = (id) => document.getElementById(id);
new Monsters(pages, box("monstersPage"));
new MonsterPage(items, pages, box("monsterPage"));
new Effects(items, pages, document.getElementById("effectsPage"));
new Maps(items, pages, box("mapsPage"), box("mapPage"));
new TimeSpaces(items, pages, box("tsListPage"), box("tsPage"));
new Raids(items, pages, box("raidsPage"), box("raidPage"));
new Experience(pages, box("xpPage"));
new Loot(items, pages, box("lootPage"));
home.after(optimizer.materialsButton);
document.getElementById("info").append(optimizer.navGroup("Información", [["objetos", "Objetos"], ["monstruos", "Monstruos"], ["efectos", "Efectos"], ["mapas", "Mapas"], ["ts", "TS"], ["raids", "Raids"], ["horarios", "Horarios"]]).wrap);
pages.show(); // al recargar se vuelve a la misma página
new MutationObserver(() => pages.refresh()).observe(view.f.server, { childList: true }); // los precios van por servidor y la lista llega después
new Updates(view, document.getElementById("updates"));

// La barra lateral: en pantallas anchas ocupa su sitio y se recuerda si está cerrada; en las estrechas se abre por encima y se quita al elegir página.
const nav = document.getElementById("nav");
const navToggle = document.getElementById("navToggle");
const narrow = matchMedia("(max-width: 1100px)"); // la misma medida que en styles.css
const NAV_CLOSED = "gv.barra.cerrada";
const navState = () => navToggle.setAttribute("aria-expanded", String(narrow.matches ? document.body.classList.contains("nav-over") : !document.body.classList.contains("nav-off")));
const closeOver = () => { document.body.classList.remove("nav-over"); navState(); };
document.body.classList.toggle("nav-off", localStorage.getItem(NAV_CLOSED) === "1");
navState();
navToggle.addEventListener("click", () => {
  if (narrow.matches) document.body.classList.toggle("nav-over");
  else localStorage.setItem(NAV_CLOSED, document.body.classList.toggle("nav-off") ? "1" : "0");
  navState();
});
narrow.addEventListener("change", closeOver);
document.getElementById("navShade").addEventListener("click", closeOver);
nav.addEventListener("click", (e) => { if (e.target.closest("button:not([aria-expanded])")) closeOver(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("nav-over")) { closeOver(); navToggle.focus(); } });

// Los campos de número se usan como los de texto: ni las flechas del teclado ni la rueda del ratón cambian lo escrito.
const isNumber = (e) => e.target instanceof HTMLInputElement && e.target.type === "number";
addEventListener("keydown", (e) => { if (isNumber(e) && (e.key === "ArrowUp" || e.key === "ArrowDown")) e.preventDefault(); });
addEventListener("wheel", (e) => { if (isNumber(e) && e.target === document.activeElement) e.target.blur(); }, { passive: true });

// La versión sale del mismo archivo con el que se compila el .exe, que cambia publicar.bat.
fetch("exe/Version.cs", { cache: "no-store" })
  .then((r) => (r.ok ? r.text() : ""))
  .then((text) => {
    const version = /AssemblyVersion\("(\d+\.\d+\.\d+)/.exec(text)?.[1];
    if (!version) return null;
    document.getElementById("version").textContent = `v${version}`;
    return new Changes(document.getElementById("changes"), version).check();
  })
  .catch(() => { /* sin conexión: no se enseñan */ });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker:", err));