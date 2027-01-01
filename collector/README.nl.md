# Hermes 1.1.1 koppelen aan AI Agent Space

[English](README.md) · [Nederlands](README.nl.md)

Nieuw met Hermes? Begin bij de [installatiehandleiding voor Ubuntu](../GUIDE.nl.md#hermes-instellen-op-ubuntu)
voor het model, de profielen en de optionele Discord-gateway. Ben je al verbonden,
[controleer dan de livegegevens](../GUIDE.nl.md#de-eerste-livewaarneming-controleren)
voordat je iets wijzigt.

Kies een taal op het inlogscherm of via **Account → Taal** (in het Engels
**Account → Language**). **Automatisch (browser)** volgt je browservoorkeuren
en valt terug op Engels. Een handmatige keuze wordt per browser opgeslagen,
niet op de Hermes-VM.

Installeer de collector op **de Ubuntu-VM waarop Hermes draait**, als de
gebruiker die de Hermes-dienst zonder beheerrechten uitvoert. De kleine SDK-plug-in
verstuurt lokaal datagrammen zonder op antwoord te wachten en gebruikt geen HTTP.
Een aparte systemd-gebruikersdienst leest en filtert lokale metadata, beheert een
afgeschermde wachtrij en maakt via HTTPS verbinding met de app. Geen van beide
onderdelen start of wijzigt agenten, geeft goedkeuring of stuurt agenten berichten.
Voor monitoring heb je geen Hermes-API-server of oud dashboard nodig. De
[optionele chat voor de eigenaar](#optionele-chat-voor-de-eigenaar) draait apart.

```mermaid
flowchart LR
  subgraph VM["Geïsoleerde Ubuntu-VM"]
    P["Hermes-SDK-plug-in per profiel"] -->|Unix-datagram| C["Collector + begrensde wachtrij"]
    M["Metadata van profielen, sessies, geplande taken en bord"] -->|alleen lokaal lezen| C
  end
  C -->|"HTTPS POST /api/v1/events"| N["Nginx Proxy Manager"]
  N --> S["Unraid: Node + SQLite"]
  B["Browser"] -->|"HTTPS + afgeschermde SSE"| N
```

<a id="before-installation"></a>

## Vóór de installatie

1. Behoud in Dockhand de bestaande `DATA_PATH` en `APP_KEY`. Gebruik de
   serverversie die bij deze collector hoort. Stel `OFFICE_MODE=live`,
   `SOURCE_ID=office` (of een eigen ID) en een apart, willekeurig `COLLECTOR_TOKEN`
   van minstens 32 tekens in. Rol de stack opnieuw uit. Echte gegevens en DEMO
   blijven altijd gescheiden. Vóór de eerste levering is een leeg kantoor normaal.
2. Sta voor monitoring uitgaand TCP-verkeer op poort 443 (of de gekozen HTTPS-poort)
   toe **van deze VM naar de proxy**. Hermes kan daarnaast toegang tot de
   modelprovider en berichtendiensten nodig hebben. Je hoeft geen poort naar
   Hermes door te sturen en hebt geen externe SQLite-toegang, gedeeld volume of
   extra Docker-netwerk nodig. Zorg dat DNS en tijdsynchronisatie werken.
   Zie de [verbindingstabel en NPM-instellingen](../GUIDE.nl.md#nginx-proxy-manager-en-een-geïsoleerd-netwerk).
   Alleen de exacte POST voor gebeurtenissen valt buiten de browseraanmelding
   op de proxy. Schakel tokenauthenticatie of TLS-controle **niet** uit.
   Stuur het token niet naar Authentik.
3. Voer het volgende op de VM uit. Vul de werkelijke origin in, inclusief
   poortnummer als je geen standaardpoort gebruikt:

```bash
SPACE_URL=https://agents.example.org
curl --proto '=https' --connect-timeout 5 --max-time 10 -sS -o /dev/null \
  -w 'HTTP %{http_code}\n' -H 'Content-Type: application/json' -d '[]' \
  "${SPACE_URL%/}/api/v1/events"
```

Je verwacht **401**. Bij een omleiding heeft de aanmelding op de proxy de POST
onderschept. Een 2xx zonder token is onjuist. Gebruik voor een privé-CA
`curl --cacert` en stel hieronder `ca_file` in. Gebruik nooit `-k`. Een 401
op zichzelf zegt niets over de geldigheid van het token.

<a id="install-and-verify"></a>

## Installeren en controleren

Je hebt Ubuntu 22.04 of nieuwer, Python 3.10+, SQLite 3.35+, PyYAML,
systemd-gebruikersdiensten, een lokaal bestandssysteem en een gewone thuismap nodig.
Er worden geen pakketten in de Hermes-omgeving geïnstalleerd. Installeer als
Hermes-gebruiker de vereiste systeempakketten en schakel zo nodig opstarten
zonder interactieve aanmelding in:

```bash
sudo apt-get install python3 python3-yaml tzdata ca-certificates
sudo loginctl enable-linger "$(id -un)"
hermes profile list
```

Haal de gecontroleerde map `collector/` uit de repository op. Gebruik voor een
bètaversie een Git-account dat al toegang heeft:

```bash
git clone --branch beta --single-branch https://github.com/Flux76HQ/ai-agent-space.git
cd ai-agent-space/collector
bash setup.sh install
nano ~/.config/ai-agent-space/config.ini
```

Vervang voor een stabiele installatie `beta` in het klooncommando door de
gepubliceerde tag `vX.Y.Z` die bij het portaal hoort. Volg voor een bestaande
installatie [Verbruik en abonnementslimieten](#verbruik-en-abonnementslimieten).

Neem bij `origin` de letterlijke waarde van `SPACE_URL` over (zonder pad) en
gebruik bij `source_id` dezelfde waarde als bij `SOURCE_ID`. De standaardwaarden
zijn `hermes_home = ~/.hermes` en als bord `<hermes_home>/kanban.db`. Geef voor
een bord met een eigen naam het absolute pad naar **één** `kanban.db` op.
De collector vindt de profielmappen automatisch. In de secties `[names]` en
`[roles]` kun je per officiële profiel-ID een eigen weergavenaam en rol instellen.
Haal bijvoorbeeld het commentaarteken weg bij `default = Henk` onder `[names]`
als het standaardprofiel geen weergavenaam heeft. Zet nooit tokens in het INI-bestand.

Plak in Bash bij de afgeschermde invoer hetzelfde collectortoken als in Dockhand:

```bash
umask 077
read -rsp 'Collector token: ' space_token; echo
printf '%s\n' "$space_token" > ~/.config/ai-agent-space/token
unset space_token
chmod 600 ~/.config/ai-agent-space/token
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check
```

Je verwacht minstens één gevonden profiel en een bevestigde **204** voor een
lege batch. Dit controleert of het token wordt geaccepteerd, niet de livemodus
of de bron-ID. Start de dienst:

```bash
systemctl --user enable --now ai-agent-space.service
systemctl --user status ai-agent-space.service
journalctl --user -u ai-agent-space.service -n 30 --no-pager
```

Open de app. De metadata zouden binnen één scaninterval moeten verschijnen.
Zonder recente waarnemingen is de status van een bureau onbekend, niet offline.
Schakel daarna per gewenst profiel livesignalen in. Controleer de plug-in eerst:
zoals elke plug-in draait die met de rechten van het profiel.
Valideer vanuit `collector/` met je geïnstalleerde versie van Hermes:

```bash
hermes plugins manifest ./ai-agent-space --check
hermes plugins validate ./ai-agent-space --require-sdk
bash setup.sh plugin default
hermes -p default plugins enable ai-agent-space
```

Herhaal de laatste twee opdrachten met de officiële naam van elk extra profiel,
ook voor profielen die je later maakt. Een nieuw profiel krijgt ook zonder deze
stap een bureau, maar voor livesignalen over tools en invoer moet de plug-in
actief zijn. Gebruik bij een afwijkende hoofdmap `bash setup.sh plugin NAME /absolute/hermes/root`
en laat de Hermes-CLI naar dezelfde installatie verwijzen. Het hulpscript kopieert
alleen de plug-inbestanden. Het wijzigt nooit de profielconfiguratie en herstart
Hermes niet. Laad actieve clients opnieuw en herstart de gateway **wanneer dat veilig kan**:

```bash
hermes gateway restart
hermes gateway status
```

Stuur een normaal verzoek via Discord, controleer of het juiste bureau en de
activiteit veranderen en bekijk een eventuele vraag om verduidelijking als die
vanzelf langskomt. Deze integratie heeft geen berichten, spraakopnamen,
transcripties of toolargumenten nodig. Ga er niet van uit dat elke client,
provider of spraakverbinding dezelfde hooks aanroept.

<a id="requests-and-discord-questions"></a>

## Verbruik en abonnementslimieten

**Werk eerst het portaal bij naar 0.0.33 of nieuwer.** Een oudere server
weigert het nieuwe `usage.snapshot`-bericht. Daardoor kan de verzendwachtrij
vastlopen. Maak een back-up van de afgeschermde configuratie en wachtrij.
Werk een bestaande installatie als Hermes-gebruiker bij vanuit de bijbehorende
map `collector/`:

```bash
bash setup.sh update &&
/usr/bin/python3 -B "$HOME/.local/lib/ai-agent-space/collector.py" --check &&
systemctl --user is-active ai-agent-space.service
```

Je hoeft geen plug-in bij te werken, gateway te herstarten, nieuwe providersleutel
in te voeren of chatbrug te installeren. De monitor leest de lokale tellers
elke 30 seconden op de achtergrond. Wacht onder **Verbruik** op de eerste
meting. Een profiel zonder leesbare `state.db` telt niet als nul.

**Optionele percentages:** controleer dat het standaardprofiel je abonnementen
kan gebruiken en dat `~/.local/bin/hermes` je vertrouwde startprogramma is.
De aparte gebruikerstimer wordt geïnstalleerd maar niet automatisch ingeschakeld.
Schakel hem alleen in op de Hermes-machine, niet op het portaal:

```bash
test -x "$HOME/.local/bin/hermes" &&
systemctl --user enable --now ai-agent-space-usage.timer &&
systemctl --user list-timers ai-agent-space-usage.timer
```

De eerste controle begint na ongeveer vijf seconden. Herhaal na een minuut
`collector.py --check` zoals hierboven. Je ziet hoeveel accountmetingen er
zijn, niet de inloggegevens of de uitvoer van de aanbieder. Ontbreekt er een
aanbieder, controleer dan privé als dezelfde gebruiker het bijbehorende
commando. Deel de uitvoer niet.

```bash
hermes -p default usage --provider anthropic --json
hermes -p default usage --provider openai-codex --json
```

De timer voert deze opdrachten elke vijf minuten uit, één keer per aanbieder,
**niet per agent**. Hij gebruikt het standaardprofiel van de CLI en telt
geen verschillende accounts op. Controleer bij een afwijkende Hermes-hoofdmap
dat `HERMES_HOME` van de timer bij je installatie past. De VM heeft uitgaande
toegang tot de aanbieders nodig. Hermes beheert zelf de aanmelding en kan die
vernieuwen. De collector leest geen inloggegevens van aanbieders. Alleen een
API-sleutel bewijst geen Claude-abonnement. Niet-ondersteunde limieten en
mislukte metingen blijven onbekend. Het hulpprogramma bewaart alleen bekende
limiettypen, percentages en tijdstippen in het privébestand
`~/.local/state/ai-agent-space/limits.json`. De monitor valideert het opnieuw
en verstuurt geen ruwe JSON, accountgegevens of abonnementsnamen.
Uitschakelen kan met `systemctl --user disable --now ai-agent-space-usage.timer`.
Metingen verdwijnen binnen 15 minuten of bij de gemelde reset.

Het overzicht telt `sessions.input_tokens + output_tokens` op volgens de
Amsterdamse startdatum van de sessie. Het gebruikt `session_model_usage`
voor gewone en spraakbeurten als die gegevens er zijn en telt ze niet
nog eens bij de sessietotalen op. Zonder uitsplitsing geldt het sessiemodel.
Restanten en tegenstrijdige tellingen vallen onder **Overig / onbekend**.
Losse hulpaanroepen, cachetellers en redeneertokens worden niet apart
opgeteld. Alleen `billing_mode=subscription_included` bevestigt het
abonnementsdeel. Het overzicht is geen factuur.

Bronnen voor Hermes 1.1.1: [usage-opdracht](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/reference/cli-commands.md#hermes-usage),
[accountlimieten](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/agent/account_usage.py),
[sessietellers](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/conversation/_store/usage.py)
en [factureringsroutes](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/agent/usage_pricing.py).

## Verzoeken en vragen via Discord

**Werk eerst de app bij naar 0.0.13 of nieuwer en daarna de collector.**
Oudere servers met strikte controles weigeren `task.snapshot.data.steps`.
De nieuwe server accepteert oudere collectors. Volg de
[updatestappen](#bijwerken-token-vervangen-stoppen-of-verwijderen), inclusief
`refresh-plugins`, om voor nieuwe werkprocessen gedetailleerde taakwaarnemingen
in te schakelen.

- **Jij bent nodig** telt bevestigde verzoeken. Een toegewezen kaart met
  `blocked` en `block_kind=needs_input` blijft zichtbaar zolang de collector
  dit op het bord kan bevestigen. De meest recente blokkadetijd bepaalt de
  ouderdom van het verzoek. Ontbreekt die, dan telt de eerste waarneming.
  Gewone afhankelijkheden, reviews en algemene blokkades betekenen niet dat
  een agent op een mens wacht. Alleen bij `kind=needs_input` levert de
  [laatste blokkadegebeurtenis](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py)
  `payload.reason`. De collector slaat gegevensblokken boven 4 KiB over en
  laat redenen weg die ontbreken, ongeldig of gevoelig zijn, meerdere regels
  beslaan, de titel herhalen of te lang zijn. Hij verstuurt maximaal 140
  UTF-16-eenheden aan afdrukbare tekst, nooit de volledige gebeurtenis,
  taakbeschrijving of reactiereeks. Houd de reden kort en laat privégegevens
  weg. Het portaal kan niet afleiden dat een kaart is achterhaald: de status
  bij de bron moet veranderen. Een bordverzoek krijgt nooit voorrang op een
  vergadering of lopend werk. Alleen een liveverzoek om invoer krijgt die voorrang.
- **Niet meer bevestigd** toont een eerder gemeld blokkerend verzoek na
  60 seconden zonder oplossing. Het telt niet meer mee en er gaat geen hand
  meer omhoog. Een bijbehorende `input.resolved` verwijdert het, ook bij het
  verstrijken van de wachttijd of het intrekken van het verzoek.
- **Mogelijke vragen** toont een hint als een Discord-antwoord van de assistent
  na het verwijderen van witruimte aan het eind op `?` eindigt. De observer
  `turn.reply_ready` leest alleen lokaal het einde van het antwoord. Antwoorden,
  prompts en geschiedenis worden niet doorgestuurd of gelogd. Dit is geen
  afleverbevestiging. Een nieuwe modelaanvraag voor een andere beurt in dezelfde
  sessie wist de hint. Dat bewijst niet dat de vraag is beantwoord. Per profiel
  zie je alleen de nieuwste hint en het oudste openstaande invoerverzoek.
  Meldingen staan maximaal 24 uur in het geheugen en verdwijnen bij een herstart
  van de collector.

Vraag voor een test de agent om een gewoon Discord-antwoord met een vraagteken
af te sluiten. Controleer of je een aparte hint ziet en begin daarna een nieuwe
beurt in dezelfde sessie. Vraag voor een echte blokkerende vraag de agent de
[Discord-tool `clarify`](https://hermesagent.com/docs/user-guide/messaging/discord#interactive-prompts-clarify)
te gebruiken. Controleer of de vraag meetelt zolang die actueel is en na
afhandeling verdwijnt. Antwoord in Discord, niet via het aparte portaalgesprek.

<a id="task-activity"></a>

## Taakactiviteit

Klik op een kaart op het bord om de geschiedenis te bekijken. Dit kan ook als de
taak nog aan niemand is toegewezen. Per kaart haalt de collector maximaal acht
recente mijlpalen uit de laatste zestien bijbehorende
[Kanban-gebeurtenissen](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py).
Aanmaak, toewijzing, voortgang, review, blokkering, afronding en fouten worden
onafhankelijk van ander werk van de agent vastgelegd. Voor korte, expliciete
notities in `heartbeat.note`, een `summary` bij review of afronding en een
`reason` bij blokkering of wijziging gelden dezelfde lokale filters als voor
vragen. Gewone heartbeats zijn geen voortgangsnotities. Bij opmerkingen zie
je alleen dát er opmerkingen zijn, niet de inhoud.

Voor livestappen van werkprocessen stelt de [dispatcher](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db_dispatch.py)
`HERMES_KANBAN_DB`, `HERMES_KANBAN_TASK` en `HERMES_KANBAN_RUN_ID` in. Alleen
een ondoorzichtige lokale hash en het profiel koppelen deze gegevens aan een
uitvoering op het bord. Een naam of gelijktijdige activiteit is geen basis voor
een koppeling. De observer herkent lokaal vaste commandovoorvoegsels in
[`ToolStarted` en `ToolFinished`](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/developer-guide/plugins/sdk/hook-types.md).
Zo betekent `git diff …` dat de argumenten zijn weggelaten. Onbekende commando's
krijgen een algemene aanduiding. `ok` slaat op de toolaanroep en niet op de
exitcode van de shell. Volledige commando's, paden, tooluitvoer, interne
redeneringen en omgevingswaarden worden niet verstuurd. Een modelaanvraag
geeft een denkfase aan, niet wat de agent dacht. Alleen expliciete
voortgangsnotities beschrijven de voortgang in woorden. Van maximaal 500
gekoppelde uitvoeringen blijven per uitvoering de laatste 16 waarnemingen in
het geheugen. Ze verdwijnen bij een herstart van de collector. Mijlpalen op
het bord blijven in Hermes bewaard.

<a id="live-meetings"></a>

## Livevergaderingen

Gebruik **New Group Chat** in Hermes Desktop of de Hermes Webapp, verbonden met
de gateway waarop de agenten draaien. Kies lokale profielen en spreek ze in
die ruimte aan, bijvoorbeeld met `@all`. Test met een gesprek van meerdere
beurten dat lang genoeg duurt om elke deelnemer te zien aanschuiven. Alleen
profielen die daadwerkelijk aan de beurt komen, verschijnen aan tafel. Een
uitnodiging, bericht in een Discord-kanaal, `message_agent`, Kanban-toewijzing
of gelijktijdige taken bewijzen geen deelname. Er is geen extra netwerktoegang
voor de VM nodig en agenten hebben geen nieuwe tools nodig.

De collector zoekt in `shared-state.db` in de hoofdmap en in de gevonden
`state.db`-bestanden van profielen naar tabellen voor door Hermes gehoste
ruimten. `--check` toont het aantal gegevensopslagen en actieve lokale
deelnemers, nooit de chatinhoud. Vóór de eerste gehoste chat is nul normaal.
Klassieke ruimten die alleen in de client bestaan, externe deelnemers en
ontoegankelijke of niet-ondersteunde opslag tellen niet als lokale vergaderingen.

Elke seconde controleert de collector actieve taken aan de hand van het lokale
lidmaatschap van de bijbehorende ruimte. Een lopende beurt met status `running`
levert de eerste waarneming. Voor langere beurten bevestigt
`gateway.room.member_activity` de activiteit. De signalen worden per poging in
perioden van vijf seconden samengevoegd. De callback leest nooit `payload_view`.
Alleen ondoorzichtige ID's, een uitvoeringsgeneratie en een tijdstempel gaan via
de lokale socket. De plug-in bekijkt geen berichten en leidt geen bedoelingen
af uit de tekst. SQLite leest alleen de benodigde velden uit de taakmetadata,
nooit de prompt.

Hermes kan deelnemers na elkaar aan de beurt laten komen. Wie net klaar is, kan
blijven zitten tijdens een andere beurt in **dezelfde ruimte, dezelfde gespreksdraad
en bij dezelfde brongebeurtenis**. De bevestiging per deelnemer verloopt na 60
seconden. Zijn er geen recente beurten meer, dan geldt weer de normale agentstatus.
Wachten op een mens en fouten hebben voorrang. Een korte uitwisseling tussen twee
waarnemingen kan onopgemerkt blijven. Het kantoor ontvangt alleen `meeting` en
een algemene omschrijving van overleg en kan gelijktijdige vergaderingen in
verschillende ruimten dus niet onderscheiden.

Bronnen voor v1.1.1: [groepen en groepschats](https://hermesagent.com/docs/user-guide/bot-mode#groups-and-group-chats),
[observerhook](https://hermesagent.com/docs/user-guide/features/hooks#on_room_member_activity),
[SDK](https://hermesagent.com/docs/developer-guide/plugins/sdk/hooks#gateway-room-member_activity),
[taakschema](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/gateway/hosted_room_driver.py)
en [lidmaatschapscontroles](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/gateway/hosted_rooms.py).

<a id="optional-owner-chat"></a>

## Optionele chat voor de eigenaar

Dit is een aparte dienst die **standaard uitstaat**, geen schrijfmodus voor de
collector. De dienst maakt alleen verbinding met het ingestelde portaal via
uitgaand HTTPS-verkeer met certificaatcontrole en met de
[Hermes 1.1.1-API](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/features/api-server.md)
van de standaardagent via loopback. Hij opent nooit een inkomende poort.
Je vertrouwt het portaal hiermee toe echte opdrachten aan deze agent te geven.
Controleer eerst de API-rechten en het goedkeuringsbeleid voor onbeheerd gebruik.
Schakel voor deze integratie **geen** automatische goedkeuring in. De bridge
vraagt niet om uitzonderingen op goedkeuringsregels en handelt geen
goedkeuringsverzoeken af. Discord blijft apart en werkt onafhankelijk door.

1. Rol in Dockhand de server vanaf 0.0.12 en de bijgewerkte Compose-definitie
   uit met `OFFICE_MODE=live` en voor `CHAT_BRIDGE_TOKEN` een vierde, afzonderlijke
   waarde van `openssl rand -hex 32`. Vervang het collectortoken of de appsleutel niet.
2. Controleer of Henk echt het standaardprofiel is. Is zijn lokale API-server
   al ingeschakeld, gebruik dan de bestaande API-sleutel en poort. Bewerk anders
   privé `~/.hermes/.env`: stel `API_SERVER_ENABLED=true`, `API_SERVER_HOST=127.0.0.1`,
   `API_SERVER_PORT=8642` en voor `API_SERVER_KEY` een **andere** willekeurige
   waarde in. Geef deze sleutel niet door aan Dockhand of de browser. CORS en
   een luisterende poort op het LAN zijn niet nodig. Alleen als je de API-configuratie
   hebt gewijzigd, wacht je tot de gateway geen werk meer uitvoert en gebruik je
   `hermes gateway restart`, gevolgd door `hermes gateway status`. Onderbreek geen
   lopende taken. Voeg voor een afwijkende poort een sectie `[chat]` met
   `port = 8642` (vervang het nummer) toe aan de bestaande
   `~/.config/ai-agent-space/config.ini`.
3. Voer na de collectorupdate als Hermes-gebruiker de volgende opdrachten uit in
   de map `collector/` van de release. De twee afgeschermde invoervelden vragen
   **eerst om het bridgetoken van het portaal** en daarna om **de lokale API-sleutel**.
   De controle vraagt `GET /v1/models` op en controleert de toegang tot het portaal
   zonder een opdracht uit de wachtrij te halen.

   ```bash
   bash setup.sh chat &&
   (
     set -eu
     umask 077
     cd ~/.config/ai-agent-space
     read -rsp 'CHAT_BRIDGE_TOKEN: ' portal; echo
     read -rsp 'API_SERVER_KEY: ' api; echo
     printf '%s\n' "$portal" > chat-token
     printf '%s\n' "$api" > chat-api-key
     chmod 600 chat-token chat-api-key
   ) &&
   /usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
   systemctl --user enable --now ai-agent-space-chat.service &&
   systemctl --user is-active ai-agent-space-chat.service
   ```

4. Open het portaal opnieuw. Kies **Chat met Henk** en stuur een onschuldige vraag
   met daarna een vervolgvraag om te controleren of de context behouden blijft.
   Is de dienst offline, controleer dan `journalctl --user -u ai-agent-space-chat.service -n 20 --no-pager`.
   Herhaal na het bijwerken van de sleutels of de bridge `bash setup.sh chat` en de
   bovenstaande controle. Voer daarna, wanneer er geen werk loopt,
   `systemctl --user restart ai-agent-space-chat.service` uit. Schakel de dienst uit
   met `systemctl --user disable --now ai-agent-space-chat.service`, maak
   `CHAT_BRIDGE_TOKEN` in Dockhand leeg en maak de container opnieuw aan. Vervang
   elk token afzonderlijk. Beveilig back-ups van de privébestanden apart.

Als er geen werk is, houdt de bridge een uitgaande `POST /api/v1/chat/bridge`
maximaal tien seconden open. Stel op de proxy een leestime-out van minstens
20 seconden in. Zodra er werk is, krijgt het openstaande verzoek direct antwoord.
Oudere bridges die kort en vaak pollen blijven werken. Elke opdracht van maximaal
4.000 tekens wordt één keer opgehaald. Er loopt één opdracht tegelijk, met
maximaal tien vervolgopdrachten op volgorde. Nog niet opgehaald werk vervalt na
15 minuten, als de vorige opdracht mislukt of een onzekere uitkomst heeft, of
bij een herstart van het portaal.

Bij `POST /v1/chat/completions` gaan een willekeurige gespreks-ID van het portaal
(`X-Hermes-Session-Id`) en bericht-ID (`Idempotency-Key`) mee. De agent staat
vast. Er is geen vrij in te stellen URL, profielkeuze of Discord-transcriptie.
Alleen de uiteindelijke antwoordtekst (maximaal 16.000 UTF-16-eenheden) en
expliciete bijlagen gaan terug, geen redeneringen, logboeken van toolaanroepen of
ruwe antwoordgegevens. Mogelijk gevoelige antwoorden worden afgeschermd of
tegengehouden. Willekeurige geheimen in vrije tekst zijn niet betrouwbaar te
herkennen. Plak nooit geheimen in de chat. Het portaal versleutelt de chat en
bewaart uitwisselingen zeven dagen. Hermes heeft een eigen bewaarbeleid.
Bij een onderbreking van de bridge kan de uitkomst na 11 minuten onbekend zijn.
Vraag dit aan Henk voordat je opnieuw verstuurt: alleen de aflevering van een
resultaat wordt opnieuw geprobeerd, nooit de uitvoering van een opdracht.

<a id="protected-replies-0023"></a>

### Afgeschermde antwoorden (0.0.23)

Rol eerst portaalversie 0.0.23 uit. Heb je al een bridge, laat dan de wachtrij
leeglopen en gebruik de [updatecommando's voor alleen de chat](#chatbijlagen)
uit het pakket van 0.0.23. Je hoeft de monitoringcollector van 0.0.22 niet opnieuw
te installeren, plug-ins te vernieuwen, Hermes te herstarten of inloggegevens te
wijzigen. Gebruik je nog een oudere collector, dan staan de
[monitoringwijzigingen van 0.0.22](#update-voor-lijst-takenbord-en-planning-0022)
los van deze chatupdate.

Vóór verzending kan de bridge uit een antwoord zonder bijlagen volledige
toewijzingen verwijderen die elk op één regel staan. In een rapport met status
`partial` komt daarvoor een aparte regel met `@space:redacted` in de plaats.
Het portaal toont die als `[AFGESCHERMD]`. De oorspronkelijke waarde van die
regel wordt niet verstuurd. Bij onduidelijke grenzen, herhaalde waarden in
zichtbare tekst, dienstsleutels, PEM-blokken, gevoelige antwoorden met bijlagen
of afgekorte uitvoer en antwoorden zonder bruikbare tekst blijft de status
`withheld` (alleen de status wordt verstuurd). De bestaande controles op
bijlagen blijven gelden. Bestanden worden niet herschreven.

De knop om opnieuw te vragen maakt een nieuw concept en herhaalt de eerdere
opdracht niet. Het concept verwijst naar het tijdstip van het oorspronkelijke
bericht en vraagt om een samenvatting zonder tools of bijlagen. Pas na
uitdrukkelijk verzenden komt het in de wachtrij van hetzelfde gesprek. Dit is
een verzoek, geen technische beperking van tools. De bridge voert het model
nooit opnieuw uit.

<a id="chat-attachments"></a>

### Chatbijlagen

Begin met **portaalversie 0.0.15 of nieuwer** en de
[uploadlimieten van de proxy](../GUIDE.nl.md#optionele-chat-met-henk).
Wacht bij een update vanaf bridge 0.0.13 tot de wachtrij leeg is. Voer daarna
als Hermes-gebruiker vanuit de nieuwe map `collector` alleen het volgende uit:

```bash
bash setup.sh chat &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
systemctl --user restart ai-agent-space-chat.service &&
systemctl --user is-active ai-agent-space-chat.service
```

Dit vervangt zowel het script als de systemd-gebruikerseenheid, niet de
monitoringplug-in. Voor een al ingestelde bridge heb je geen nieuwe sleutels
of herstart van de gateway nodig. Bij het ophalen van werk meldt de bridge
`files: true`. Gebruik tot die tijd alleen tekst. Laat voor een terugkeer naar
een eerdere versie de wachtrij leeglopen en herhaal deze opdrachten vanuit het
vorige pakket voordat je het portaal terugzet.

De dienst maakt een afgeschermde werkmap `ai-agent-space-chat` (0700) aan.
Elke beurt krijgt eigen mappen `in` en `out`. Binnenkomende bestanden krijgen
genummerde namen. Afbeeldingen die binnen de lokale limiet voor de aanvraag
passen, worden ook direct meegestuurd. Voor grotere afbeeldingen en documenten
heeft de agent zijn bestaande bestandstools en toegang tot deze paden op dezelfde
VM nodig. Vraag Henk om bestanden voor een antwoord in de uitvoermap van die
beurt te plaatsen. De bridge herkent ook afbeeldingen die rechtstreeks in het
antwoord staan. Hij volgt nooit paden in de antwoordtekst. Koppelingen, bestanden
die geen gewone bestanden zijn en bestanden van een andere gebruiker worden
geweigerd. Tijdelijke bestanden verdwijnen na de beurt. De dienst schermt
processen van dezelfde Unix-gebruiker niet van elkaar af. Tekstfilters kunnen
geheimen in bestanden, zoals schermafbeeldingen of gecomprimeerde documenten,
niet betrouwbaar herkennen. Hermes, de gebruikte tools en providers kunnen
kopieën bewaren.

<a id="session-history-0026"></a>

## Sessiegeschiedenis (0.0.26)

Deze oudere instructies gelden alleen voor een checkout van 0.0.26. Zie
[Verbruik en abonnementslimieten](#verbruik-en-abonnementslimieten) voor de huidige collector.
Rol **eerst** portaalversie 0.0.26 uit en vernieuw geopende clients. Dit pakket
bevat ook de ondersteuning voor actieve sessies uit 0.0.24. De collector gebruikt
de ondoorzichtige sessieverwijzing van de bestaande observer voor de geselecteerde
livebeurt, tool of invoervraag. De verwijzing verloopt samen met de waarneming.
De collector leidt die niet af uit Kanban, de nieuwste sessie of een vergadering.
Alleen als profiel, bord en uitvoering exact overeenkomen verschijnt bij een
gekoppelde beurt een taaklabel en eventueel het begin van een terminalcommando.
Er zijn geen nieuwe plug-inhooks of inloggegevens nodig.

Een geaccepteerde observergebeurtenis met een sessieverwijzing voegt ook een
aparte `sessionStep` toe aan de momentopname. Een tool of beurt van de sessie
zelf kan zichtbaar zijn terwijl een andere sessie op invoer wacht. De geschiedenis
wordt alleen vanaf dat moment opgebouwd. Berichten, modelredeneringen,
commandoargumenten en toolresultaten worden niet gelezen. Alleen categorieën,
tijdstempels, bekende resultaatcodes, beschikbare tijdsduren en gefilterde labels
worden verstuurd. Onderbrekingen zijn mogelijk als de dienst niet draait of
Hermes geen sessieverwijzing geeft. Zie het [gebeurteniscontract](../EVENTS.nl.md#alleen-lezen-sessiegeschiedenis).

Voer dit uit vanuit de gecontroleerde lokale repository op Windows. Vul je
bestaande SSH-bestemming in:

```powershell
git archive --format=tar.gz --prefix=ai-agent-space-0.0.26/ -o "$env:TEMP\ai-agent-space-collector-0.0.26.tar.gz" HEAD -- collector VERSION public/icon-192.png
scp "$env:TEMP\ai-agent-space-collector-0.0.26.tar.gz" hermes@ubuntu-vm:
ssh hermes@ubuntu-vm
```

Maak op Ubuntu als de bestaande gebruiker van de dienst vóór de update een
back-up van de afgeschermde configuratie en statusgegevens:

```bash
cd ~ &&
tar -xzf ai-agent-space-collector-0.0.26.tar.gz &&
cd ~/ai-agent-space-0.0.26/collector &&
bash setup.sh update &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check &&
systemctl --user is-active ai-agent-space.service
```

Vanaf 0.0.23 of 0.0.24 herstart dit alleen de actieve monitoringcollector.
Herstart voor deze wijziging de gateway niet en installeer de chatbridge niet
opnieuw. Wacht na de herstart op een nieuw signaal van de observer. Stop bij
terugkeer naar een oudere versie de nieuwe collector voordat je de bij elkaar
horende database, uitgaande wachtrij en het portaal van vóór de update terugzet.

<a id="list-board-and-planning-update-0022"></a>
<a id="list-task-board-and-schedule-update-0022"></a>

## Update voor lijst, takenbord en planning (0.0.22)

Rol **eerst het bijbehorende portaal vanaf 0.0.22** uit en werk daarna de
collector bij. De nieuwe optionele velden zijn `usageSince` van de nieuwste
sessie, de totale taakduur `elapsedSeconds` uit `task_runs` en ondoorzichtige
ID's voor cron-taken. Een sessie met nul tokens meldt nu ook dat aantal.
Er komen geen prompts, uitvoer van taken of ruwe ID's bij. De monitoringdienst
blijft alleen-lezen. Aanpassingen en verwijderingen in de planning verlopen
via een gecontroleerd verzoek in de eerder ingestelde optionele chat voor de eigenaar.

Voer dit uit in Windows PowerShell vanuit de gecontroleerde lokale repository.
Vervang `hermes@ubuntu-vm` door je bestaande SSH-bestemming. Hiermee kopieer je
alleen het collectorpakket:

```powershell
tar -czf "$env:TEMP\ai-agent-space-collector.tgz" collector
scp "$env:TEMP\ai-agent-space-collector.tgz" hermes@ubuntu-vm:ai-agent-space-collector.tgz
ssh hermes@ubuntu-vm
```

Voer in die SSH-sessie op Ubuntu als de bestaande Hermes-gebruiker het volgende uit:

```bash
mkdir -p "$HOME/ai-agent-space-update" &&
tar -xzf "$HOME/ai-agent-space-collector.tgz" -C "$HOME/ai-agent-space-update" &&
cd "$HOME/ai-agent-space-update/collector" &&
hermes plugins manifest ./ai-agent-space --check &&
hermes plugins validate ./ai-agent-space --require-sdk &&
bash setup.sh update &&
bash setup.sh refresh-plugins &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check &&
systemctl --user restart ai-agent-space.service &&
systemctl --user --no-pager status ai-agent-space.service
```

Doe het volgende alleen wanneer je de gateway veilig kunt herstarten (geen actief werk):

```bash
hermes gateway restart &&
hermes gateway status
journalctl --user -u ai-agent-space.service -n 30 --no-pager
```

Deze update wijzigt geen code of inloggegevens van de chatbridge. Een al ingestelde
bridge hoef je niet opnieuw te installeren. Staat chat uit, volg dan eerst de
[instructies voor de optionele chat](#optionele-chat-voor-de-eigenaar) voordat je
de planning aanpast. De totale tijd is de som van alle vastgelegde pogingen, ook
herhalingen, zonder de wachttijd ertussen. Bij ontbrekende of tegenstrijdige
uitvoeringsgegevens blijft de duur onbekend.

<a id="update-rotate-stop-or-remove"></a>

## Bijwerken, token vervangen, stoppen of verwijderen

- **Bijwerken:** maak een back-up van de afgeschermde configuratie- en statusmappen.
  Voer in deze lokale repository `git pull --ff-only` uit, controleer de wijzigingen
  en voer daarna `bash setup.sh update` uit. De bestaande configuratie, inloggegevens
  en wachtrij blijven behouden. Werk je met een overgezet archief in plaats van een
  Git-repository, pak dan het nieuwe pakket uit en voer de onderstaande opdrachten
  uit vanuit de map `collector/` van dat pakket. De update herstart de collector
  alleen als die al draait. `refresh-plugins` kopieert de observer alleen naar
  mappen die eerder al werden beheerd en schakelt geen plug-ins in. Gebruik je een
  afwijkende Hermes-hoofdmap, geef dan het absolute pad als argument mee. Herstart
  de gateway pas als je het werk veilig kunt onderbreken. Laad andere actieve
  clients afzonderlijk opnieuw.

  ```bash
  hermes plugins manifest ./ai-agent-space --check &&
  hermes plugins validate ./ai-agent-space --require-sdk &&
  bash setup.sh update &&
  bash setup.sh refresh-plugins &&
  /usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check
  ```

  ```bash
  hermes gateway restart
  ```

  Voor een **al ingeschakelde** chatbridge, wanneer er geen beurt in het portaal loopt:

  ```bash
  bash setup.sh chat &&
  /usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
  systemctl --user restart ai-agent-space-chat.service &&
  systemctl --user is-active ai-agent-space-chat.service
  ```

- **Token vervangen:** vervang `COLLECTOR_TOKEN` in Dockhand en rol opnieuw uit.
  Voer het token opnieuw afgeschermd in, herhaal `--check` en voer dan
  `systemctl --user restart ai-agent-space` uit. Behoud de bron-ID. Je kunt een
  wachtrij niet onder een andere bron opnieuw versturen. Stop de collector en
  archiveer de oude wachtrij voordat je bewust van bron wisselt.
- **Stoppen:** `systemctl --user stop ai-agent-space`. De SDK-observer laat
  datagrammen vallen in plaats van te wachten. Na 60 seconden meldt de app dat
  de verbinding is verbroken. Start opnieuw met `systemctl --user start ai-agent-space`.
- **Verwijderen:** voer voor elk geïnstalleerd profiel
  `hermes -p NAME plugins disable ai-agent-space` uit en daarna
  `hermes -p NAME plugins remove ai-agent-space`. Laad actieve clients opnieuw.
  Voer als dezelfde gebruiker `bash setup.sh remove` uit. Trek het oude token op
  Unraid in. De mappen `~/.config/ai-agent-space` (inclusief het token) en
  `~/.local/state/ai-agent-space` blijven bewust staan voor herstel. Controleer
  of er geen gegevens meer nodig zijn uit de wachtrij en verwijder daarna die
  twee applicatiemappen zelf. Verwijder geen Hermes-bestanden en schakel lingering
  niet uit voor andere diensten.
- **Herstellen:** stop de collector en herstel beide afgeschermde mappen uit
  dezelfde consistente back-up die is gemaakt terwijl de dienst stilstond.
  Controleer de eigenaar en rechten (mappen 0700, token 0600), voer
  `bash setup.sh install` en de eerdere `--check` uit en start opnieuw.
  Laat niet twee collectors voor één bron draaien. Herstel de Unraid-database apart.

<a id="signals-and-limitations"></a>

## Signalen en beperkingen

De dienst leest elke 15 seconden gegevens uit en verwerkt SDK-meldingen direct.
De afgeschermde socket `~/.local/state/ai-agent-space/observer.sock` is alleen
voor dezelfde Unix-gebruiker beschikbaar. De dienst luistert niet op het LAN.

| Bron | Verwerking |
|---|---|
| [Profielen](https://hermesagent.com/docs/user-guide/profiles) | De standaardmap en `profiles/<id>` met een identiteitsbestand; weergavenaam uit `profile.yaml` of een alias. Er is geen vaste lijst van agenten in de code. De aanwezigheid van `.env` kan een profiel herkenbaar maken, maar de inhoud wordt nooit gelezen. |
| [Observerhooks](https://hermesagent.com/docs/developer-guide/observer-hooks) en [SDK-hooks](https://hermesagent.com/docs/developer-guide/plugins/sdk/hooks) | `model.request.started` → nadenken, `.finished` → aan het werk, `.failed` → onbekend in afwachting van een definitief resultaat. `tool.started`/`finished` volgen bekende tools voor de terminal, bestanden, browser en GitHub. Onbekende toolnamen worden niet geëxporteerd. Alleen `turn.end` met `failed` bevestigt dat de beurt is mislukt. Na een waargenomen afgeronde beurt zonder ander werk is de agent even inactief. Geen sturende hooks of aanpassingen van antwoorden. |
| [Menselijke invoer en subagenten](https://hermesagent.com/docs/user-guide/features/hooks) | `input.requested`/`resolved` horen bij elkaar op basis van de verzoek-ID. Goedkeuring en sudo komen vóór verduidelijking. Dat is een weergaveregel, geen urgentieveld van Hermes. `subagent.started`/`stopped` worden waar mogelijk per onderliggende sessie gekoppeld. Zonder nieuwe bevestiging verdwijnen wachtstatussen en bezoekers. |
| [Sessieopslag](https://hermesagent.com/docs/developer-guide/session-storage) | Maximaal acht recente sessies op volgorde van `started_at`, met per sessie de gefilterde modelnaam en het opgegeven aantal invoer- en uitvoertokens samen (ook nul). Het verbruik op het hoogste niveau blijft dat van de nieuwste sessie. Geen berichtentabel, dagtotaal of abonnementskosten. |
| [Cron](https://hermesagent.com/docs/developer-guide/cron-internals) | Maximaal twaalf ingeschakelde taken met een datum in `next_run_at`. `ok` bevestigt succes. `error`, `blocked_config` en `delivery_failed` wijzen op problemen. Zolang de aflevering nog niet rond is, blijft het resultaat onbekend. |
| [Kanban](https://hermesagent.com/docs/user-guide/features/kanban) en [schema van 1.1.1](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py) | Maximaal 500 kaarten, met lopende en geblokkeerde kaarten eerst. Een recente `assigned` plus een bevestigde wisseling tussen bekende eigenaren duidt op een overdracht. Een actuele `blocked`-regel met `needs_input` bevestigt dat menselijke invoer nodig is, ongeacht de begintijd. Afzonderlijke gebeurtenissen van het type `completed` en `gave_up` tellen mee vanaf middernacht in Amsterdam. De status ‘actief’ vereist een recente start of heartbeat van een werkproces. Bij twijfel blijven totalen onbekend. Een kaart is geen Discord-verzoek. |

Een inactief profiel, een stille gateway of een gemiste melding betekent **niet**
dat een agent offline is. De collector leidt `offline` nooit zelf af. Opnieuw
lezen van bestanden vernieuwt de laatste waarneming van een werkproces niet.
Een bereikbare collector die de profielenlijst niet kan lezen, stuurt
`observing: false`. Een heel korte overdracht of een gemiste hook tijdens
uitval van de dienst kan onopgemerkt blijven. Na een herstart is de tijdelijke
status van de plug-in eerst onbekend. Geplande taken en recente sessies zijn
metadata, geen bewijs van actief werk.

Per installatie worden één Hermes-hoofdmap en één bord ondersteund. Voor
meerdere onafhankelijke collectors moet de server de bronnen van elkaar scheiden
en zijn aparte inloggegevens nodig. Andere tools kunnen
[hetzelfde gebeurteniscontract](../EVENTS.nl.md) gebruiken zonder afhankelijk
te zijn van Hermes.

<a id="privacy-and-failure-handling"></a>

## Privacy en foutafhandeling

De plug-in verstuurt via de lokale socket alleen vaste categorieën en
ondoorzichtige ID's om waarnemingen te koppelen. Metadata worden gefilterd
**voordat** ze in de blijvend opgeslagen wachtrij terechtkomen. Er gaan geen
ruwe berichten, prompts, commandoargumenten, bestandsinhoud, tooluitvoer,
inhoud van aanvragen, omgevingswaarden of teksten van uitzonderingen mee.
Titels, namen en modellen zijn beperkt tot korte, afdrukbare labels. Tekst
die op inloggegevens lijkt, URL's, toewijzingen, tekst met meerdere regels,
lange ondoorzichtige waarden en van prompts afgeleide cron-labels worden
vervangen of weggelaten, nooit gedeeltelijk afgeschermd. Gebruik geen geheimen
als vrij in te vullen titel: een willekeurig kort geheim is niet van een naam
te onderscheiden.

De SQLite-wachtrij onder `~/.local/state/ai-agent-space` bevat maximaal 10 MiB
aan geserialiseerde gegevens, plus de extra ruimte voor de database, indexen en
journaalbestanden. Batches gaan op volgorde van binnenkomst de wachtrij uit
(FIFO). Na een fout volgt na 1 tot 60 seconden een nieuwe poging met een
exponentieel oplopende wachttijd en willekeurige variatie. Bij een 204 wordt
de ontvangstbevestiging vastgelegd. Gaat die bevestiging verloren, dan worden
dezelfde ID's opnieuw verstuurd. De server verwijdert duplicaten. Bij een volle
wachtrij vervallen de oudste waarnemingen en wordt het aantal gelogd. Elke 15
seconden gaat een nieuwe heartbeat buiten de wachtrij om, ook bij achterstand.
Serverantwoorden kunnen geen opdrachten uitvoeren. Tokens, verstuurde gegevens
en de inhoud van antwoorden worden niet gelogd.

Controleer bij 401 of de tokens overeenkomen, bij 302 de uitzondering op de
proxy-aanmelding en bij 400 de bron-ID, het schema en de klok. Schakel bij
409 in Dockhand van demo naar live. Controleer bij TLS-fouten de namen op het
certificaat en of het certificaat wordt vertrouwd. De dienst volgt geen
omleidingen en schakelt verificatie niet uit. Kijk bij ontbrekende metadata
in het dienstlogboek of er sprake is van vergrendelde databases, verkeerde
bestandsrechten of een niet-ondersteund schema. Geef geen schrijfrechten op
Hermes-bestanden om een probleem met waarnemingen op te lossen.

Voor beheerders van de code: voer op Linux met Node 24, `npm ci`, Python,
PyYAML en OpenSSL vanuit de hoofdmap van de repository
`python3 collector/test_collector.py -v` uit.
