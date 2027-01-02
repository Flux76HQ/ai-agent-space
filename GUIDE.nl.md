# Handleiding voor AI Agent Space

[English](GUIDE.md) · [Nederlands](GUIDE.nl.md)

[Overzicht en snelstart](README.nl.md) · [Versiegeschiedenis](CHANGELOG.md#nederlands) · [Collector voor Ubuntu](collector/README.nl.md)

Begin bij [Unraid en Dockhand](#unraid-en-dockhand) als je de app op een server wilt draaien,
of gebruik de [lokale simulator](#lokaal-het-ontwerp-bekijken) om de app zonder echte gegevens te bekijken.
Via de monitor kun je alleen meekijken. De [chat voor de eigenaar](#optionele-chat-met-henk)
is een apart, optioneel kanaal waarmee je de standaardagent opdrachten kunt geven.

Kies **Nederlands** of **English** op het inlogscherm of via **Account → Taal**
(in het Engels **Account → Language**). **Automatisch (browser)** volgt de taalvoorkeuren van je
browser en valt terug op Engels. Een handmatige keuze wordt alleen in die browser bewaard.

| Ik wil… | Ga naar |
|---|---|
| Een geblokkeerde taak vinden of een sessie bekijken | [Lijst, activiteit, takenbord en planning](#lijst-activiteit-takenbord-en-planning) |
| Tokenaantallen vergelijken en abonnementslimieten bekijken | [Verbruik](#verbruik) |
| Hermes instellen of een bestaande VM koppelen | [Stappen voor Ubuntu](#hermes-instellen-op-ubuntu) · [Bestaande installatie](#een-bestaande-installatie-koppelen) |
| De coördinator via Discord spreken | [Tekst en spraak](#tekst-en-spraak-via-discord-optioneel) |
| HTTPS, live-updates of Authentik instellen | [Proxy](#nginx-proxy-manager-en-een-geïsoleerd-netwerk) · [Toegangsbeleid](#toegangsbeleid) |
| Plekken toewijzen, een projectmanager kiezen of een logo toevoegen | [Kantoorinstellingen](#kantoorinstellingen) · [Projecttafels](#projecttafels-en-specialistentafels) |
| De kennisbank koppelen of de coördinator een bericht sturen | [Wiki](#wiki) · [Chat voor de eigenaar](#optionele-chat-met-henk) |
| De app installeren of meldingen ontvangen | [Installatie en meldingen](#de-app-installeren-en-meldingen-inschakelen) |
| Een installatie bijwerken, verplaatsen of herstellen | [Back-ups en herstel](#bijwerken-back-ups-migratie-en-herstel) |
| Uitzoeken waarom het kantoor leeg is of activiteit ontbreekt | [Veilig problemen oplossen](#problemen-oplossen-zonder-privégegevens-te-delen) |
| Ontwikkelen of bijdragen | [Architectuur](#architectuur) · [Controles en releasebeleid](#controles-en-releasebeleid) |

<a id="list-activity-board-and-planning"></a>
<a id="list-activity-task-board-and-schedule"></a>

## Lijst, activiteit, takenbord en planning

Zet in **Lijst** de optie **Groeperen op rol** aan om agenten te groeperen op hun
zichtbare rol, inclusief handmatige wijzigingen. Telkens als je deze optie inschakelt,
zijn alle rollen ingeklapt en zie je per rol het aantal agenten. Je kunt elke rol
apart uitklappen. Selecteer je een verzoek, dan openen de bijbehorende groep en
agentkaart automatisch. Selecteer een kaart om op die plek het huidige werk, de
activiteit, toegewezen taken, recente sessies, verzoeken, laatste fout en planning
te bekijken. Selecteer de kaart opnieuw of druk op Escape om die in te klappen.
In het kantoor blijft het detailvenster over de weergave liggen. **Actieve sessie**
verschijnt alleen bij een recente waarneming van de observer. **Laatste sessie**
gaat over het verleden en bewijst niet dat de agent nu werkt. Begintijd, model en
aantal tokens slaan op de aangegeven sessie, niet op de abonnementsperiode.

Klap in de lijst of in het detailvenster van het kantoor een item onder **Recente sessies**
uit. Het logboek volgt die agent en die sessie, ook als de agent elders een nieuwe beurt
begint. Je kunt maximaal 200 waargenomen stappen bekijken, de nieuwste eerst. Dit is
geen gespreksverslag. Ontbrekende waarnemingen worden niet achteraf uit Hermes opgehaald.
Met collector 0.0.24 zie je alleen bewaarde statuswijzigingen die aan een sessie zijn
gekoppeld. Je kunt hier niets goedkeuren of uitvoeren en geen berichten versturen.

In **Activiteit** kun je op rol, agent, status en tekst tegelijk filteren. Elke regel
toont de taak en sessie op het moment van de overgang, niet de huidige taak van de
agent. Je ziet soms ook een veilig ingekort commando, een blokkerende vraag, een fout
of de ontvanger van een overdracht. Later werk vult onbekende gegevens niet alsnog aan.

Op het **Takenbord** kun je tegelijk filteren op agent en groep of rol. Op de kaarten
en in de taakdetails staat de totale uitvoeringstijd van alle pogingen in `hh:mm`,
zonder de wachttijd ertussen. Ontbreekt een meting, dan zie je een streepje en geen nul.
Open een kaart en klap de stappen afzonderlijk of allemaal uit. Bij een actuele,
afgeronde taak met een gemelde samenvatting kun je die samenvatting **kopiëren**.
Op grotere schermen kun je binnen de gekozen filters zoeken en van taak wisselen.
Met **Escape** keer je terug naar het bord.

In **Planning** gebruik je **Taak aanpassen** en **Taak verwijderen** via de optionele
livechat met Henk. Beschrijf de wijziging of controleer de verwijdering, kies
**Controleren in chat** en verstuur het concept daarna zelf. Bestaande concepten
worden nooit overschreven. Henk moet in de actuele planning het juiste profiel en de
juiste taak opzoeken en de opdracht met zijn bestaande rechten uitvoeren. Een antwoord
bewijst niet dat de planning is gewijzigd: pas na een nieuwe waarneming van de collector
veranderen de kaarten. Deze opties zijn niet beschikbaar in de demomodus of zonder
chat voor de eigenaar. Oudere collectors zonder taak-ID's moet je eerst bijwerken.

Installeer **eerst de app vanaf 0.0.26 en daarna de monitoringcollector 0.0.26**.
Oudere servers met strikte controles kunnen de nieuwe optionele velden weigeren.
Collectors van vóór 0.0.24 herkennen de actieve sessie niet. Versie 0.0.26 voegt
afzonderlijke stappen toe. Voor de projecttafels hoef je de collector niet bij te
werken. Zie de [updatecommando's voor Windows en Ubuntu](collector/README.nl.md#sessiegeschiedenis-0026).

<a id="set-up-hermes-on-ubuntu"></a>

## Verbruik

In **Kantoor** zie je onder **Team** hoeveel procent van je Claude- en
GPT-limiet is verbruikt. Wissel tussen **5 uur** en **Week**. Met het
metericoon **Abonnementsmeters** bij de cameraknoppen zet je de meters uit
of weer aan. De browser onthoudt beide keuzes. Tik op een meter voor de
resettijden in **Verbruik**. Een streepje betekent dat de meting ontbreekt.

Kies **Verbruik** en vervolgens **Vandaag**, **7 dagen**, **30 dagen** of
**Alles**. Het gaat om bewaarde sessies die op die Amsterdamse kalenderdagen
**begonnen**, inclusief vandaag. Een sessie die na middernacht doorloopt,
blijft bij de startdag. De teller is invoer plus uitvoer, geen kostenschatting.
De collector telt ook oudere sessies buiten de acht op de agentkaart mee.
Een onleesbaar profiel krijgt een streepje en telt niet mee in het onvolledige
totaal. Een gemeten nul staat er wel als 0.

Onder **Per agent** open je met een naam de agentdetails. **Per project**
gebruikt de huidige tafelindeling, niet de eigenaar van een afzonderlijke taak.
Verplaats je een agent, dan verhuist ook het eerdere verbruik mee. Specialisten
zonder project en agenten met een eigen bureau vallen onder **Zonder project**.

In de totalen voor Claude en GPT kan ook API-gebruik zitten. Alleen expliciet
bevestigde abonnementstokens staan apart vermeld. Ontbreekt dit aantal, dan
is het onbekend. **Abonnementen** gebruikt de accountmetingen van het
standaardprofiel. De sessie- en weeklimieten kunnen overlappen, ook gebruik
buiten het kantoor bevatten en op verschillende momenten verversen. De gekozen
tokenperiode heeft er geen invloed op. Het percentage is niet betrouwbaar per
agent te verdelen. Na een minuut staat er **Verouderd** bij de meting. Na
15 minuten of zodra de limiet is gereset verdwijnt de waarde. Niet gemelde
limieten worden nooit geschat. Zie [collector instellen](collector/README.nl.md#verbruik-en-abonnementslimieten).

## Hermes instellen op Ubuntu

**Gebruik je Hermes al?** Sla de installatie en het aanmaken van profielen over en ga
naar [Een bestaande installatie koppelen](#een-bestaande-installatie-koppelen).
**Wil je alleen even rondkijken?** Voor de [simulator](#lokaal-het-ontwerp-bekijken)
heb je geen VM of modelabonnement nodig.

Deze instructies gaan uit van [Hermes Agent 1.1.1](https://github.com/NousResearch/hermes-agent/releases/tag/v1.1.1).
Hermes en AI Agent Space hebben elk hun eigen versienummering. Zet een bestaande
installatie niet terug naar een oudere versie om deze handleiding te volgen. Gebruik
je een andere versie, raadpleeg dan de CLI-help van die versie en valideer de plug-in
voordat je die inschakelt.

| Locatie | Functie | Bewaar hier |
|---|---|---|
| Ubuntu-VM | Hermes voert de agenten uit. De gateway verzorgt desgewenst Discord. | Aanmeldgegevens voor het model, botgegevens, profielen, sessies en het bord |
| Dezelfde VM en dezelfde gebruiker zonder beheerrechten | De observer stuurt lokale signalen naar de collector. De collector stuurt gefilterde gebeurtenissen naar het portaal. | Collectorconfiguratie, privébestand met het token en de wachtrij |
| Docker-host | AI Agent Space toont het kantoor en bewaart waarnemingen in SQLite. | Portaalconfiguratie, hetzelfde collectortoken, versleutelingssleutel en blijvend opgeslagen gegevens |

De verbinding voor monitoring loopt **van de VM naar het portaal**. Stel geen Hermes-poort
open, koppel de thuismap van Hermes niet aan Docker en kopieer geen inloggegevens van
providers naar het portaal. De VM moet ook de installatiebronnen en eventuele externe
diensten kunnen bereiken, zoals een modelprovider of Discord.

<a id="install-and-test-hermes"></a>

### Hermes installeren en testen

Gebruik Ubuntu 22.04 of nieuwer met een gewone thuismap, permanente lokale opslag en een
systemd-gebruikerssessie. Log in met het account dat Hermes gaat draaien. Gebruik alleen
beheerrechten om systeempakketten te installeren en zo nodig gebruikersdiensten na het
uitloggen te laten doorlopen (lingering). Controleer vóór het downloaden van tools of
spraakmodellen de vrije ruimte en het aantal vrije inodes.

```bash
df -h "$HOME"
df -i "$HOME"
sudo apt-get update
sudo apt-get install -y ca-certificates curl git less python3 python3-yaml tzdata
```

Op een **nieuwe VM** download je zo het officiële installatieprogramma van de
referentieversie naar een tijdelijk bestand. Vergelijk de revisie met de
[broncode van de release](https://github.com/NousResearch/hermes-agent/tree/v1.1.1)
en lees het [installatiescript](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/scripts/install.sh)
voordat je het uitvoert. De onderstaande commit-ID is een openbare Git-revisie, geen sleutel.

```bash
revision=4f19896848cf7d09d934ec99c12f1c2e6c7de6ec
installer="$(mktemp)" &&
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  "https://raw.githubusercontent.com/NousResearch/hermes-agent/$revision/scripts/install.sh" \
  --output "$installer" &&
less "$installer"
```

Voer na controle van het bestand in dezelfde Bash-sessie het volgende uit:

```bash
bash "$installer" --commit "$revision" --non-interactive &&
rm -- "$installer"
```

Open een nieuwe inlogshell. Gebruik het geïnstalleerde commando `hermes`, niet een
pad in de Python-omgeving van Hermes. Volg voor een andere ondersteunde versie de
[installatiehandleiding van Hermes](https://hermesagent.com/docs/getting-started/installation).
Het standaardinstallatieprogramma daarvan volgt de nieuwste stabiele release.

```bash
hermes --version
hermes setup
hermes doctor
hermes -p default chat
```

Kies tijdens de installatie een provider waar je toegang toe hebt en een model dat
geschikt is voor je werk. Rond de aanmelding privé af op de VM. Met `hermes model`
kun je de provider opnieuw instellen. Controleer met `hermes tools` welke tools de
agent mag gebruiken. Los relevante fouten uit `hermes doctor` lokaal op. Vraag in
de chat om een begroeting van één regel zonder tools te gebruiken. Controleer of je
antwoord krijgt voordat je Discord of monitoring instelt. Sluit de chat om verder te gaan.

<a id="create-profiles-for-an-office"></a>

### Profielen voor een kantoor maken

Het standaardprofiel staat in `~/.hermes`. Profielen met een eigen naam staan onder
`~/.hermes/profiles/`. Zoek met `hermes profile list` de officiële profielnamen op.
Een profiel is een vaste agent. Een tijdelijke subagent verschijnt als bezoeker,
niet als nieuwe vaste collega.

Zo maak je bijvoorbeeld op een **nieuwe** installatie een projectmanager aan:

```bash
hermes profile create pjm-atlas --no-credentials
hermes -p pjm-atlas setup
hermes -p pjm-atlas doctor
hermes profile list
```

In dit voorbeeld neem je bewust de sleutels, aanmeldingen en het model van het
huidige profiel niet over. Stel de provider voor de nieuwe agent in, controleer de
tools en beschrijf de verantwoordelijkheden in `~/.hermes/profiles/pjm-atlas/SOUL.md`.
Laat de agent bijvoorbeeld mijlpalen bewaken en blokkades melden, maar geen wijzigingen
uitrollen. Instructies alleen zijn geen toegangsbeveiliging: beperk de daadwerkelijke
toegang tot tools en werkmappen apart. Profielen onder één Unix-account zijn niet
veilig van elkaar afgeschermd.

Herhaal dit alleen voor de rollen die je nodig hebt, zoals `atlas-coder`, `atlas-reviewer`
of `writer`. Je hebt niet voor elk bureau een aparte Discord-bot of gateway nodig. In de
[profielhandleiding voor 1.1.1](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/profiles.md)
lees je welke instellingen profielen normaal gesproken overnemen.

Gebruik je [Hermes Kanban](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/features/kanban.md),
dan staat het gedeelde standaardbord in `~/.hermes/kanban.db`. Zoek een bord met een
eigen naam op met `hermes kanban boards list`. De collector leest **één** bord. Gebruik
je niet het standaardbord, vul dan bij `kanban` in de sectie `[collector]` het absolute
pad naar het bestand `kanban.db` van dat bord in. Een projecttafel maakt geen bord
aan en wijst geen werk aan agenten toe.

<a id="discord-text-and-voice-optional"></a>

### Tekst en spraak via Discord (optioneel)

Sla dit onderdeel over als je alleen via de CLI werkt. Heb je al een werkende bot,
stel het token dan niet opnieuw in en installeer geen tweede gateway.

1. Maak een bot aan in de [Discord Developer Portal](https://discord.com/developers/applications).
   Schakel onder **Bot → Privileged Gateway Intents** de opties **Server Members Intent**
   en **Message Content Intent** in. Houd het bottoken geheim.
2. Voer als Hermes-gebruiker `hermes -p default gateway setup` uit en kies **Discord**.
   Voer het token alleen in de wizard in. Laat via de lijst met toegestane eigenaren
   alleen je eigen Discord-gebruikers-ID toe. Controleer de uitnodiging en geef alleen
   toegang tot de kanalen en functies die je nodig hebt. Sta geen onbeperkte toegang toe.
3. Installeer op een host zonder gatewaydienst eenmalig de gebruikersdienst. Schakel
   lingering in als de gateway na het uitloggen moet blijven draaien. Start de dienst
   als die nog niet actief is en controleer daarna de status:

   ```bash
   sudo loginctl enable-linger "$(id -un)"
   hermes gateway install
   hermes gateway start
   hermes gateway status
   ```

4. Stuur een onschuldig privébericht of noem de bot in een toegestaan serverkanaal.
   Controleer of je in Discord antwoord krijgt voordat je het kantoor test.
5. **Spraakberichten:** stel in Hermes spraakherkenning in en stuur een kort
   spraakbericht. Voer voor gesproken antwoorden `hermes setup tts` uit op de VM
   en gebruik `/voice tts` in Discord.
6. **Live spraakkanalen:** volg de spraakhandleiding hieronder voor de extra intents,
   audiopakketten en de rechten Connect en Speak. Hermes kan transcripties plaatsen
   in het tekstkanaal waarin je `/voice join` uitvoert. Gebruik een besloten tekst-
   en spraakkanaal, informeer deelnemers en controleer vooraf welke provider de audio
   verwerkt. Controleer de verbinding met `/voice status` en verbreek die met `/voice leave`.

Zie de [Discord-instructies](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/messaging/discord.md)
en de [spraakhandleiding](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/guides/use-voice-mode-with-hermes.md)
voor deze versie. De collector stuurt geen opnamen of transcripties naar AI Agent Space.
Een Discord-gesprek bewijst niet dat er een vergadering plaatsvindt. Zie voor deelname
[groepschats die Hermes zelf host](collector/README.nl.md#livevergaderingen).

<a id="connect-an-existing-installation"></a>

### Een bestaande installatie koppelen

1. Installeer eerst het [portaal](#unraid-en-dockhand). Stel `OFFICE_MODE=live` in,
   configureer de [HTTPS-proxy](#nginx-proxy-manager-en-een-geïsoleerd-netwerk)
   en log in. `SOURCE_ID` in het portaal en `source_id` in de collector moeten
   overeenkomen. Gebruik een apart `COLLECTOR_TOKEN`, nooit inloggegevens voor
   Discord, een modelprovider of het portaal.
2. Gebruik op de VM hetzelfde Unix-account als Hermes. Voer lokaal `hermes --version`
   en `hermes profile list` uit. Controleer of `hermes_home` naar de hoofdmap met
   alle profielen verwijst en niet naar één specifiek profiel.
3. **Nieuwe collector:** volg [Installeren en controleren](collector/README.nl.md#installeren-en-controleren)
   om het token afgeschermd in te voeren, de systemd-dienst in te stellen en de
   SDK-plug-in te valideren. **Al gekoppeld?** Installeer niet opnieuw. Een werkende
   collector 0.0.26 ondersteunt kantoorversie 0.0.29. Zie voor oudere versies de
   [updatestappen](collector/README.nl.md#bijwerken-token-vervangen-stoppen-of-verwijderen).
4. Pas desgewenst de bestaande secties van `~/.config/ai-agent-space/config.ini`
   aan voor weergavenamen en rollen. Vervang de sectie `[collector]` niet.
   Dit zijn voorbeeldnamen, geen verplichte profielen:

   ```ini
   [names]
   default = Henk

   [roles]
   default = Coördinator
   pjm-atlas = Projectmanager
   atlas-coder = Ontwikkelaar
   atlas-reviewer = Reviewer
   ```

   Herstart na een wijziging in dit bestand alleen de collector:
   `systemctl --user restart ai-agent-space.service`. De naam **Henk** in de
   portaalchat verwijst naar de standaardagent. Een andere naam leidt de chat
   niet om en geeft de agent geen extra rechten.
5. Elk gevonden profiel krijgt automatisch een bureau. Voor live-informatie over
   tools en verzoeken is de observer nodig. Voer voor een **nieuw** profiel het
   volgende uit vanuit de map `collector/` van de gecontroleerde repository.
   Vul de officiële profielnaam in:

   ```bash
   bash setup.sh plugin pjm-atlas &&
   hermes -p pjm-atlas plugins enable ai-agent-space
   ```

   Controleer eventuele toestemmingsverzoeken. Laad actieve clients opnieuw.
   Draait er een gateway, wacht dan tot je het werk veilig kunt onderbreken
   voordat je `hermes gateway restart` en `hermes gateway status` gebruikt.
6. Open **Account → Kantoorindeling → Projecttafels**, maak `Atlas` aan en filter
   op `atlas-`. Selecteer de tafelgenoten, kies de PjM en sla op. Het filter
   herkent ook `pjm-atlas`. Een alias kan het voorvoegsel verbergen. Kies dan
   **Alle prefixen** om op weergavenaam te zoeken.

<a id="verify-the-first-live-observation"></a>

### De eerste livewaarneming controleren

Voer op de VM het volgende uit:

```bash
/usr/bin/python3 -B "$HOME/.local/lib/ai-agent-space/collector.py" --check &&
systemctl --user is-active ai-agent-space.service
```

Je verwacht minimaal één gevonden profiel, een geslaagde tokencontrole via HTTPS
en `active`. De controle verstuurt een lege batch en bewijst dus **niet** dat
livegebeurtenissen worden geaccepteerd. Open **Kantoor** of **Lijst** en controleer
of het label **DEMO** ontbreekt. Stuur via de CLI of Discord een onschuldig verzoek
naar een profiel dat de observer volgt. Zoek in **Activiteit** en **Recente sessies**
naar een nieuwe waarneming voor dat profiel. Een korte beurt kan al voorbij zijn
voordat je de animatie ziet. Voor deze controle heb je geen Hermes-API-server nodig.

<a id="troubleshooting-without-sharing-private-data"></a>

### Problemen oplossen zonder privégegevens te delen

| Probleem | Controleer lokaal |
|---|---|
| Geen profielen gevonden | Controleer de gebruiker van de dienst, de hoofdmap en `hermes profile list`. Een lege map is geen agent. |
| Token geaccepteerd, maar geen bureaus in de livemodus | Controleer `OFFICE_MODE`, de bron-ID aan beide kanten en of de collector draait. Een geslaagde `/healthz` controleert de database van het portaal, niet de ontvangst van gegevens. |
| Wel een bureau, nooit tools | Controleer of de observer voor dit specifieke profiel actief is. Laad de client of gateway opnieuw zodra er geen werk loopt. Een oude waarneming betekent niet dat een agent offline is. |
| Geen deelnemers aan een vergadering | Vóór de eerste door Hermes gehoste groepschat is het normaal dat er geen opslag voor zulke chats is. Discord, taakdelegatie en projectlidmaatschap tellen niet mee. |
| Sommige taaktijden ontbreken | Onbevestigde tijden worden overgeslagen. Controleer welk bord is geselecteerd en welke uitvoeringsgegevens beschikbaar zijn. Ontbrekende tijd is geen nul. |
| Installeren of schrijven naar de wachtrij mislukt | Controleer de vrije ruimte en inodes op het bestandssysteem van de thuismap. Verwijder geen Hermes-gegevens om ruimte vrij te maken. |

Deel in een openbaar issue alleen de softwareversies, de stap die mislukte, het
verwachte resultaat en een beschrijving zonder gevoelige gegevens. Probeer het
probleem zo mogelijk in DEMO te reproduceren. Deel geen configuratie, terminaluitvoer,
logboeken, profiel- of kanaal-ID's, privéadressen, prompts, inlog-URL's, tokens of
schermafbeeldingen met livegegevens. Trek per ongeluk gedeelde inloggegevens in en vervang ze.

<a id="unraid-and-dockhand"></a>

## Unraid en Dockhand

1. Maak een aparte map aan op de Unraid-pool of -array, bijvoorbeeld
   `/mnt/user/appdata/ai-agent-space-beta`. Geef de UID/GID van de container
   schrijfrechten (standaard `99:100`). Gebruik op de host niet `./data`, `/appdata`,
   `/tmp` of `/data`. Vermijd netwerkbestandssystemen. De map moet vooraf bestaan.
2. Maak in Dockhand een stack aan met [docker-compose.yml](docker-compose.yml)
   en kopieer [.env.example](.env.example) naar de editor voor omgevingsvariabelen.
   Gebruik in dit voorbeeld `DATA_PATH=/mnt/user/appdata/ai-agent-space-beta`.
   Dit is het pad op de **Docker-host**, niet in Dockhand. De enige bind mount
   koppelt die map aan `/data`. SQLite bewaart daar `space.sqlite` en de
   journaalbestanden. Die blijven staan als je de container vervangt. Er zijn
   geen benoemde volumes.
3. Kies `AI_AGENT_SPACE_TAG=beta` voor de integratieversie. Gebruik voor de stabiele
   versie na publicatie een andere map. Is het pakket privé, stel dan in Dockhand
   GHCR-inloggegevens met leesrechten op het pakket in. Zet inloggegevens voor het
   register nooit in het Compose-bestand.
4. Stel `PUBLIC_ORIGIN` in op de exacte oorsprong (origin) van de website in de browser,
   bijvoorbeeld `https://agents.example.org` zonder afsluitende schuine streep.
   Kies voor `WEB_PORT` een vrije poort op de host. Genereer met `openssl rand -hex 32`
   drie afzonderlijke waarden voor `APP_KEY`, `SETUP_KEY` en `COLLECTOR_TOKEN`. Zet ze
   niet in Git. Maak apart een back-up van `APP_KEY`: als je die sleutel wijzigt,
   verlies je toegang tot bestaande versleutelde TOTP-factoren, chatgeschiedenis en pushsleutels.
5. Kies `OFFICE_MODE=demo` om de app na het inloggen uit te proberen, of `live` om met
   een leeg kantoor te beginnen totdat er een collector verbinding maakt. `SOURCE_ID`
   bepaalt de enige toegestane bron. De demomodus weigert batches die gegevens bevatten.
6. Rol de stack uit in Dockhand, stel de proxy hieronder in en open het openbare
   webadres. Voer `SETUP_KEY` eenmalig in en stel één inlogmethode volledig in.
   Maak `SETUP_KEY` in Dockhand leeg en rol opnieuw uit. Voeg onder Account een
   onafhankelijke herstelmethode toe.

Voor een lokale Docker-build vóór publicatie voer je `docker build -t
ghcr.io/flux76hq/ai-agent-space:local .` uit en gebruik je `AI_AGENT_SPACE_TAG=local`
met `docker compose up -d --pull never`. Stop met `docker compose down`.
Op de Docker-host geeft `curl -i http://127.0.0.1:3080/healthz` de status 204 terug
zonder applicatiegegevens (vul de ingestelde poort in). Alleen het inlogscherm, de
openbare bestanden, het aanmeldproces en deze statuscontrole zijn openbaar.
Voor `/api/version` en de livefeed is een sessie van de eigenaar vereist.

<a id="nginx-proxy-manager-and-isolated-network"></a>

### Nginx Proxy Manager en een geïsoleerd netwerk

| Bron | Doel | TCP | Functie |
|---|---|---|---|
| Hermes-VM | Alleen de proxy | 443 uitgaand | Gebeurtenissen versturen via HTTPS met certificaatcontrole en optioneel chatopdrachten ophalen; geen inkomende regel voor de VM |
| Browser | Proxy | 443 | HTTPS en SSE |
| Proxy | Unraid | `WEB_PORT` | HTTP over een geïsoleerde, vertrouwde verbinding; geef alleen de proxy toegang |
| Browser en app | Authentik | 443 uitgaand | OIDC, indien ingeschakeld |

Gebruik een geldig certificaat, dwing HTTPS af, geef `Host` en `Authorization`
ongewijzigd door en schakel caching uit. De app regelt de aanmelding. Gebruik je
daarnaast forward auth, maak dan voor monitoring **alleen voor de exacte aanvraag
POST `/api/v1/events`** een uitzondering op de browseraanmelding. Dit eindpunt vereist altijd
`Authorization: Bearer <COLLECTOR_TOKEN>`, ook bij een geldige sessie. Zorg dat
tokens en querystrings van callbacks niet in proxylogboeken terechtkomen. Gebruik
voor het afgeschermde pad `/api/v1/live` HTTP/1.1, `proxy_buffering off;`,
`proxy_cache off;`, `gzip off;` en `proxy_read_timeout 90s;`. De stream stuurt
elke 15 seconden een keepalive. Je hebt geen WebSocket-upgrade nodig en hoeft
geen netwerk, bestandssysteem of database met de VM te delen.

Stel vóór de installatie van de collector op de VM `SPACE_URL` in op de HTTPS-origin.
Een anonieme controle moet **401** opleveren, geen omleiding of succesmelding:

```sh
curl --proto '=https' --connect-timeout 5 --max-time 10 -sS -o /dev/null \
  -w 'HTTP %{http_code}\n' -H 'Content-Type: application/json' -d '[]' \
  "${SPACE_URL%/}/api/v1/events"
```

Een lege batch met geldige authenticatie levert 204 op zonder iets op te slaan.
Sta per POST maximaal 100 gebeurtenissen en 524.288 bytes toe. Vervang voor een
tokenwissel het collectortoken in Dockhand, maak de container opnieuw aan en werk
de collector bij. Het oude token werkt dan niet meer. De server roept Hermes nooit aan.

<a id="access-policy"></a>

### Toegangsbeleid

Er is één eigenaar. Registratie, uitnodigingen, beheer van agenten en herkenning op basis
van e-mail zijn niet mogelijk. Bij alle drie de inlogmethoden duurt een browsersessie
acht uur. In de geïnstalleerde, zelfstandige PWA log je apart in. De sessie blijft
14 dagen geldig vanaf de aanmelding of de laatste keer dat je de app opende of naar
de voorgrond haalde. Periodiek opvragen van gegevens verlengt de sessie niet. De client
meldt zelf of hij zelfstandig draait; dat bewijst niet dat de app is geïnstalleerd.
Beide soorten sessies gebruiken ondoorzichtige sessie-ID's en staan in het geheugen.
Na een serverherstart moet je opnieuw inloggen. Uitloggen beëindigt de sessie van de
huidige modus. Een verlenging telt niet als nieuwe aanmelding.

Om een inlogmethode toe te voegen of inloggegevens te wijzigen heb je een
installatiemachtiging van vijf minuten of een recente aanmelding nodig. Inloggen met
een wachtwoord vereist altijd een tweede factor. De server gebruikt Argon2, versleutelde
TOTP en eenmalige bevestiging. Er zijn geen herstelcodes. De eigenaar kan inloggen met
een wachtwoord alleen uitschakelen als er een passkey is geregistreerd of een ingestelde
OIDC-identiteit is gekoppeld. Test die andere methode eerst.

Stel voor Authentik `OIDC_ISSUER` in op de exacte issuer uit het discovery-document
(inclusief de eventuele afsluitende schuine streep). Stel tegelijk `OIDC_CLIENT_ID`
en `OIDC_CLIENT_SECRET` in. Gebruik een vertrouwelijke client met de authorization
code flow, PKCE, een ondertekeningssleutel en als exacte omleidings-URL
`<PUBLIC_ORIGIN>/auth/callback`. De gevalideerde issuer en subject identificeren
de eigenaar, niet het e-mailadres. Alleen met de eerste installatiemachtiging of als
recent aangemelde eigenaar kun je een identiteit koppelen. Stel MFA in bij Authentik.
Maak alle drie de instellingen leeg om OIDC uit te schakelen. Wijzigingen gaan in
zodra je de container vervangt.

<a id="office-settings"></a>

### Kantoorinstellingen

Open onder **Account** de optie **Rollen & uiterlijk** om een outfit te bekijken,
de kleuren, accessoires, afdeling en het bureau van een rol te wijzigen of een eigen
rol toe te voegen. Via **Per agent** pas je voor één profiel de rol, senioriteit of
vormgeving aan. Vink de persoonlijke outfit uit om wijzigingen in de rol weer over
te nemen. **Kantoorindeling** groepeert niet-toegewezen plekken op afdeling en rol.
Vaste bureaus gaan voor. Valt een vast bureau bij een kleiner team buiten de indeling,
dan krijgt de agent een tijdelijke plek. De eigenaar bewaart deze instellingen in
SQLite, apart per bron en voor demo en live. Ze veranderen geen rechten van agenten
of Hermes-profielen. Onder **Over deze app** vind je de versie, het kanaal, de
CI-buildrevisie indien beschikbaar, release-informatie, privacyinformatie en de
bronvermelding van onderdelen.

<a id="project-and-specialist-tables"></a>

#### Projecttafels en specialistentafels

Voer bij **Account → Kantoorindeling → Projecttafels** een projectnaam in en druk
op **+**. Kies bij **Tafelgrootte** voor **8, 12 of 16** plekken. Bestaande tafels
houden standaard acht plekken. De optionele projectmanager neemt één plek in. Je
kunt de tafel niet verkleinen als daardoor leden hun plek verliezen. Dat geldt ook
voor profielen die tijdelijk in de feed ontbreken. Kies een logo en sla op. Op het
bord boven de ronde tafel zie je het project en de projectmanager. Zoom in voor de
volledige tekst. Kies Security of Documentatie om een teamlogo in te stellen.
PNG-, JPEG- en WebP-afbeeldingen tot 5 MiB worden lokaal verkleind tot een klein
PNG-bestand en in dezelfde afgeschermde instellingen van de eigenaar opgeslagen.
Zonder logo toont het bord de eerste twee tekens. De app laadt geen afbeeldingen
van externe URL's. De POST voor de garderobe accepteert maximaal 2 MiB. Sta bij
installaties met veel logo's minstens die grootte toe op de proxy.

Zoek bij **Tafelgenoten** op naam, rol of toegewezen project. **Projectprefix**
is standaard de tafelnaam. Stel zo nodig een afkorting in, bijvoorbeeld `dv-`.
Combineer het voorvoegselfilter met **Niet aan deze tafel** om potentiële leden te
vinden of met **Zonder project** om beschikbare agenten te zien. Het filter gebruikt
de zichtbare naam of rol, negeert hoofdletters en accenten en herkent namen met
scheidingstekens zoals `dv-coder`, `DV_reviewer` en `pjm-dv`. Een alias kan een
voorvoegsel verbergen. De browser kan dat niet uit een ondoorzichtige ID afleiden.
Een zoekresultaat wijst nooit automatisch een plek toe. Het project naast een rol
toont de werkelijke toewijzing, niet wat de naam doet vermoeden. Groeperen op rol
staat los van projecten.

Via **Werkplekken** verplaats je een agent naar een ander project of terug naar
de eigen plek. Elke agent heeft maximaal één projectplek. Die gaat voor op een
opgeslagen bureau, en dat gaat weer voor op een automatisch toegewezen plek aan
een specialistentafel. Beveiligingsreviewers en schrijvers zonder vaste plek hebben
elk hun eigen soort tafel. Per acht specialisten komt er een tafel bij. Andere
agenten houden hun eigen bureau. Verplaats je een projectmanager naar elders, dan
vervalt die aanwijzing. Verwijder je een tafel, dan keren de leden terug naar hun
eigen plek zonder dat agenten of rollen veranderen. Een toegewezen plek zegt niets
over werk, aanwezigheid of vergaderingen. Pauzes, overdrachten, vergaderingen en
de offlinestatus blijven zoals ze waren.

Bij grotere teams groeit de 3D-vloer in beide richtingen. Een gang leidt naar een
aparte vleugel met vergaderruimten en zitruimten. Tijdens waargenomen vergaderingen
en pauzes lopen agenten door de gang en de deuropeningen. Hun vaste plekken blijven
gereserveerd. Kies in de demomodus **Simulatie → 40 agenten** om de indeling met een
groter team te testen zonder een collector te koppelen.

**Voorbeeld:** laat de standaardagent alle projecten coördineren en gebruik per
project een apart profiel `pjm-<project>` voor planning, mijlpalen, afhankelijkheden
en escalaties. Wijs `pjm-atlas` toe aan Atlas en `pjm-nova` aan Nova. Geef elk
profiel alleen de context en toegang die bij dat project passen. Gedeelde specialisten
blijven onafhankelijk. Zodra de collector een profiel heeft gevonden, koppel je het
aan de juiste tafel en selecteer je het als **Projectmanager (PjM)**. Dit is een
weergave-instelling. Het portaal maakt nooit profielen aan en verleent geen toegang.

Op de desktop beslaat het kantoor de volledige werkruimte achter **Jij bent nodig**
en **Team**. Je kunt de panelen blijven aanklikken en in de ruimte eronder de camera
bedienen. Sleep met één vinger om het kantoor te draaien. Zoom rond het middelpunt
van twee vingers met een knijp- of spreidbeweging of gebruik het muiswiel of trackpad
boven het kantoor. Alleen de 3D-camera zoomt, zonder vooraf ingestelde grenzen.
Navigatie, dialoogvensters en panelen blijven even groot en op dezelfde plek.
De kijkrichting, het doel en het relatieve zoomniveau blijven behouden bij navigeren
en tijdelijk inzoomen op een agent. Alleen de cameracoördinaten en het zoomniveau
worden in de sessieopslag bewaard voor herladen in hetzelfde tabblad. **Hele kantoor**
wist de handmatige weergave en herstelt het oorspronkelijke beeld.

### Wiki

De optionele wikilezer gebruikt **één GitHub.com-repository naar keuze**.
Plaats `agent-wiki/home.md`, de andere pagina's en afbeeldingen op de branch
`main`. Vul dit in je afgeschermde omgevingsinstellingen of stackeditor in:

- `WIKI_GITHUB_REPOSITORY`: `eigenaar/repository`, bijvoorbeeld `example/guide`. Vul geen URL of branch in.
- `WIKI_GITHUB_TOKEN`: een fijnmazig token met alleen **Contents: read-only** voor die ene repository. Zet het token nooit in de repositorynaam of de URL.
- `WIKI_JS_ORIGIN`: optioneel HTTPS-adres, bijvoorbeeld `https://wiki.example.org`, zonder pad of afsluitende slash. Dit dient alleen voor herkenning van chatlinks. De server stuurt het token niet naar Wiki.js.

**Bijwerken vanaf 0.0.30 of ouder:** werk de Compose-definitie én de
omgevingsinstellingen bij, voeg de repositorynaam naast het bestaande token
toe en maak de container opnieuw aan. Ontbreekt een van beide instellingen,
dan blijft de wiki uit en werkt de rest van het portaal gewoon. Laat beide
leeg als je geen wiki gebruikt. Open **Wiki** en controleer de startpagina.

Alleen de ingelogde eigenaar ontvangt de linkinstellingen en kan
`/api/v1/wiki` lezen. De server controleert `main` wanneer je een pagina opent of
vernieuwt en bewaart een revisie in het geheugen. Per revisie downloadt de server
één ZIP-bestand. Alleen Markdown en afbeeldingen onder `agent-wiki/` blijven bewaard
(samen 64 MiB). Er wordt niets naar schijf geschreven. Sta uitgaand HTTPS-verkeer
naar api.github.com en codeload.github.com toe.

Open **Wiki** of `/#wiki/home.md` en zoek in titels, paden, beschrijvingen en de
volledige Markdown-tekst. Alle zoekwoorden moeten voorkomen, in willekeurige volgorde
en ongeacht hoofdletters. Zoeken gebeurt in de kopie in het geheugen, zonder GitHub
aan te roepen. Kies **Vernieuwen** na een merge. Om te lezen heb je geen chat nodig.
Als de livechat voor de eigenaar is ingeschakeld, maakt **Vraag Henk om een wijziging**
een concept met het document, de revisie, eventueel een sectie en je verzoek. Controleer
het in de chat voordat je het verstuurt. Henk krijgt de vraag om het huidige document te
controleren, `writer` erbij te betrekken en de eigenaar een PR-link te sturen. Voor
deze overdracht moet je de agenten apart instellen. Het portaal kan zelf geen
wikiwijzigingen maken of samenvoegen.

<a id="optional-chat-with-henk"></a>

### Optionele chat met Henk

Standaard kun je alleen meekijken. Volg de [aparte instructies voor de chatbridge](collector/README.nl.md#optionele-chat-voor-de-eigenaar)
om **Chat met Henk** naast Discord te gebruiken. Schakel dit alleen in als je het
portaal en de beheerder ervan vertrouwt om opdrachten naar de standaardagent te
sturen. De normale regels voor tools en goedkeuring van de Hermes-API gelden.
Deze kunnen afwijken van die van Discord. Er is geen eindpunt om goed te keuren,
iets te starten of te stoppen of het bord rechtstreeks te wijzigen. Je kunt hiermee
geen openstaand verzoek in Discord beantwoorden.

Stel `CHAT_BRIDGE_TOKEN` alleen in de livemodus in met een nieuwe waarde van
`openssl rand -hex 32`. Bewaar `API_SERVER_KEY` uitsluitend op de VM. Werk zowel
de Compose-definitie als de omgevingsvariabelen in Dockhand bij. Regel je de
aanmelding op de proxy, maak dan naast de uitzondering voor gegevensontvangst
alleen een uitzondering voor de exacte aanvraag `POST /api/v1/chat/bridge`.
De twee eindpunten vereisen verschillende bearertokens. Hef de verplichte aanmelding
van de eigenaar voor `/api/v1/chat` nooit op. Log de inhoud van aanvragen en antwoorden niet.

De browser leest en verstuurt tekst en optionele bijlagen via `/api/v1/chat` met
een sessie van de eigenaar. Verstuur met Enter (Shift+Enter voegt een nieuwe regel
in) of met de verzendknop. Gewone HTTP(S)-URL's en Markdown-links openen in een
nieuw tabblad. Links naar artikelen in de ingestelde GitHub-repository of op het ingestelde Wiki.js-adres, `#wiki/`
of `agent-wiki/` openen de actuele versie op het tabblad Wiki van het portaal.
HTML in de chat blijft gewone tekst.

Met de bridge van 0.0.23 kan er in een antwoord **[AFGESCHERMD]** staan in plaats
van een hele configuratieregel met gevoelige gegevens. Bij twijfel blijft het
antwoord geblokkeerd. In beide gevallen maakt **Vraag veilig antwoord opnieuw**
een tekstverzoek om een veilige samenvatting. Controleer het en kies **Versturen**.
De oorspronkelijke opdracht, bestanden en verborgen inhoud worden niet gekopieerd.
Een bestaand concept blijft intact. Deze optie werkt ook voor eerder geblokkeerde
antwoorden, maar kan de oorspronkelijke tekst niet herstellen. Henk moet nog genoeg
context in het gesprek hebben. Het verzoek vraagt Henk geen tools te gebruiken
en het werk niet te herhalen. De rechten in Hermes veranderen niet.

Sleep bestanden naar een willekeurige plek in de geopende chat, plak een
schermafbeelding of gebruik de paperclip. Je kunt bestanden vóór het verzenden
weer verwijderen en ook zonder bijschrift versturen. In beide richtingen geldt
**maximaal 8 bestanden en 20 MiB in totaal per bericht**: PNG, JPEG, WebP, GIF,
PDF, DOCX, XLSX, PPTX en TXT, MD, LOG, CSV of JSON in UTF-8. Bestandsnamen moeten
met een letter of cijfer beginnen. Gebruik letters, cijfers, spaties, punten,
ronde haakjes, koppeltekens of liggende streepjes. Een controle van het bestandstype
is geen malwarescan. Deel alleen vertrouwde inhoud die geschikt is voor de agent
en diens modelprovider.

Stel in Nginx Proxy Manager `client_max_body_size 30m;` in voor de portaalhost
of voor beide POST-paden van de chat, inclusief `/api/v1/chat/bridge`. De extra
ruimte is voor base64 en JSON. De server begrenst deze aanvragen op 29 MiB.
HTTP 413 kan wijzen op een lagere limiet bij een eerdere proxy in de keten.
Maak downloads niet via een openbaar pad beschikbaar. Voor `/api/v1/chat/files/:id`
is een sessie van de eigenaar nodig. Namen en inhoud van bestanden worden in
dezelfde database versleuteld en verlopen samen met het bijbehorende bericht.
Houd rekening met grotere back-ups en meer schijfgebruik.

Je kunt maximaal tien vervolgberichten in de wachtrij zetten zonder een antwoord
af te wachten. Henk verwerkt ze op volgorde in hetzelfde gesprek. Ze onderbreken
een lopende beurt niet. De bridge wacht op nieuw werk en het portaal ververst
bij servergebeurtenissen. Dit verkort de overdrachtstijd, niet de tijd die het model
nodig heeft. Mislukt een opdracht of is de uitkomst onzeker, dan vervallen de
resterende opdrachten in plaats van met onvolledige context te worden uitgevoerd.
Controleer ook na een portaalherstart of 15 minuten wachttijd of opdrachten zijn verlopen.
De app bewaart berichten en antwoorden versleuteld in SQLite, apart van de kantoorfeed.
Zeven dagen na verzending verwijdert de app de uitwisseling. De controle vindt plaats
bij toegang, bij het opstarten en elke minuut zolang de app draait. Elke pagina met
geschiedenis bevat maximaal 50 uitwisselingen. Stem de bewaartermijn van back-ups
hierop af. Hermes heeft eigen bewaartermijnen voor sessies en geheugen. Maak het token
leeg en maak de container opnieuw aan om het kanaal uit te schakelen. Dit annuleert
geen werk en wist geen Hermes-gesprekken.

<a id="install-the-app-and-enable-notifications"></a>

### De app installeren en meldingen inschakelen

Gebruik de HTTPS-origin op het hoofdniveau van de site. De productieversie bevat
een manifest voor zelfstandig gebruik, lokaal getekende pictogrammen en een service
worker. Behoud de header `Service-Worker-Allowed: /` op het workerscript met de
hash in de naam. Laat het manifest, de pictogrammen en de scripts door de proxy.
Bewaar afgeschermde antwoorden niet in de cache. Als je offline navigeert, zie je
een melding over de verbinding, nooit een opgeslagen kantoor, oude verzoeken,
chatgeschiedenis of een offline wachtrij met opdrachten.

Kies na het inloggen **App installeren** in de banner of onder Account. Sluit je
de banner, dan blijft die zeven dagen weg. Chrome en Edge kunnen een eigen
installatievenster tonen. De browser bepaalt wanneer dat beschikbaar is. Open op
een iPhone de site in Safari, kies Deel en vervolgens Zet op beginscherm en open
de geïnstalleerde app. Gebruik op Android in Chrome de optie Toevoegen aan
startscherm of Installeren en op Windows het installatiepictogram in Edge of
Chrome. De mobiele navigatie heeft zeven tabbladen met alleen pictogrammen, elk met
een toegankelijke naam en voldoende ruimte rond de schermranden. Met twee vingers
zoom je de kantoorcamera, niet de pagina. Op ruime desktops staan **Mijn team**
en **Jij bent nodig** open naast het kantoor, met de dagtotalen erboven.
**Alle agenten** opent de lijst. Op telefoons zijn **Team** en **Jij bent nodig**
eerst ingeklapt met de aantallen in beeld. Klap het laatste paneel uit voor de
verzoeken. Een melding over een verzoek opent dit paneel meteen. Open op het
**Takenbord** een taak om de stappen met datum voor die taak te bekijken.

Geopende tabbladen en geïnstalleerde apps vergelijken de geladen versie met de
versie uit de bestaande sessiecontrole, die geen cache gebruikt. Dit gebeurt elke
30 seconden zolang de app zichtbaar is, wanneer je terugkeert en bij herstel van
de verbinding. Bij een nieuwe versie of CI-commit verschijnt bovenaan **Nu verversen**
in plaats van automatisch te herladen. Een containerherstart beëindigt nog steeds
de sessies in het geheugen. Daarom kan de banner ook boven het inlogscherm staan.
Bij de eerste uitrol met deze functie moet je oudere clients handmatig vernieuwen.
Gebruik bij bouwen en uitvoeren dezelfde `VERSION` en `SPACE_COMMIT` (de Dockerfile
gebruikt in beide fasen het buildargument `GIT_COMMIT`).

Kies in de livemodus op elk apparaat apart **Account → Meldingen inschakelen**.
Alleen dan vraagt de app toestemming voor meldingen. De server genereert een
VAPID-sleutelpaar en bewaart het samen met de apparaatabonnementen versleuteld
in de bestaande SQLite-database. Je hebt geen nieuw geheim, inkomende VM-poort
of externe SDK nodig. De server moet via uitgaand HTTPS-verkeer de pushdienst
van de browser kunnen bereiken (Apple, Google, Mozilla of Microsoft). Push is
optioneel: het liveportaal en de tellers in de app werken ook zonder push.
Behoud `APP_KEY` en de database bij containerupdates. De apparaatregistratie
vervalt na een jaar en wordt eerder verwijderd als je expliciet uitlogt, meldingen
uitschakelt, de eigenaar opnieuw instelt of het eindpunt de registratie definitief
weigert. Een aangemeld apparaat kan ook na het verlopen van de sessie algemene
meldingen ontvangen. Voor details moet je altijd inloggen.

Het getal op het pictogram van de app telt recente bevestigde verzoeken en ongelezen
portaalantwoorden van Henk bij elkaar op. In een geopende chat gelden alleen
antwoorden die in beeld zijn geweest als gelezen. Het pushbericht bevat geen
Discord-transcriptie, agentnaam, taaktitel, prompt of antwoord. Herhaalde
momentopnamen, onbevestigde prompts, mogelijke vragen en demogebeurtenissen
leveren geen pushmelding op. Op iOS/iPadOS 16.4 of nieuwer moet de app op het
beginscherm zijn geïnstalleerd en moet je meldingen toestaan. Waar cijfers op
pictogrammen niet worden ondersteund, zoals bij veel Android-startschermen, kan
het besturingssysteem een stip tonen. Ook de titel en de chatknop tonen aantallen.
Gesloten apps werken de teller bij na zichtbare pushmeldingen, niet stil op de
achtergrond. Bij opnieuw openen worden de aantallen gesynchroniseerd.

Werk de app bij **vóór** de [chatbridge van 0.0.23](collector/README.nl.md#afgeschermde-antwoorden-0023).
De monitoringcollector en observer van 0.0.22 hoeven voor deze update niet te
veranderen. Oudere bridges ondersteunen nog tekst maar kunnen antwoorden niet
gedeeltelijk afschermen. Maak vóór de update een back-up van SQLite. Zet bij
terugkeer naar een oudere versie die back-up en de bijpassende oude collector terug.

<a id="upgrade-backup-migration-and-recovery"></a>

### Bijwerken, back-ups, migratie en herstel

Stop de stack vóór een update en maak afzonderlijke back-ups van de volledige map
`DATA_PATH` en de afgeschermde Dockhand-instellingen. Haal de nieuwe image op en
maak de container met hetzelfde pad opnieuw aan. Controleer `/healthz` en log in.
Stop voor herstel de stack, zet de map met de oorspronkelijke rechten terug, herstel
de bijpassende `APP_KEY` en imagetag en start de stack weer. Wil je gegevens verplaatsen,
stop dan eerst de stack. Kopieer de hele map naar een nieuwe lege map op permanente
opslag, vergelijk de kopieën, wijzig `DATA_PATH` en rol opnieuw uit. Bewaar het origineel
tot de controle is afgerond. Alleen de variabele wijzigen verplaatst **geen** gegevens.
De eerste demo had geen database om te migreren.

Zijn alle inlogmethoden verloren gegaan, dan kan een vertrouwde hostbeheerder de
stack stoppen, een back-up maken, een nieuwe `SETUP_KEY` in de omgeving instellen
en vanuit dezelfde stack met dezelfde instellingen
`docker compose run --rm --no-deps space node server/recover.ts --reset-owner`
uitvoeren. Dit verwijdert de inloggegevens van de eigenaar, niet de gebeurtenissen.
Bij het opstarten zonder eigenaar wist de app de chatgeschiedenis van het portaal.
Start de stack, stel de inlogmethoden opnieuw in en verwijder de installatiesleutel.

<a id="local-design-preview"></a>

## Lokaal het ontwerp bekijken

Gebruik Node.js 24 LTS en npm. Voer vanuit de lokale kopie van de repository het volgende uit:

```sh
npm ci
npm run dev
```

Open het lokale loopback-adres dat Vite toont. Stop met Ctrl+C. In de ontwikkelmodus
van Vite draait alleen de simulator, zonder aanmelding of echte gegevens. Maak de
ontwikkelserver nooit openbaar. Bij herladen begint de simulatie in het geheugen
opnieuw. Stap voor een update over naar de gecontroleerde revisie, voer opnieuw
`npm ci` uit en herstart de server.

Selecteer een naam, bureau, personage of verzoek om daarop te focussen. Met Tab en
Enter kun je dezelfde handelingen zonder muis uitvoeren. Escape sluit het detailvenster.
Sleep om rond te draaien, scrol om te zoomen of gebruik de cameraknoppen. Als een
bureaulabel of cameraknop de focus heeft, kun je met de pijltjestoetsen draaien
en kantelen en met +/− zoomen. Met **Hele kantoor** zie je de hele ruimte weer.
Het kantoor opent op de desktop en op telefoons. **Lijst** blijft beschikbaar en
vervangt de 3D-weergave als WebGL 2 ontbreekt. Bij verminderde beweging worden
cameravluchten en animaties van personages overgeslagen. Klok en verlichting volgen
de Amsterdamse tijd (overdag: 07.00–19.00 uur).

De ondoorzichtige ID van elke agent bepaalt de afwerking, hoofdbedekking, ogen en
badge van de robot. Je ziet hetzelfde ontwerp in het compacte teamoverzicht en het
detailvenster, ook als de samenstelling van het team verandert.

Met de scenariokeuze bekijk je de werkdag, een overdracht, vergaderingen en pauzes,
12 of 40 agenten, oude waarnemingen en een verbroken verbinding. Kies **Overleg en pauze**
om vier agenten aan de vergadertafel en drie op de bank te zien. Na 15 seconden
nemen ze samen pauze en na 30 seconden gaan ze terug naar hun bureaus. Het kantoor
reserveert afzonderlijke plekken en vergroot de gedeelde ruimte voor grotere teams.
Gebruik voor livevergaderingen een [Hermes-groepschat op de gateway](collector/README.nl.md#livevergaderingen)
met de bijgewerkte collector en observer. Gewone taakdelegatie is geen vergadering.
In **Vragen en verzoeken** gebruikt een agent een tool terwijl een andere taak om
invoer vraagt. **Jij bent nodig** telt bevestigde taakvragen en live blokkerende
verzoeken apart. Alleen bij een live blokkerend verzoek gaat er een hand omhoog.
Discord-hints en onbevestigde verzoeken tellen niet mee. Zie
[verzoeken en vragen via Discord](collector/README.nl.md#verzoeken-en-vragen-via-discord).
Tijdens de werkdag wisselen de tools elke 15 seconden, vertrekt na 40 seconden een
bezoeker en herhaalt de cyclus zich elke minuut. Alle voorbeelden zijn verzonnen
testgegevens. Namen, verzoeken en samenvattingen komen niet van echte gebruikers.

<a id="architecture"></a>

## Architectuur

`src/simulator.ts` maakt [v1-gebeurtenissen](EVENTS.nl.md) aan. `src/events.ts`
valideert die, bewaart een beperkte geschiedenis en leidt daar de actuele toestand
uit af. Het teamoverzicht en detailvenster in React en de pas bij gebruik geladen
Three.js-scène lezen alleen deze afgeleide toestand. De Nederlandse en Engelse
teksten van de interface en simulator staan in `src/nl.ts` en `src/en.ts`.
De app vertaalt ingebouwde labels, niet de namen, taakbeschrijvingen of berichten
die je zelf opgeeft. Er zijn geen extern geladen bestanden of gebruiksanalyses. De installatieherinnering
gebruikt een lokaal tijdstempel. De browser beheert zijn eigen pushabonnement.
Zie de [bronvermelding](CREDITS.nl.md).

In productie ontvangt `server/app.ts` gegevens volgens hetzelfde schema. `server/store.ts`
schrijft ze naar SQLite en `src/feed.ts` leest de afgeschermde stream. Historische
en actuele waarnemingen blijven gescheiden. Verstuur alleen samenvattingen waaruit
gevoelige informatie vooraf is verwijderd. De collector filtert lokaal voordat hij
gegevens in de wachtrij zet. De server leest nooit Hermes-bestanden. Eén installatie
accepteert één bron met veel profielen, niet meerdere onafhankelijke collectors die
een token delen.

<a id="checks-and-release-boundaries"></a>

## Controles en releasebeleid

```sh
npm run build
npm test
npx playwright install --only-shell chromium
npm run test:browser
```

De browsertests stellen de gebouwde app beschikbaar via een tijdelijke Node-server.
De [CI-workflow](.github/workflows/checks.yml) en de [containerpublicatie](.github/workflows/publish.yml)
gebruiken standaard Ubuntu 24.04-runners van GitHub. De applicatiecontroles draaien
alleen voor branches in dezelfde repository. De browsertests draaien in de
bijpassende officiële Playwright-container, zonder extern netwerk of afhankelijkheid
van Chromium op de host. CI bouwt ook de image en voert `node scripts/check-container.mjs <image>`
uit met een afgeschermde bind mount voor tests. `npm ci` stelt `.githooks` in voor
deze worktree, tenzij er al een ander pad voor hooks is ingesteld.

Alle paden behalve Markdown- en tekstdocumentatie zijn beschermd. Zet wijzigingen
klaar voor de commit, voer `npm run bump` uit en doe daarna `git add VERSION` voordat
je commit. Het script verhoogt het patchnummer één keer ten opzichte van `HEAD`.
CI vergelijkt met de basis van de PR. Richt je PR op `beta`. Alleen de eigenaar
zet `beta` via een PR door naar `main`. De eigenaar stelt in GitHub de standaardbranch
en verplichte beveiligingscontroles in. Pushes naar `beta` publiceren in GHCR de
tags `beta` en `beta-<sha>` voor amd64 en arm64. Een tag `vX.Y.Z` die op de stabiele
branch overeenkomt met `VERSION` publiceert `X.Y.Z`, `latest` en `stable`.
PR-builds publiceren geen image.

Zie [technische reikwijdte en metingen](app-engineering-conformance.nl.md).
