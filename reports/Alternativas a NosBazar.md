# Ninguna API publicada sustituye a nosbazar.com

**Lo más conveniente es seguir usando la API de nosbazar.com, guardar en local los resultados de cada búsqueda y tener Gstar Bazar como respaldo manual en el navegador.** No se ha encontrado otra API pública documentada que devuelva anuncios del bazar de los servidores oficiales. La única web alternativa completa y activa es [Gstar Bazar](https://nostar.fr/en/bazar), de nostar.fr, que no anuncia una API para terceros. La única vía verificada en código para dejar de depender del sitio es alojar una copia propia de [hatz2/nosbazar](https://github.com/hatz2/nosbazar). Es viable sobre el papel, pero exige compilarla, mantenerla y usar cuentas automatizadas, y su propio README avisa de que puede infringir los términos del juego. Para una app personal, ese coste y ese riesgo no compensan mientras nosbazar.com funcione. Investigación cerrada el 24 de diciembre de 2026: se leyeron páginas y código públicos, sin instalar ni ejecutar ningún proyecto.

## Solo Gstar Bazar cubre lo mismo como web

| Opción | Qué ofrece | ¿Sirve como fuente para la app? |
|---|---|---|
| **nosbazar.com** (actual) | Anuncios en vivo mediante API HTTP | **Sí**, sin garantía de continuidad |
| **Gstar Bazar** | Anuncios, vendedores, filtros e histórico | Como web de respaldo; sin API anunciada |
| **NosHelper** | Histórico de precios, sin anuncios | No; solo para consultar tendencias |
| **Copia propia de hatz2/nosbazar** | El mismo programa, alojado por uno mismo | Sí, con coste técnico y riesgo de sanción |
| **nosbazar-tracker** | Histórico y bot de Discord | No; depende de nosbazar.com |
| **noshydra.com** | Solo muestra "coming soon" | No |

**Gstar Bazar está activa y es la alternativa más completa.** Cubre Undercity, Dragonveil y el servidor de evento FrosTale. Muestra vendedores, precios de referencia de 24 horas y 7 días, y filtros de shells, runas y hadas. Si un dato tiene más de 30 minutos, permite lanzar una búsqueda en vivo con cola compartida ([guía](https://nostar.fr/en/bazar/guide)). Al consultarla había filas comprobadas hacía 0 o 1 minuto, aunque el sitio avisa de que no todos los objetos se han comprobado ([Gstar Bazar](https://nostar.fr/en/bazar)).

Tiene dos límites. Sus condiciones prohíben el uso "automatisé non autorisé" ([CGU](https://nostar.fr/cgu)), así que conectar la app sin permiso no es buena idea. Además, dice que los precios se comprueban en el bazar del servidor elegido, pero no explica cómo. Su cola y sus comprobaciones continuas apuntan a una recolección propia; es una inferencia, no un hecho confirmado.

**NosHelper no reemplaza una búsqueda de anuncios.** Ofrece precio actual, mínimos, máximos y gráficos de Dragonveil y Undercity, pero en la ficha revisada no había ofertas ni vendedores. Tampoco indica de dónde salen sus datos ([NosHelper](https://noshelper.com/)).

## Hay varios proyectos clientless, pero solo uno parece aprovechable

**hatz2/nosbazar es la opción más sólida**: funciona sin el cliente del juego, tiene licencia MIT y sigue activo, con cambios hasta el 23 de diciembre de 2026 ([commits](https://github.com/hatz2/nosbazar/commits/main)). No publica versiones listas para usar ([releases](https://github.com/hatz2/nosbazar/releases)) ni incluye una configuración de Docker. Hay que compilarlo en C++23 ([documentación](https://github.com/hatz2/nosbazar/blob/main/backend/README.md)), y al menos un requisito de configuración no figura en esa documentación ([incidencia 20](https://github.com/hatz2/nosbazar/issues/20)).

También tiene límites de capacidad: **3,5 segundos entre búsquedas por sesión** ([código](https://github.com/hatz2/nosbazar/blob/main/backend/src/agent/search_bazar_state.h)). Las sesiones se reparten entre servidores ([código](https://github.com/hatz2/nosbazar/blob/main/backend/src/world_server_assigner.h)), por lo que cubrir varios exigiría aproximadamente una cuenta de juego por servidor.

Los demás proyectos no son una solución lista:

| Proyecto | Por qué no conviene |
|---|---|
| [WebController](https://github.com/RomainM4/Nostale-Clientless-WebController) | Busca, pero [devuelve el paquete sin interpretar](https://github.com/RomainM4/Nostale-Clientless-WebController/blob/main/NosCore.ClientApi/Features/Nosbazar/Search.cs). No se detectó licencia |
| [go-noskit](https://github.com/Scuym/go-noskit) | Biblioteca sin servicio HTTP, sin mantenimiento desde 2022 y con licencia GPL-3.0 |
| [NosTale-ClientLess-NET](https://github.com/noszanou/NosTale-ClientLess-NET) | Para servidores privados y sin ficheros de bazar |
| [NosCore.ClientLab](https://github.com/NosCoreIO/NosCore.ClientLab) | No es clientless: ejecuta el cliente recompilado. Su búsqueda de bazar es reciente y se [probó contra NosCore](https://github.com/NosCoreIO/NosCore.ClientLab/pull/82), no contra los servidores oficiales |

## Los bots y herramientas añaden dependencia o riesgo

**El único bot de Discord encontrado con comandos de precios no es independiente**: consulta la API de nosbazar.com ([código](https://raw.githubusercontent.com/woazywaz-crypto/nosbazar-tracker/main/discord-bot/worker.js)). El proyecto aporta una buena idea, porque conserva el histórico recogido aunque la fuente falle ([README](https://github.com/woazywaz-crypto/nosbazar-tracker)). No apareció ningún bot de Telegram.

**Kraken queda descartado.** Es un mod comercial inyectado en el cliente, con bots y trampas ([Kraken](https://kraken-app.net/)). Su memoria de precios es local ([cambios](https://kraken-app.net/changelog)) y no se vio ninguna API. nostale-market-scanner automatiza el juego abierto y no se actualiza [desde 2020](https://awesome.ecosyste.ms/projects/github.com%2Fjonas-scholz123%2Fnostale-market-scanner).

**No se encontró una API oficial.** Las reglas prohíben bots y cualquier software para NosTale no creado o autorizado por Gameforge ([reglas](https://forum.nostale.gameforge.com/forum/thread/92-game-rules/)), y las condiciones generales mencionan las "data mining tools" ([PDF, versión de 2023](https://agbserver.gameforge.com/files/pdf/en_GB/general_terms_of_use_en.pdf)). El incumplimiento puede acabar en suspensión permanente ([aviso oficial](https://forum.nostale.gameforge.com/forum/thread/1140-security-reminder-third-party-software/)). De ahí se infiere que el riesgo directo recae sobre todo en quien opera las cuentas recolectoras. Una app que solo consulta una web no entra en el juego, aunque la redacción es amplia y no permite asegurar que esté autorizada.

## La mejora útil es resistir las caídas

nosbazar.com es práctico, pero no ofrece garantías. La incidencia "Servers down" estuvo **abierta del 1 al 23 de octubre de 2026**; el autor habló de desconexiones aleatorias sin causa localizada ([incidencia 19](https://github.com/hatz2/nosbazar/issues/19)). Eso no demuestra 22 días de caída total. Tampoco se encontraron condiciones de uso de la API por terceros: ni permiso, ni prohibición, ni límites publicados. La licencia MIT cubre el código, no el servicio alojado.

La app ya guarda nombres e iconos, conserva las búsquedas recientes y permite cambiar la dirección de la API. El plan recomendado es:

1. **Guardar los resultados de cada búsqueda** con su fecha y mostrarlos como datos antiguos si la API falla.
2. **Limitar la frecuencia** y evitar consultas repetidas, porque la capacidad del servicio es compartida.
3. **Añadir un enlace a Gstar Bazar** como respaldo, sin extraer sus datos automáticamente.
4. **Pedir permiso** al autor de nosbazar.com y preguntar a nostar.fr por el origen de sus datos y un posible acceso autorizado.

La dirección configurable facilitaría pasar a una copia propia, siempre que coincidan las rutas y el formato de respuesta. Solo convendría reconsiderarlo si nosbazar.com cerrara o fallara de forma prolongada, y aceptando el riesgo para las cuentas usadas.

## Lo que no se ha podido comprobar

- **Funcionamiento real:** ningún proyecto se compiló ni se probó contra los servidores. "Busca en el bazar" significa que el código lo implementa.
- **Estado de nosbazar.com:** la portada llegó vacía al lector automático; no se comprobaron su disponibilidad ese día ni posibles avisos en la interfaz.
- **Comunidades cerradas:** no se pudieron examinar servidores de Discord, Reddit ni comentarios de YouTube. Tampoco se consultaron directamente las tiendas de apps.
- **Foros y buscadores de código:** elitepvpers bloqueó la lectura, y grep.app y Codeberg no permitieron buscar. La búsqueda de código de GitHub no se usó porque exige sesión.
- **Postura de Gameforge:** no se halló ningún pronunciamiento sobre nosbazar.com, Gstar Bazar o NosHelper.

Por tanto, "no encontrado" no equivale a "no existe", sobre todo en el caso de herramientas privadas.

## Conclusión

El problema no es la falta de código para leer el bazar, sino que alguien debe mantener cuentas conectadas y asumir el riesgo. Cambiar de proveedor no elimina esa fragilidad: solo la traslada.

La opción que más podría cambiar esta recomendación es un acceso autorizado a Gstar Bazar. Si sus datos resultan ser independientes, la app tendría una segunda fuente real sin operar cuentas propias.
