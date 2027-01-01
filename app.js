// Mecapoluto: app independiente que consulta el bazar del juego a través de la API de NosBazar.
import { BazarView } from "./bazar.js";
import { Alerts } from "./avisos.js";
import { Updates } from "./actualizar.js";
import { Optimizer } from "./optimizar.js";
import { Changes } from "./cambios.js";
import { Pages } from "./paginas.js";
import { Schedule } from "./horarios.js";
import { Sheets } from "./ficha.js";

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
new Schedule(document.getElementById("schedule"), document.getElementById("schedulePage"), pages, alerts);
items = new Sheets(optimizer, pages, document.getElementById("items"), document.getElementById("itemsPage"));
pages.show(); // al recargar se vuelve a la misma página
new MutationObserver(() => pages.refresh()).observe(view.f.server, { childList: true }); // los precios van por servidor y la lista llega después
new Updates(view, document.getElementById("updates"));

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