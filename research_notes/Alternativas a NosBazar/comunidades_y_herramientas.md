# Comunidades y herramientas: alternativas a nosbazar.com fuera de webs y repositorios

Consulted 2026-12-24, public pages only. Labels: **[V]** read on the primary page; **[S]** search-engine snippet or summary only, not opened; **[C]** claim made by the vendor or a user, not independently checked. Nothing was downloaded, run, joined or registered. Pages were read through an automated page summariser, so re-check wording before quoting it formally.

## 1. Which Discord or Telegram bots answer NosTale bazaar prices or listings?

### Takeaway
One Discord bot with real bazaar commands was found (code in `woazywaz-crypto/nosbazar-tracker`), but its live data comes from nosbazar.com, so it is not an independent source. No public invite and no Telegram bot were found.

### Cited Findings
- **[V] nosbazar-tracker Discord bot.** Slash commands: `/prix` (history plus live price), `/investir`, `/bonnes-affaires`, `/prix-actualiser`. Live listings come from POST `https://nosbazar.com/api/search`, by default server 11 "EU-Undercity"; history comes from the project's own CSV. The code is in Cloudflare Workers format, and its user agent calls itself "perso" (personal) — [worker.js](https://raw.githubusercontent.com/woazywaz-crypto/nosbazar-tracker/main/discord-bot/worker.js) (undated; read 2026-12-24)
- **[V]** The same project's tracker queries nosbazar.com every 3 hours. Its README says the workflow fails if the site changes its API or shuts down; history already collected is kept. It recommends at most one run per hour — [README](https://github.com/woazywaz-crypto/nosbazar-tracker) (undated)
- **[S] Nostale Raid Helper** (Discord): raid and marathon management; no price function in the excerpts — [top.gg](https://top.gg/bot/1450859954347966544) (direct fetch returned 403, not bypassed)
- **[S] Nostale % Acte6** (Discord): Act 6 TimeSpace, Zenas and Erenia notifications; not prices — [top.gg](https://top.gg/bot/1526570342867271700)
- **[V/S] Player adverts from Discord.** nostar.fr republishes trade posts with a link to the original Discord topic; the example was posted 2026-03-15 and closed by 2026-03-30. These are player adverts, not bazaar listings — [example](https://nostar.fr/en/trade/1482547650674032771-sp7-swordy-20). A search summary describes the source as the official Discord bazaar channels; the page itself gives only a server ID.

### Inferences
- The Discord bot is useful as a model for cached history plus graceful degradation, not as a backup source.
- Discord adverts are asking prices in free text, so they are a poor substitute for structured listings.

### Gaps
- top.gg blocked direct reading. discord.bots.gg and disboard were not queried individually; general searches (EN, DE, PL, TR, IT) surfaced nothing from them. A private bot inside a community server would be invisible to this research.
- Whether the tracker's bot is deployed or active is unknown.

## 2. Which forum-published or commercial tools exist?

### Takeaway
Nothing found is suitable as a data source for a third-party app. The active product (Kraken) is an injected client mod with cheats; the others are bots, old threads, or unverified.

### Cited Findings

| Tool | What it is | Bazaar relevance | Status and evidence | Assessment |
|---|---|---|---|---|
| **Kraken** | Commercial mod "injected into the official client"; EUR 7.90/month premium plus a free tier; includes bots and cheats | Filters, auto-fill at 1 below lowest seen, local price memory | [V] v1.71.0, 2026-12-19 — [home](https://kraken-app.net/), [changelog](https://kraken-app.net/changelog) | **Cheat / paid bot. Not recommended** |
| **Phoenix Bot** | Bot in elitepvpers' hacks section; snippets describe injection | No bazaar function found | [S] [release thread](https://www.elitepvpers.com/forum/nostale-hacks-bots-cheats-exploits/4818650-release-phoenix-bot-17.html); [V] Kraken documents its [integration](https://kraken-app.gitbook.io/kraken/logiciel/features/phoenix-bot-menu.md) | **Bot. Not recommended** |
| **NT Panel** (`@ntpanel/plugin-sdk`) | SDK for "NT Panel plugins"; keyword "nostale" | Bazaar and packets not mentioned; attachment method not explained | [V] one version only, 1.0.0, 2026-01-26; no repository or homepage listed — [npm](https://registry.npmjs.org/@ntpanel/plugin-sdk) | **Unverified; insufficient evidence** |
| **nostale-market-scanner** | Python packet script used with the game running, as admin, character beside the bazaar NPC | Sends bazaar searches and stores price history | [V] last push 2020-05-08 — [ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fjonas-scholz123%2Fnostale-market-scanner) | Abandoned; automates the client |
| **"NosBazar bot" thread 5056148** | A 2022 thread requesting a bot that buys at a set maximum price, per search summary | A request, not a release; no working release seen in the snippets | [S] [thread](https://www.elitepvpers.com/forum/nostale/5056148-nosbazar-bot.html) | Not a tool |
| **NosBazar Price Tracker** | 2017 announcement, thread closed | Price tracking | [S] [thread](https://www.elitepvpers.com/forum/nostale/4235652-nosbazar-price-tracker.html) | Obsolete |
| **NosBasar AutoBuy / NosBazar Unlocker** | Threads in the hacks section | Buying or client unlocking, judging by titles | [S] [AutoBuy](https://www.elitepvpers.com/forum/nostale-hacks-bots-cheats-exploits/2696344-nosbasar-autobuy.html), [Unlocker](https://www.elitepvpers.com/forum/nostale-hacks-bots-cheats-exploits/4324749-nosbazar-unlocker-4.html) | **Cheats. Not recommended** |

- **[V] Kraken's price memory (v1.63.0, 2026-10-07):** prices seen are kept 30 days and "shared between the clients of your PC". It is local, not a crowdsourced service — [changelog](https://kraken-app.net/changelog)
- **[C]** Kraken rates NosBazar search as low or no risk, but also says no use is risk-free and "Kraken is not responsible for any banning" — [risks page](https://kraken-app.gitbook.io/kraken/logiciel/risks.md) (undated). This is a vendor's opinion, not Gameforge's.

### Inferences
- Kraken shows demand for bazaar filters and "price seen" history. No public API or export was seen, and depending on it would tie an app to a prohibited mod.
- No specific malware evidence was found for any named tool; none was tested either.

### Gaps
- elitepvpers threads were not opened (403 previously), so dates and details above come from snippets.
- One Italian search aimed at Inforge returned no Inforge result; RaGEZONE was not searched specifically. Reddit is inaccessible to the search tool. Absence here is not proof that no tool exists.
- NT Panel's own site was not located.

## 3. What approaches avoid automated accounts entirely?

### Takeaway
Technically yes: passive client reading, OCR and crowdsourcing. No ready-made NosTale OCR tool or shared price pool was found. The rules explicitly ban client manipulation and are broad enough to reach any unauthorised NosTale software, so none can be called approved.

### Cited Findings
- **[V] Game Rules, section 5 (posted 2024-01-18):** "Manipulating the NosTale game client in any way is prohibited"; "The use and distribution of any software for NosTale that is not created or authorised by Gameforge is prohibited"; bots, hacks, macros, sandboxes "or any other third-party software" are also prohibited. Measures run from a reminder to permanent suspension — [Game Rules](https://forum.nostale.gameforge.com/forum/thread/92-game-rules/)
- **[V]** No clause specifically on OCR, screenshots, price sites or game-data extraction was found in those rules — [same page](https://forum.nostale.gameforge.com/forum/thread/92-game-rules/)
- **[V] Official reminder, 2024-07-12:** the terms and rules "forbid the use of any software, extension, or modification to the game client except those explicitly authorized", and unverified tools may carry "well obfuscated malware" — [NosTale Team](https://forum.nostale.gameforge.com/forum/thread/1140-security-reminder-third-party-software/)
- **[V] Community FAQ, not official:** nostar.fr says no external program apart from client and game is authorised, and that there is no official NosTale API — [nostar FAQ](https://nostar.fr/en/faq/nosmate)
- **[S]** OCR price overlays exist for other games, e.g. WFPC for Warframe — [WFPC](https://github.com/SenorKey/WFPC). No NosTale equivalent surfaced.

### Inferences

| Approach | Existing NosTale example | Touches client? | Reading of the rules (inference, not legal advice) |
|---|---|---|---|
| Injected mod reading prices | Kraken | Yes, injected | Clearly prohibited |
| Script sending bazaar searches through a running client | nostale-market-scanner (2020) | Yes, automates it | Clearly prohibited (bot / third-party software) |
| Passive reading of own traffic or memory | None verified as purely passive | Depends on method | Covered by the broad software ban; high uncertainty |
| OCR of the user's own screenshots, outside the game | None found | No | Not named and lowest technical intrusion, but the broad wording means no guarantee; ask Gameforge |
| Manual entry or crowdsourced screenshots | None found | No | Lowest apparent risk; no NosTale-specific software needed beside the game, but poor coverage and open to false prices |
| Clientless account (nosbazar model) | hatz2/nosbazar | No client, automated login | Its own README warns it may violate the terms — [README](https://github.com/hatz2/nosbazar) |

- For an app that only searches, the least intrusive fallback is a local cache of results already obtained, marked with their age, plus optional manual or screenshot entry. This preserves history but does not provide live market coverage.

### Gaps
- Gameforge's general terms page returned only a title through the reader, so terms-level clauses were not verified directly: [terms](https://agbserver.gameforge.com/enGB-Terms-Nostale.html).
- No Gameforge answer on OCR or crowdsourced prices was found.

## 4. Have there been bans, takedowns, official statements, or reactions to nosbazar.com downtime?

### Takeaway
No public takedown, ban wave or Gameforge statement naming nosbazar.com or price sites was found. There is documented trouble in October 2026, which the maintainer described as unexplained disconnections.

### Cited Findings
- **[V]** Issue "Servers down": opened 2026-10-01; on 2026-10-05 the owner wrote that some clients were randomly disconnected from the game servers and that he had not found the cause; closed as completed 2026-10-23 with no cause given — [issue 19](https://github.com/hatz2/nosbazar/issues/19)
- **[V]** Issue "Backend crash" (October 2026) was a self-hosting setup problem, not evidence of the public site being down — [issue 20](https://github.com/hatz2/nosbazar/issues/20)
- **[V]** The issue list shows activity through 2026-11-17 and no title mentioning bans or Gameforge — [issues](https://github.com/hatz2/nosbazar/issues?q=is%3Aissue)
- **[S/C]** An old forum user warned that obvious NosBazar use could lead to an easy ban, in a roughly 2014 EasyBot thread. Anecdotal and unrelated to nosbazar.com — [thread](https://www.elitepvpers.com/forum/nostale-hacks-bots-cheats-exploits/3231480-bot-advanced-easybot-codewave-post28184510.html)
- **[S]** An official-board thread on "Nosbazar issues" (2020) concerns outages of the in-game bazaar, not the website — [thread](https://board.en.nostale.gameforge.com/index.php?thread/7879-nosbazar-issues/)
- **[S] Replacement candidate already public:** Gstar Bazar (nostar.fr) shows listings for Undercity, Dragonveil and FrosTale with quantity, unit price and last-check time — [Gstar Bazar](https://nostar.fr/en/bazar?serveur=FrosTale). **[V]** The page text does not state where the data comes from (page updated 2026-11-17).

### Inferences
- The October disconnections could have many causes; nothing found links them to Gameforge enforcement.
- Gstar Bazar is the most promising lead, but it is a website (other researchers' scope). Before treating it as independent, ask its operator about data origin and permission to reuse; it could itself depend on nosbazar.com.

### Gaps
- No community discussion of nosbazar.com downtime or replacements was found outside GitHub. Reddit, Discord and YouTube comments could not be examined.
- nosbazar.com's current status was not established: the reader returned no usable text.
