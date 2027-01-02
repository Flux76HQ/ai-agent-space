<div align="center">

<img src="public/icon-192.png" alt="AI Agent Space" width="128">

# AI Agent Space

**Zie wie er werkt, wie vastloopt en wie je nodig heeft.**

Een 3D-kantoor voor [Hermes Agent](https://hermes-agent.nousresearch.com/docs) op je eigen server. Volg een taak van de projecttafel tot de overdracht, of schakel op je telefoon over naar een compacte lijst.

🇬🇧 [English](README.md) · 🇳🇱 **Nederlands**

[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20PWA-blue)](#aan-de-slag)
[![Zelf hosten](https://img.shields.io/badge/zelf%20hosten-Docker-2496ED?logo=docker&logoColor=white)](#installatie-zelf-hosten)
[![Talen](https://img.shields.io/badge/talen-NL%20%7C%20EN-lightgrey)](#taal)
[![Images](https://img.shields.io/badge/Linux-amd64%20%7C%20arm64-375B68)](#stabiel-en-beta)

[![Trakteer op koffie](https://img.shields.io/badge/Trakteer%20op%20koffie-flux76-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/flux76)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-flux76-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/flux76)

[Handleiding](GUIDE.nl.md) · [Hermes instellen](GUIDE.nl.md#hermes-instellen-op-ubuntu) · [Collector koppelen](collector/README.nl.md) · [Versiegeschiedenis](CHANGELOG.md#nederlands) · [Een fout melden](https://github.com/Flux76HQ/ai-agent-space/issues/new)

<img src="docs/screenshots/space-nl.webp" alt="AI Agent Space met het team, openstaande vragen, dagtotalen en abonnementsmeters" width="960">

<sub>DEMO · Gesimuleerde activiteit en verbruik. <a href="docs/screenshots/office-nl.webp">Bekijk een opstelling met 40 agenten en projecttafels.</a></sub>

</div>

---

## Inhoud

- [Waarom AI Agent Space?](#waarom-ai-agent-space)
- [Wat kan het?](#wat-kan-het) · [Zo ziet het eruit](#zo-ziet-het-eruit)
- [Aan de slag](#aan-de-slag) · [Taal](#taal) · [Configuratie](#configuratie)
- [Beheer](#beheer) · [Gegevens en back-ups](#gegevens-en-back-ups)
- [Architectuur](#architectuur) · [Stabiel en beta](#stabiel-en-beta)
- [Meewerken](#meewerken) · [Privacy en beveiliging](#privacy-en-beveiliging)
- [Steun AI Agent Space](#steun-ai-agent-space) · [Licentie](#licentie)

## Waarom AI Agent Space?

Een ontwikkelaar kan een tool gebruiken terwijl een andere taak op je antwoord wacht. Open **Jij bent nodig** om de bevestigde verzoeken op volgorde van urgentie te bekijken. Kies een verzoek om de agent en de bijbehorende taak te zien. Mogelijke vragen uit Discord staan apart van bevestigde blokkades.

Het kantoor laat zien wat de collector heeft waargenomen. Na 60 seconden zonder nieuwe waarneming markeert de app de gegevens als verouderd. Stilte betekent niet dat een agent klaar is, offline is of pauze houdt.

## Wat kan het?

- **Kantoor** — Draai het kantoor, zoom in of kies een robot om te zien waar die aan werkt. Tijdelijke subagenten komen op bezoek. Bij een waargenomen pauze of vergadering lopen agenten via de gang naar de juiste ruimte. Het wandscherm en de verlichting volgen de tijd in Amsterdam.
- **Projecttafels** — Kies 8, 12 of 16 plaatsen, voeg een logo toe en kies een projectmanager uit de tafelgenoten. Zoek op naam, functie of project. Combineer bijvoorbeeld `atlas-` met **Niet aan deze tafel** om ontbrekende collega's te vinden. Alleen een expliciete toewijzing verandert hun plek.
- **Lijst** — Groepeer agenten op rol en klap alleen de groepen open die je nodig hebt. Elke kaart toont het toegewezen project, het huidige werk, recente sessies, het model, gemeld tokenverbruik, fouten en geplande taken. Per sessie zie je maximaal 200 waargenomen stappen, geen transcript of kostenschatting.
- **Takenbord, Activiteit en Planning** — Volg een taak over meerdere pogingen, bekijk de gemeten uitvoeringstijd, filter de tijdlijn en controleer de volgende uitvoering en het laatste resultaat van een geplande taak.
- **[Verbruik](GUIDE.nl.md#verbruik)** — Vergelijk de tokenaantallen van Claude, GPT en overige modellen per agent of huidig project. De [optionele timer](collector/README.nl.md#verbruik-en-abonnementslimieten) toont afzonderlijk de gemelde abonnementspercentages en resettijden.
- **Naar keuze** — Installeer de webapp, schakel privémeldingen per apparaat in, koppel de [chat voor de eigenaar](GUIDE.nl.md#optionele-chat-met-henk) of lees de [wiki](GUIDE.nl.md#wiki) uit je eigen GitHub-repository. De monitor werkt ook zonder deze extra's.

## Zo ziet het eruit

| Inloggen met een passkey | Resultaat en taakverloop |
|:---:|:---:|
| <img src="docs/screenshots/login-nl.webp" alt="Henk op het inlogscherm" width="410"> | <img src="docs/screenshots/task-nl.webp" alt="Een afgeronde demotaak met een kopieerbare samenvatting en uitklapbare stappen" width="530"> |

| Projecttafels | Tafelgenoten zoeken | Op je telefoon |
|:---:|:---:|:---:|
| <img src="docs/screenshots/tables-nl.webp" alt="Tafels met 16 en 12 zitplaatsen, projectnamen en projectmanagers" width="410"> | <img src="docs/screenshots/members-nl.webp" alt="Filteren op prefix tussen 40 gesimuleerde profielen met functie en project" width="410"> | <img src="docs/screenshots/phone-nl.webp" alt="Zoeken en filteren op projecttoewijzing op een telefoon" width="155"> |

<img src="docs/screenshots/usage-nl.webp" alt="Verbruik: abonnementslimieten en resettijden boven de tokenaantallen per agent" width="960">

De afbeeldingen tonen voorbeeldgegevens. De inlogopties hangen af van je instellingen. Lees hoe je [de tafels indeelt](GUIDE.nl.md#projecttafels-en-specialistentafels) of [de abonnementsmeters in het kantoor toont](GUIDE.nl.md#verbruik).

## Aan de slag

### Taal

De app kiest de eerste ondersteunde taal uit de voorkeuren van je browser. Staat daar geen Nederlands of Engels tussen, dan gebruikt de app Engels. Kies bij het inloggen of onder [Account → Taal](docs/screenshots/language-nl.webp) voor **Nederlands** of **English**. Je keuze wordt in die browser bewaard. Kies **Automatisch (browser)** om de browser weer te volgen. In de lokale ontwerpversie staat de taalkeuze bovenaan.

De ingebouwde teksten, voorbeeldgegevens en meldingen volgen je keuze. Eigen namen, taken, berichten en wikiartikelen blijven in de oorspronkelijke taal. De kantoorklok blijft op Amsterdamse tijd staan.

### Het kantoor uitproberen zonder Hermes

Voer in de projectmap met Node.js 24 en npm het volgende uit:

```sh
npm ci
npm run dev
```

Open het lokale adres dat Vite toont. Kies **Simulatie → Overleg en pauze** om agenten van ruimte te zien wisselen, of **40 agenten** voor een groter team. Stop met `Ctrl+C`. Deze lokale versie heeft geen inlogscherm of liveverbinding. Stel de ontwikkelserver niet beschikbaar op het netwerk. Gebruik voor inloggen of het bewaren van instellingen de Docker-versie met `OFFICE_MODE=demo`.

### Installatie (zelf hosten)

Gebruik Docker Compose op Linux, een permanente lokale map en een HTTPS-adres achter een reverse proxy. Voor Unraid of Dockhand staat de [stackconfiguratie in de handleiding](GUIDE.nl.md#unraid-en-dockhand).

1. Kopieer [.env.example](.env.example) naar `.env` naast [docker-compose.yml](docker-compose.yml). Houd dit bestand privé. Stel `AI_AGENT_SPACE_TAG=beta` in voor de gepubliceerde beta. De standaardwaarde `latest` werkt pas na publicatie van een stabiel image.
2. Maak de map uit `DATA_PATH` aan op de **Docker-host** en geef de ingestelde UID/GID schrijfrechten. Vul `PUBLIC_ORIGIN` exact in. Voer `openssl rand -hex 32` **drie keer** uit. Gebruik voor `APP_KEY`, `SETUP_KEY` en `COLLECTOR_TOKEN` elk een ander resultaat.
3. Kies `OFFICE_MODE=demo` om de app met inloggen te proberen, of `live` voor echte waarnemingen. Configureer [HTTPS en de liveverbinding](GUIDE.nl.md#nginx-proxy-manager-en-een-geïsoleerd-netwerk). Meld je zo nodig aan bij GHCR met leesrechten voor het pakket.
4. Start de stack en controleer de HTTP-status. Pas de poort aan als je een andere hostpoort gebruikt.

   ```sh
   docker compose up -d
   curl -i http://127.0.0.1:3080/healthz
   ```

5. Verwacht **204 No Content**. Open het HTTPS-adres, voer de installatiesleutel in en registreer een inlogmethode. Maak `SETUP_KEY` leeg, voer opnieuw `docker compose up -d` uit en log weer in. Voeg onder **Account** een tweede inlogmethode toe.
6. Voor livegegevens kun je [Hermes instellen op Ubuntu](GUIDE.nl.md#hermes-instellen-op-ubuntu) of [een bestaande installatie koppelen](GUIDE.nl.md#een-bestaande-installatie-koppelen). Het kantoor is leeg tot de eerste gegevens binnenkomen. Demo en live hebben elk hun eigen kantoorindeling.

### Wat draait er op de Hermes-machine?

De Docker-container draait het portaal, niet de agenten. Elk Hermes-profiel op Ubuntu krijgt een eigen bureau. Een lokale collector stuurt gefilterde waarnemingen via uitgaande HTTPS-verzoeken. Schakel de observerplug-in in voor elk profiel waarvan je liveactiviteit wilt zien. Voor monitoring heb je geen Discord, publiek Hermes-adres of Hermes-API-server nodig.

De [Ubuntu-handleiding](GUIDE.nl.md#hermes-instellen-op-ubuntu) behandelt de modelaanbieder, profielen, optionele tekst en spraak via Discord en de eerste livecontrole. **Henk** is de voorbeeldcoördinator en de naam in het chatvenster. Je kunt je bestaande standaardprofiel behouden.

### Als app installeren

Kies **Account → App installeren** in een ondersteunde browser. Gebruik op een iPhone of iPad Safari → Deel → Zet op beginscherm. Log apart in op de geïnstalleerde app. [Meldingen zijn optioneel](GUIDE.nl.md#de-app-installeren-en-meldingen-inschakelen). Zonder WebGL 2 opent **Lijst** in plaats van het kantoor.

## Configuratie

| Instelling | Wat vul je in? |
|---|---|
| `AI_AGENT_SPACE_TAG` | Kanaal of vaste versie van het image. Zie [Stabiel en beta](#stabiel-en-beta). |
| `DATA_PATH`, `PUID`, `PGID` | Bestaande absolute hostmap en een UID/GID met schrijfrechten (standaard `99:100`). De container koppelt deze map aan `/data`. |
| `PUBLIC_ORIGIN`, `WEB_PORT` | Browseradres zonder afsluitende slash, bijvoorbeeld `https://agents.example.org`. Hostpoort `3080` verwijst naar poort `3000` in de container. |
| `APP_KEY`, `SETUP_KEY` | Permanente encryptiesleutel en tijdelijke sleutel voor de eerste eigenaar. Bewaar de eerste apart bij je back-ups en maak de tweede na het instellen leeg. |
| `OFFICE_MODE`, `SOURCE_ID`, `COLLECTOR_TOKEN` | `live` of `demo`, één bron-ID (standaard `office`) en een apart token voor de collector. Gebruik dezelfde bron-ID en hetzelfde token op de VM. |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Optioneel. Vul voor [Authentik](GUIDE.nl.md#toegangsbeleid) alle drie in. Registreer het exacte terugkeeradres `/auth/callback` op je eigen domein. |
| `CHAT_BRIDGE_TOKEN` | Apart, optioneel token voor [chat](GUIDE.nl.md#optionele-chat-met-henk). Laat leeg om uit te schakelen. |
| `WIKI_GITHUB_REPOSITORY`, `WIKI_GITHUB_TOKEN` | Optionele [wiki](GUIDE.nl.md#wiki). Vul zowel `eigenaar/repository` als een token met alleen leesrechten in, ook als je eerder alleen een token gebruikte. |
| `WIKI_JS_ORIGIN` | Optioneel HTTPS-adres voor herkenning van Wiki.js-links in de chat, bijvoorbeeld `https://wiki.example.org`. |

## Beheer

| Handeling | Opdracht of controle |
|---|---|
| Starten of opnieuw aanmaken | `docker compose up -d` |
| Container controleren | `docker compose ps` en `curl -i http://127.0.0.1:3080/healthz` |
| Livegegevens controleren | Log in en controleer of er een nieuwe waarneming is. Een werkende database zegt niets over de collectorverbinding. |
| Logs bekijken | `docker compose logs --tail=100 space` |
| Stoppen | `docker compose down` |
| Bijwerken | Maak een back-up van de gestopte stack. Voer `docker compose pull` en `docker compose up -d` uit. Controleer de status, log in en kies **Nu verversen** als die optie verschijnt. |

### Nginx Proxy Manager en een geïsoleerd netwerk

Laat de proxy TLS afhandelen. Behoud `Host` en `Authorization`. Schakel buffering en caching uit op `/api/v1/live` en laat de verbinding open. De VM maakt zelf uitgaande HTTPS-verbindingen. Je hoeft geen inkomende poort naar Hermes te openen. Zie de [netwerktabel, SSE-instellingen en verbindingscontrole](GUIDE.nl.md#nginx-proxy-manager-en-een-geïsoleerd-netwerk).

## Gegevens en back-ups

SQLite staat in `/data/space.sqlite`. Stop de stack voordat je **de hele map `DATA_PATH`** kopieert, inclusief de journaalbestanden. Bewaar de beveiligde instellingen en de bijbehorende `APP_KEY` apart. Voor herstel stop je de stack, zet je de map en rechten terug en herstel je de oorspronkelijke sleutel en het bijbehorende image. Start de app en controleer of inloggen en livegegevens werken. Alleen `DATA_PATH` wijzigen verplaatst geen gegevens.

[Migratie en herstel van de eigenaar](GUIDE.nl.md#bijwerken-back-ups-migratie-en-herstel) · [Maak apart een back-up van de collector op de VM](collector/README.nl.md#bijwerken-token-vervangen-stoppen-of-verwijderen)

## Architectuur

```mermaid
flowchart LR
  subgraph VM["Ubuntu-VM"]
    H["Hermes-profielen en observer"] -->|Lokale waarnemingen| C["Collector met alleen leesrechten"]
  end
  C -->|Gefilterde gebeurtenissen via HTTPS| P["Reverse proxy"]
  P --> S["Node.js en Fastify"]
  S <--> D[("SQLite")]
  S -->|SSE via proxy na inloggen| W["React-kantoor en lijst"]
```

De collector filtert metadata voordat ze in de wachtrij komen. De server controleert het [gegevensformaat v1](EVENTS.nl.md), bewaart een begrensde geschiedenis en stuurt wijzigingen naar de browser. De simulator gebruikt hetzelfde formaat. De 3D-weergave laadt Three.js en React Three Fiber pas wanneer dat nodig is. Eén installatie volgt één bron, één Hermes-hoofdmap en één takenbord.

## Stabiel en beta

| Kanaal | Imagetags op `ghcr.io/flux76hq/ai-agent-space` | Publicatie |
|---|---|---|
| Beta | `beta`, `beta-<commit SHA>` | Bij een push naar `beta` |
| Stabiel | `latest`, `stable`, `X.Y.Z` | Bij een overeenkomende tag `vX.Y.Z` op een commit die bereikbaar is vanaf `main` |

Gebruik aparte gegevensmappen voor stabiel en beta. Alleen een merge naar `main` publiceert **geen** stabiel image. Zie de [versiegeschiedenis](CHANGELOG.md#nederlands), het [versiebestand](VERSION) en de [publicatieworkflow](.github/workflows/publish.yml).

## Meewerken

Richt een pull request vanuit dezelfde repository op `beta`. Alleen `beta` kan naar `main` worden gepromoveerd. Installeer de afhankelijkheden en voer `npm run build` en `npm test` uit. Installeer Chromium met `npx playwright install --only-shell chromium` en voer `npm run test:browser` uit. Zie [versiebeheer en CI](GUIDE.nl.md#controles-en-releasebeleid) en de [technische richtlijnen](app-engineering-conformance.nl.md).

## Privacy en beveiliging

Eén eigenaar kan inloggen met een passkey, een wachtwoord met TOTP of OIDC. Met een werkend alternatief kun je inloggen met een wachtwoord uitschakelen. De monitor verstuurt geen prompts, transcripten, bestandsinhoud of tooluitvoer. Zet geen geheimen in namen of taaktitels. De app heeft geen externe analyses, lettertypen of CDN's nodig.

Probeer een probleem na te bootsen in **DEMO**. Deel de versie, de stappen en het verwachte gedrag. Deel nooit `.env`, een Hermes-hoofdmap, databases, onbewerkte logs, tokens, inloglinks of schermafbeeldingen van echt werk. Lees hoe je [veilig problemen oplost](GUIDE.nl.md#problemen-oplossen-zonder-privégegevens-te-delen).

### Optionele chat met Henk

Chat staat **standaard uit**. Anders dan de monitor kan de chat de standaardagent opdrachten geven met de rechten die deze al heeft. Verzoeken om de planning of wiki te wijzigen beginnen als concept. Controleer ze voordat je ze verstuurt. Het portaal bewaart chatberichten en bijlagen zeven dagen versleuteld. Hermes en de modelaanbieders hebben hun eigen bewaarbeleid. Zie [chatbrug, proxylimieten en bestanden](GUIDE.nl.md#optionele-chat-met-henk).

## Steun AI Agent Space

Helpt AI Agent Space je bij het aansturen van je team? Steun de ontwikkeling via [Buy Me a Coffee](https://buymeacoffee.com/flux76) of [Ko-fi](https://ko-fi.com/flux76).

## Licentie

Er is nog geen projectlicentie gekozen. Alle rechten voorbehouden. Zie de [bronnen en licenties van derden](CREDITS.nl.md) voor de onderdelen en illustraties.

---

<div align="center">
<sub>Met ❤️ gemaakt in Nederland door <a href="https://flux76.com">Flux76</a></sub>
</div>
