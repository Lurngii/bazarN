// Mecapoluto: app independiente que consulta el bazar del juego a través de la API de NosBazar.
import { BazarView } from "./bazar.js";
import { Alerts } from "./avisos.js";
import { Updates } from "./actualizar.js";
import { Optimizer } from "./optimizar.js";
import { Changes } from "./cambios.js";

const view = new BazarView(document.getElementById("bazarView"));
view.show();
new Optimizer(view, document.getElementById("optimizer"), document.getElementById("wheel"));
new Alerts(view, document.getElementById("alerts"));
new Updates(view, document.getElementById("updates"));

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