# Changelog

[English](#english) · [Nederlands](#nederlands)

Each version has notes in both languages. For the first promotion from beta, include the changes below and the [full application overview](#v0029).

Elke versie heeft toelichting in beide talen. Neem bij de eerste promotie van beta ook het [volledige appoverzicht](#v0029) mee.

## v0.0.34

### English

Henk welcomes you with a new illustration on the sign-in screen. A configured passkey comes first; other enabled methods remain available. The office has an updated light and dark theme, a visible team roster and daily totals on larger screens. Task details let you search within the filtered board, expand steps and copy a reported completion summary when available.

**Upgrade:** deploy the portal only. No collector, authentication or Hermes configuration changes are needed.

### Nederlands

Henk verwelkomt je met een nieuwe illustratie op het inlogscherm. Een ingestelde passkey staat vooraan. Andere ingeschakelde inlogmethoden blijven beschikbaar. Het kantoor heeft een vernieuwd licht en donker thema, met de teamlijst en dagtotalen in beeld op grotere schermen. In de taakdetails kun je zoeken binnen het gefilterde bord, stappen uitklappen en een gemelde samenvatting van een afgeronde taak kopiëren.

**Bijwerken:** werk alleen het portaal bij. De collector, inloginstellingen en Hermes kunnen ongewijzigd blijven.

## v0.0.33

### English

**Usage** shows Claude, GPT and other session tokens by agent, current project and in total. Choose today, 7 days, 30 days or all retained sessions. Account percentages and reset times come from separate provider readings, never token estimates.

**Office** adds optional Claude and GPT meters below the team. Switch between five-hour and weekly limits or hide the meters using the gauge in the camera controls.

**Upgrade:** deploy the portal first, then [update the collector](collector/README.md#usage-and-account-limits). Enable the optional user timer for the default profile's Claude and ChatGPT/Codex limits. No change to Hermes plugins or credentials is required.

### Nederlands

**Verbruik** toont de sessietokens van Claude, GPT en overige modellen per agent, huidig project en in totaal. Kies vandaag, 7 dagen, 30 dagen of alle bewaarde sessies. Abonnementspercentages en resettijden komen uit afzonderlijke metingen van de aanbieders, nooit uit tokenschattingen.

**Kantoor** toont onder het team optionele meters voor Claude en GPT. Wissel tussen vijf uur en een week of verberg de meters via het metericoon bij de cameraknoppen.

**Bijwerken:** installeer eerst het portaal en [werk daarna de collector bij](collector/README.nl.md#verbruik-en-abonnementslimieten). Schakel de optionele gebruikerstimer in voor de Claude- en ChatGPT/Codex-limieten van het standaardprofiel. De Hermes-plug-ins en inloggegevens hoeven niet te veranderen.

## v0.0.32

### English

Pull request checks and container builds now run on GitHub-hosted Ubuntu 24.04 runners. They no longer wait for a private runner. The beta and stable image tags are unchanged.

**Upgrade:** no action is needed for the runner change. If you use the wiki and are upgrading from 0.0.30 or earlier, follow the [wiki setup instructions](GUIDE.md#wiki).

### Nederlands

De controles van pull requests en het bouwen van containerimages draaien nu op Ubuntu 24.04-runners van GitHub. Ze hoeven niet meer op een eigen runner te wachten. De imagetags voor beta en stabiel blijven gelijk.

**Bijwerken:** voor de runnerwissel hoef je niets aan te passen. Gebruik je de wiki en kom je van 0.0.30 of ouder, volg dan de [wiki-instructies](GUIDE.nl.md#wiki).

## v0.0.31

### English

**Choose your own wiki repository.** The reader, chat links and change requests now use server settings instead of a built-in repository and domain.

**Upgrade:** if you use the wiki, update Compose and set `WIKI_GITHUB_REPOSITORY` alongside `WIKI_GITHUB_TOKEN`. Set `WIKI_JS_ORIGIN` for Wiki.js links in chat. Recreate the portal container. The wiki stays off without a repository and token. [Setup instructions](GUIDE.md#wiki).

### Nederlands

**Kies je eigen wikirepository.** De lezer, chatlinks en wijzigingsverzoeken gebruiken nu serverinstellingen in plaats van een vaste repository en domeinnaam.

**Bijwerken:** gebruik je de wiki, werk dan Compose bij en stel `WIKI_GITHUB_REPOSITORY` in naast `WIKI_GITHUB_TOKEN`. Stel `WIKI_JS_ORIGIN` in voor Wiki.js-links in de chat. Maak de portaalcontainer opnieuw aan. Zonder repository en token blijft de wiki uit. [Installatie-instructies](GUIDE.nl.md#wiki).

## v0.0.30

### English

**Choose Dutch or English without reloading the office.**

- The app follows the first supported browser language, with English as the fallback. Choose a language at sign-in or under **Account → Language**. **Automatic (browser)** clears your override.
- The office signs, demo scenarios, task board, session history, chat controls, wiki controls, notifications and offline message follow the selected language. Names, live task descriptions, messages and wiki articles stay as supplied. The clock still shows Amsterdam time.
- Both [READMEs](README.md), the [operator guide](GUIDE.md), [Hermes setup](GUIDE.md#set-up-hermes-on-ubuntu), [collector instructions](collector/README.md) and technical references now link to their other language. Screenshots use local demo data.

**Upgrade:** update the portal and refresh open clients. No database migration, Hermes update, new secret or collector change is needed. The language preference is local to the browser.

### Nederlands

**Kies Nederlands of Engels zonder het kantoor opnieuw te laden.**

- De app volgt de eerste ondersteunde browsertaal en valt terug op Engels. Kies een taal bij het inloggen of via **Account → Taal**. Met **Automatisch (browser)** verwijder je de handmatige keuze.
- De borden in het kantoor, demo's, het takenbord, de sessiegeschiedenis, de bediening van chat en wiki, meldingen en het offlinescherm volgen de gekozen taal. Namen, live taakbeschrijvingen, berichten en wikiartikelen blijven zoals ze zijn aangeleverd. De klok blijft op Amsterdamse tijd staan.
- Beide [README's](README.nl.md), de [handleiding](GUIDE.nl.md), de [Hermes-installatie](GUIDE.nl.md#hermes-instellen-op-ubuntu), de [collectorinstructies](collector/README.nl.md) en de technische documentatie verwijzen naar de andere taalversie. De schermafbeeldingen tonen lokale demogegevens.

**Bijwerken:** werk het portaal bij en ververs openstaande schermen. Er is geen databasemigratie, Hermes-update, nieuwe sleutel of aanpassing van de collector nodig. De taalkeuze wordt in de browser bewaard.

## v0.0.29

### English

**AI Agent Space: your Hermes team in one office**

_Prepared for the first promotion from beta to stable. See [published tags](https://github.com/Flux76HQ/ai-agent-space/tags) for availability._

#### Highlights

Open **Jij bent nodig** to see who is waiting for an answer. Select a request to find the agent, the task and the latest observed steps. Use the 3D office to see how the team is organised, or expand a single role in **Lijst** on a smaller screen.

#### Features

- **Follow live work** ([#1](https://github.com/Flux76HQ/ai-agent-space/pull/1), [#3](https://github.com/Flux76HQ/ai-agent-space/pull/3), [#5](https://github.com/Flux76HQ/ai-agent-space/pull/5), [#7](https://github.com/Flux76HQ/ai-agent-space/pull/7)). Each discovered profile has a desk. Watch tools, temporary visitors, handoffs and confirmed meetings. After 60 seconds without a fresh observation, the office shows stale information instead of guessing what happened.
- **Organise project teams** ([#11](https://github.com/Flux76HQ/ai-agent-space/pull/11), [#24](https://github.com/Flux76HQ/ai-agent-space/pull/24), [#25](https://github.com/Flux76HQ/ai-agent-space/pull/25)). Set outfits and fixed seats, choose a round table for 8, 12 or 16, add a logo and name a project manager. Filter by prefix and actual assignment separately. A corridor connects the work floor to meeting rooms and lounges. Try **40 agenten** in DEMO.
- **Find the right session** ([#19](https://github.com/Flux76HQ/ai-agent-space/pull/19), [#21](https://github.com/Flux76HQ/ai-agent-space/pull/21), [#22](https://github.com/Flux76HQ/ai-agent-space/pull/22), [#23](https://github.com/Flux76HQ/ai-agent-space/pull/23)). Expand a role or agent, filter activity, inspect task run time and check scheduled jobs. A recent session shows up to 200 observed steps and reported token usage where available, without displaying a transcript or estimating subscription costs.
- **Sign in from a browser or installed app** ([#2](https://github.com/Flux76HQ/ai-agent-space/pull/2), [#9](https://github.com/Flux76HQ/ai-agent-space/pull/9), [#18](https://github.com/Flux76HQ/ai-agent-space/pull/18)). Use a passkey, password with TOTP or OIDC. Enable private notifications per device. Browser sessions last eight hours; opening the installed app renews its separate 14-day session.
- **Optional chat and wiki** ([#8](https://github.com/Flux76HQ/ai-agent-space/pull/8), [#13](https://github.com/Flux76HQ/ai-agent-space/pull/13), [#15](https://github.com/Flux76HQ/ai-agent-space/pull/15), [#16](https://github.com/Flux76HQ/ai-agent-space/pull/16), [#20](https://github.com/Flux76HQ/ai-agent-space/pull/20)). Search the agent wiki, exchange files with Henk and review draft requests for schedule or wiki changes. Sensitive reply lines can be masked; ambiguous replies are withheld. The monitor is read-only. Sending a chat message can cause the agent to act.

#### Bug fixes

- A large initial snapshot could disconnect live updates. The server now waits for the stream to drain ([#10](https://github.com/Flux76HQ/ai-agent-space/pull/10)).
- Possible Discord questions no longer count as confirmed requests. A blocked task can stay visible while the same agent works elsewhere ([#6](https://github.com/Flux76HQ/ai-agent-space/pull/6), [#8](https://github.com/Flux76HQ/ai-agent-space/pull/8)).
- Returning to the office restores the camera. Pinching or scrolling zooms the scene without resizing the controls. A new deployment offers a refresh instead of interrupting the current view ([#4](https://github.com/Flux76HQ/ai-agent-space/pull/4), [#12](https://github.com/Flux76HQ/ai-agent-space/pull/12), [#14](https://github.com/Flux76HQ/ai-agent-space/pull/14), [#17](https://github.com/Flux76HQ/ai-agent-space/pull/17)).

#### Documentation and operations

The [guide](GUIDE.md) covers Docker Compose, Unraid, Dockhand, HTTPS streaming, login and recovery. The [collector guide](collector/README.md) covers Hermes 1.1.1 on Ubuntu. Images target Linux amd64 and arm64.

#### Upgrade notes

1. **New installation:** follow the [quick start](README.md#getting-started). For a trial, choose `OFFICE_MODE=demo`. Use a separate persistent directory for each deployment.
2. **Existing beta:** stop the stack and back up the entire `DATA_PATH` and protected settings. Keep the matching `APP_KEY`. Deploy the portal first, check `/healthz` for HTTP 204, sign in and verify fresh data. Existing project tables keep eight seats. Before rolling back to an older portal, restore its matching backup: older versions reject the new table settings.
3. **Hermes VM:** no change is needed for an existing 0.0.26 monitoring collector. Earlier collectors may not supply session steps. If needed, [update the collector](collector/README.md#session-history-0026) after the portal. The optional [chat bridge](collector/README.md#protected-replies-0023) is separate.

#### Version

First application version proposed for `main`: `0.0.29`. SQLite creates the required tables on startup. No manual database migration is needed.

### Nederlands

**AI Agent Space: je Hermes-team in één kantoor**

_Voorbereid voor de eerste promotie van beta naar stabiel. Zie de [gepubliceerde tags](https://github.com/Flux76HQ/ai-agent-space/tags) voor beschikbaarheid._

#### Hoogtepunten

Open **Jij bent nodig** om te zien wie op je antwoord wacht. Kies een verzoek om de agent, de taak en de laatste waargenomen stappen te bekijken. In het 3D-kantoor zie je hoe je team is ingedeeld. Op een kleiner scherm kun je in **Lijst** één rol openklappen.

#### Nieuw

- **Volg het werk live** ([#1](https://github.com/Flux76HQ/ai-agent-space/pull/1), [#3](https://github.com/Flux76HQ/ai-agent-space/pull/3), [#5](https://github.com/Flux76HQ/ai-agent-space/pull/5), [#7](https://github.com/Flux76HQ/ai-agent-space/pull/7)). Elk gevonden profiel krijgt een bureau. Je ziet welke hulpmiddelen een agent gebruikt, wie tijdelijk meewerkt, wie een taak overdraagt en wie aantoonbaar in overleg is. Na 60 seconden zonder nieuwe waarneming markeert het kantoor de gegevens als verouderd.
- **Deel projectteams in** ([#11](https://github.com/Flux76HQ/ai-agent-space/pull/11), [#24](https://github.com/Flux76HQ/ai-agent-space/pull/24), [#25](https://github.com/Flux76HQ/ai-agent-space/pull/25)). Kies outfits en vaste werkplekken, maak een ronde tafel voor 8, 12 of 16 medewerkers, voeg een logo toe en wijs een projectmanager aan. Filter apart op prefix en daadwerkelijke toewijzing. Een gang verbindt de kantoortuin met de vergaderkamers en pauzeruimtes. Probeer **40 agenten** in DEMO.
- **Vind de juiste sessie** ([#19](https://github.com/Flux76HQ/ai-agent-space/pull/19), [#21](https://github.com/Flux76HQ/ai-agent-space/pull/21), [#22](https://github.com/Flux76HQ/ai-agent-space/pull/22), [#23](https://github.com/Flux76HQ/ai-agent-space/pull/23)). Klap een rol of agent open, filter de activiteit en bekijk de uitvoeringstijd en geplande taken. Per recente sessie zie je maximaal 200 waargenomen stappen en, indien beschikbaar, het gemelde tokenverbruik. Je ziet geen gesprekstranscript of schatting van abonnementskosten.
- **Log in via de browser of de geïnstalleerde app** ([#2](https://github.com/Flux76HQ/ai-agent-space/pull/2), [#9](https://github.com/Flux76HQ/ai-agent-space/pull/9), [#18](https://github.com/Flux76HQ/ai-agent-space/pull/18)). Gebruik een passkey, een wachtwoord met TOTP of OIDC. Schakel privémeldingen per apparaat in. Een browsersessie duurt acht uur. Bij het openen van de geïnstalleerde app wordt de aparte sessie met veertien dagen verlengd.
- **Optionele chat en wiki** ([#8](https://github.com/Flux76HQ/ai-agent-space/pull/8), [#13](https://github.com/Flux76HQ/ai-agent-space/pull/13), [#15](https://github.com/Flux76HQ/ai-agent-space/pull/15), [#16](https://github.com/Flux76HQ/ai-agent-space/pull/16), [#20](https://github.com/Flux76HQ/ai-agent-space/pull/20)). Doorzoek de agentwiki, wissel bestanden uit met Henk en controleer conceptverzoeken voor wijzigingen in de planning of wiki. Gevoelige regels kunnen worden afgeschermd. Bij twijfel wordt het antwoord tegengehouden. De monitor heeft alleen leesrechten. Een verstuurd chatbericht kan de agent wel iets laten uitvoeren.

#### Opgeloste fouten

- Bij veel gegevens kon de liveverbinding direct na het openen wegvallen. De server wacht nu totdat er weer ruimte is om gegevens te versturen ([#10](https://github.com/Flux76HQ/ai-agent-space/pull/10)).
- Mogelijke Discord-vragen tellen niet meer als bevestigde verzoeken. Een geblokkeerde taak blijft zichtbaar als dezelfde agent elders doorwerkt ([#6](https://github.com/Flux76HQ/ai-agent-space/pull/6), [#8](https://github.com/Flux76HQ/ai-agent-space/pull/8)).
- Bij terugkeer in het kantoor staat de camera weer op dezelfde plek. Knijpen of scrollen zoomt alleen het kantoor, niet de bediening. Na een update kies je zelf wanneer je ververst ([#4](https://github.com/Flux76HQ/ai-agent-space/pull/4), [#12](https://github.com/Flux76HQ/ai-agent-space/pull/12), [#14](https://github.com/Flux76HQ/ai-agent-space/pull/14), [#17](https://github.com/Flux76HQ/ai-agent-space/pull/17)).

#### Documentatie en beheer

De [handleiding](GUIDE.nl.md) behandelt Docker Compose, Unraid, Dockhand, livegegevens via HTTPS, inloggen en herstel. De [collectorhandleiding](collector/README.nl.md) beschrijft Hermes 1.1.1 op Ubuntu. Er zijn containerimages voor Linux op amd64 en arm64.

#### Bijwerken

1. **Nieuwe installatie:** volg de [snelstart](README.nl.md#aan-de-slag). Kies `OFFICE_MODE=demo` om de app uit te proberen. Gebruik voor elke installatie een eigen permanente gegevensmap.
2. **Bestaande beta:** stop de stack en maak een back-up van de volledige map `DATA_PATH` en de afgeschermde instellingen. Bewaar de bijbehorende `APP_KEY`. Werk eerst het portaal bij, controleer of `/healthz` HTTP 204 geeft, log in en controleer of er actuele gegevens binnenkomen. Bestaande projecttafels houden acht plaatsen. Zet bij terugkeer naar een ouder portaal de bijbehorende back-up terug: oudere versies accepteren de nieuwe tafelinstellingen niet.
3. **Hermes-VM:** een bestaande monitoringcollector op 0.0.26 hoeft niet te worden aangepast. Oudere collectors leveren mogelijk geen sessiestappen. [Werk de collector zo nodig bij](collector/README.nl.md#sessiegeschiedenis-0026) na het portaal. De optionele [chatbridge](collector/README.nl.md#afgeschermde-antwoorden-0023) staat hier los van.

#### Versie

Eerste voorgestelde appversie voor `main`: `0.0.29`. SQLite maakt de benodigde tabellen bij het opstarten aan. Er is geen handmatige databasemigratie nodig.

### Included PRs and commits / Opgenomen PR's en commits

<details>
<summary>Beta 0.0.1–0.0.29 · 25 pull requests</summary>

| PR | Change / Wijziging | Commits | Merge |
|---|---|---|---|
| [#1](https://github.com/Flux76HQ/ai-agent-space/pull/1) | 3D office, simulator and Linux checks | `68a465b`, `467d85d` | `7734888` |
| [#2](https://github.com/Flux76HQ/ai-agent-space/pull/2) | Sign-in and persistent deployment | `c0eb741` | `53b614a` |
| [#3](https://github.com/Flux76HQ/ai-agent-space/pull/3) | Hermes collector, browser and container checks | `d35cee4`, `b091e23`, `394a059`, `381566d` | `a4e4ed7` |
| [#4](https://github.com/Flux76HQ/ai-agent-space/pull/4) | Navigation and walking routes | `fb8c95d` | `3eed5e7` |
| [#5](https://github.com/Flux76HQ/ai-agent-space/pull/5) | Verified meeting attendance | `f92df28` | `f963972` |
| [#6](https://github.com/Flux76HQ/ai-agent-space/pull/6) | Confirmed requests and Discord hints | `ae7a572` | `27eb6d0` |
| [#7](https://github.com/Flux76HQ/ai-agent-space/pull/7) | Robot characters and day/night office | `d7a995e` | `673dbcd` |
| [#8](https://github.com/Flux76HQ/ai-agent-space/pull/8) | Task questions and optional chat | `231998a` | `acfbd7e` |
| [#9](https://github.com/Flux76HQ/ai-agent-space/pull/9) | PWA, push alerts, task history and chat queue | `8167d52` | `9a86822` |
| [#10](https://github.com/Flux76HQ/ai-agent-space/pull/10) | Large live snapshots | `3f01e03` | `d174682` |
| [#11](https://github.com/Flux76HQ/ai-agent-space/pull/11) | Role outfits, seating and file sharing | `d775481` | `f3d3ac3` |
| [#12](https://github.com/Flux76HQ/ai-agent-space/pull/12) | Office-only zoom | `5a3ff13` | `3107582` |
| [#13](https://github.com/Flux76HQ/ai-agent-space/pull/13) | Read-only wiki | `d07be73` | `99913ce` |
| [#14](https://github.com/Flux76HQ/ai-agent-space/pull/14) | Saved camera and update prompt | `0bb92a5` | `fe09e6f` |
| [#15](https://github.com/Flux76HQ/ai-agent-space/pull/15) | Wiki search | `10ed898` | `c172db4` |
| [#16](https://github.com/Flux76HQ/ai-agent-space/pull/16) | Chat links | `5e84d40` | `2e1747e` |
| [#17](https://github.com/Flux76HQ/ai-agent-space/pull/17) | Full-width office | `fc830fa` | `badc0e4` |
| [#18](https://github.com/Flux76HQ/ai-agent-space/pull/18) | Standalone session renewal | `62257c6` | `84aa182` |
| [#19](https://github.com/Flux76HQ/ai-agent-space/pull/19) | Task time, role grouping and planning | `13395da` | `1064a85` |
| [#20](https://github.com/Flux76HQ/ai-agent-space/pull/20) | Protected replies | `0bcd0ac` | `6ff85d7` |
| [#21](https://github.com/Flux76HQ/ai-agent-space/pull/21) | Inline details and role-filtered activity | `70427a7` | `2a8620a` |
| [#22](https://github.com/Flux76HQ/ai-agent-space/pull/22) | Session steps and demo deduplication | `a696e98`, `b50b252` | `527cc26` |
| [#23](https://github.com/Flux76HQ/ai-agent-space/pull/23) | Collapsible roles | `048429b` | `7c8ecab` |
| [#24](https://github.com/Flux76HQ/ai-agent-space/pull/24) | Project tables, logos and managers | `47b928c` | `db7fca0` |
| [#25](https://github.com/Flux76HQ/ai-agent-space/pull/25) | Larger tables, connected rooms and member filters | `bc6319f` | `65fc112` |

</details>
