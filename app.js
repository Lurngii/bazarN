// Bazar NosTale: app independiente que consulta el bazar del juego a través de la API de NosBazar.
import { BazarView } from "./bazar.js";
import { Alerts } from "./avisos.js";
import { Updates } from "./actualizar.js";

const view = new BazarView(document.getElementById("bazarView"));
view.show();
new Alerts(view, document.getElementById("alerts"));
new Updates(view, document.getElementById("updates"));

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker:", err));