# Kantoorgebeurtenissen v1

[English](EVENTS.md) · [Nederlands](EVENTS.nl.md)

Het uitvoerbare contract is `eventSchema` in `src/events.ts`. Een bron verstuurt
per waarneming één object dat strikt aan het schema moet voldoen. Onbekende sleutels
leiden tot een validatiefout, ook in geneste objecten. Dit is een lijst met
toegestane velden, **geen** filter dat geheimen uit vrije tekst verwijdert.
Collectors moeten gevoelige inhoud lokaal verwijderen. De server accepteert
alleen `live` met de geconfigureerde `SOURCE_ID`; het voorbeeld hieronder is
een gebeurtenis van de lokale simulator.

```json
{
  "version": 1,
  "eventId": "demo-42",
  "mode": "demo",
  "sourceId": "studio",
  "sequence": 42,
  "observedAt": "2026-12-29T12:30:00Z",
  "type": "agent.snapshot",
  "agentId": "p1",
  "data": {
    "name": "Mila",
    "state": { "kind": "tool", "tool": "browser" },
    "visitors": [],
    "sessions": [],
    "jobs": []
  }
}
```

ID’s zijn opaak (1–96 tekens): leid er geen informatie uit af. `sequence` is een
niet-negatief geheel getal dat per bron oploopt en bij nieuwe pogingen gelijk blijft.
`observedAt` is het tijdstip van de waarneming in UTC, nooit dat van het opnieuw
afspelen. De projectie negeert gelijke of oudere volgnummers per agent, taak,
heartbeatstream, dagstream en verbruiksstream. Elke gegevensopslag bevat één bron en één modus
(`demo` of `live`). Verstuur met POST een geordende JSON-array naar `/api/v1/events`.
Een 204 bevestigt de SQLite-transactie, niet de afzonderlijke items. Gebruik bij een
nieuwe poging dezelfde volgnummers en ID’s. De server controleert de bewaarde
gebeurtenis-ID’s en slaat per stream het hoogste verwerkte volgnummer blijvend op.
De geschiedenis bewaart 500 agentwaarnemingen per bron, plus de laatste snapshot
van elke agent, de heartbeat, de totalen, het verbruik en maximaal 500 recente taaksnapshots.
De geauthenticeerde stream `/api/v1/live` begint met een `snapshot`-array en
verstuurt `update`-arrays. Bij het herstellen van de verbinding wordt de projectie
opnieuw opgebouwd uit de bewaarde snapshot.

| Type | Gegevens |
|---|---|
| `heartbeat` | `observing` is een booleaanse waarde: of de collector bereikbaar is en of hij de bron kan waarnemen, zijn twee afzonderlijke zaken. |
| `usage.snapshot` | Laatste volledige verbruiksmeting per bron: Amsterdamse `day`, `agents` en `limits`. Vervang eerdere metingen en tel ze niet op. |
| `day.snapshot` | `day` (Amsterdamse tijd, YYYY-MM-DD), `done`, `failed` (unieke taken die vandaag zijn voltooid of definitief zijn mislukt), `running` en `waiting` (actuele totalen). Elke teller mag null zijn. |
| `agent.snapshot` | De envelop bevat ook `agentId`. Volledige vervanging met `name`, `state`, `visitors`, `sessions`, `jobs`; optioneel: `role`, `task`, `activeSessionId`, `sessionStep`, `model`, `tokens`, `usageSince`, `lastError`, `notices`. Een weggelaten optioneel veld wist de vorige waarde. |
| `task.snapshot` | `id`, `title`, optioneel de agent-ID `assignee`, het gehele getal `priority` en `status`: `triage`, `todo`, `ready`, `running`, `blocked`, `review`, `done` of `archived`. Het optionele veld `input` is alleen geldig op toegewezen, geblokkeerde kaarten. Bij archivering verdwijnt de kaart van het bord. |

`state.kind` is `working`, `thinking`, `tool` (vereist `tool`: `terminal`, `browser`,
`files` of `github`), `handoff` (vereist de agent-ID `target`), `meeting`, `waiting`
(vereist `request`, het gehele getal `urgency` en `since` in UTC), `error` (vereist
`reason`), `idle`, `offline` of `unknown`. De hoogste urgentie komt eerst, bij gelijke
urgentie het oudste verzoek. Tool- en modelactiviteit betreffen waarneembare
handelingen, geen afgeleide redeneringen. Het ontbreken van een agentsignaal
bewijst niet dat de agent inactief of offline is.

`activeSessionId` is de opake sessieverwijzing van het waargenomen
signaal `working`, `thinking`, `tool` of `waiting`. Een heartbeat van het bord of
de meest recente databaserij is op zichzelf niet voldoende om deze in te stellen.
Een overeenkomende `sessions[].id` levert de titel, de starttijd en eventueel `model`
en `tokens`. De actieve sessie kan ouder zijn dan de nieuwste sessie of ontbreken
in de acht rijen. In dat laatste geval verschijnt alleen een korte verwijzing,
nooit de metadata van een andere sessie. Verouderde waarnemingen wissen de actieve
verwijzing. Bij terminalgebruik kan de status `tool` ook `command` bevatten.
Hiervoor gelden dezelfde regels voor korte labels als voor taakstappen;
onbewerkte argumenten en uitvoer zijn uitgesloten.

### Alleen-lezen sessiegeschiedenis

Een door de waarnemer geactiveerde snapshot kan één `data.sessionStep` bevatten
met een eigen opake `sessionId`, `at` in UTC en `kind`. De stap beschrijft
de gebeurtenis, niet noodzakelijkerwijs de meest urgente huidige status van de
agent of diens `activeSessionId`. Periodieke scans herhalen de stap niet.
Als een stap ontbreekt, blijft de geschiedenis bewaard.

- `thinking`, `working`, `attempt_failed`: een modelverzoek is gestart, heeft een resultaat opgeleverd of is mislukt.
- `tool`, `returned`: de optionele velden `tool`, `command`, `outcome`, `ms`
  gebruiken de hieronder beschreven termen voor taakstappen. `task` is een optionele
  gefilterde titel die alleen wordt gebruikt als profiel, bord en uitvoering exact overeenkomen.
- `ask`, `answer`, `question`: invoer gevraagd, verzoek afgehandeld of een mogelijke
  vraag in Discord. Alleen de verzoekcategorieën `approval`, `clarify`, `sudo`, `input`
  worden als `code` gebruikt, niet de tekst van het verzoek of het antwoord.
- `join`, `leave`: een bezoeker is gestart of gestopt.
- `end`: einde van één beurt, niet noodzakelijkerwijs van de sessie. De optionele
  velden `outcome` en `code` (`rate_limit`, `billing`, `timeout`, `server_error`,
  `overloaded`, `failed`) melden alleen bekende resultaten.

SQLite bewaart per bron de laatste 10.000 geaccepteerde staprecords in een
afzonderlijke index met een vaste limiet. Alleen de eigenaar kan met
`GET /api/v1/session-steps?agent=…&session=…` maximaal 200 records voor die
combinatie in de geconfigureerde livebron opvragen. Elk record bevat het
volgnummer `sequence` van de bovenliggende gebeurtenis om duplicaten ten opzichte
van SSE te herkennen. Er is geen schrijfroute. Het sessielogboek bevat geen
prompts, antwoorden, onbewerkte argumenten, bestanden, redeneringen of uitvoer.

### Details van taken en verzoeken

`waiting` beschrijft een actueel verzoek om invoer dat de voortgang blokkeert,
niet de werkvoorraad van een agent. `task.snapshot.data.input` bevat `since` in
UTC en eventueel een veilig, kort `request` (maximaal 140 tekens). De aanwezigheid
van het invoerobject geeft aan dat een taak menselijke invoer vereist, ook als de reden
is weggelaten. Als het object ontbreekt, wordt het verzoek voor die taak gewist.
Dit signaal kan de status, de huidige taak of de activiteitengeschiedenis van een
personage niet wijzigen. Elk actueel verzoek voor een bekende toegewezen agent telt
afzonderlijk mee, ook bij meerdere kaarten voor dezelfde agent. De taakurgentie
is `max(0, priority)`. De wand en de lijst gebruiken dezelfde actuele verzoeken.
Beide `since`-waarden geven de ouderdom aan; de actualiteit wordt bepaald aan de
hand van `observedAt` van de betreffende snapshot. Als het bord met succes is
uitgelezen, kan dat een oud verzoek bevestigen, zelfs als de waarneming van de
agent zelf al verouderd is. Een heartbeat kan dat niet.

Het optionele veld `task.snapshot.data.steps` is een geordende lijst (nieuwste
eerst, maximaal 24 items) die bij deze kaart hoort, niet bij de algemene activiteit
van de toegewezen agent. Elk item bevat `at` (UTC) en een `kind` uit het strikte
schema `step` in `src/events.ts`. Bordgebeurtenissen kunnen een korte, lokaal
gefilterde `note` bevatten. Een stap van het type `tool`/`returned` kan een
categorie `tool`, een veilig label `command`, een `outcome` (`ok`, `error`,
`blocked`, `cancelled`) en de verstreken tijd in `ms` bevatten. Een beletselteken
geeft weggelaten argumenten aan. Van modelactiviteit worden alleen de fasen van
de levenscyclus vastgelegd. Verzoekinhoud, interne redeneringen en resultaten
van de uitvoering ontbreken hier. Als de geschiedenis ontbreekt, is die onbekend.

Het optionele veld `task.snapshot.data.elapsedSeconds` is een niet-negatief geheel
getal: de totale uitvoeringstijd van alle vastgelegde pogingen, inclusief herhalingen,
niet de verstreken tijd sinds het aanmaken van de taak. De collector telt de tijden
uit `task_runs` van Hermes bij elkaar op. Voor voltooide uitvoeringen geldt de
eindtijd. Voor lopende uitvoeringen gebruikt de collector actuele heartbeats;
zodra die niet meer actueel zijn, stopt de telling bij de laatste heartbeat.
Wachttijd tussen pogingen telt niet mee. Bij een ontbrekende of inconsistente
uitvoeringsgeschiedenis is de duur onbekend, niet nul. De interface toont uren
en minuten en telt na 24 uur door; verouderde waarden blijven gemarkeerd.

De chat van de eigenaar gebruikt een apart transportkanaal dat je expliciet
inschakelt en is geen type kantoorgebeurtenis. Bij verbinding en bij wijzigingen
in de chat verstuurt de geauthenticeerde SSE-stream ook `event: unread` met het
aantal ongelezen berichten als geheel getal. Dat is het signaal om een geopende
chat te verversen. De stream, taaksnapshots en de uitgaande wachtrij van de collector
bevatten geen chattekst.

Het optionele veld `notices` bevat maximaal twee informatieve meldingen per agent.
Elke melding heeft een `kind` (`question` of `input`), `since` in UTC en een kort
`label`. `question` duidt op een mogelijke vraag en bewijst niet dat de agent
wacht. `input` legt een openstaand verzoek om invoer vast en verschijnt pas
afzonderlijk als het verzoek ouder is dan 60 seconden. Deze meldingen wijzigen
nooit de agentstatus of de bevestigde aantallen. De interface verbergt ze als de
verbinding met de bron wegvalt en na 24 uur. Zodra een melding in de volgende
snapshot ontbreekt, wordt ze gewist.

Alleen bij een expliciete waarneming van `meeting` neemt een agent plaats aan de
gemeenschappelijke tafel. De simulator verstuurt die waarneming in het scenario
voor overleg en pauze. De collector voor Hermes 1.1.1 gaat uit van lokale deelname
aan een lopend, gehost Group Chat-gesprek. Gelijktijdige taken, alleen lid zijn,
een privébericht of een overdracht zijn geen bewijs van overleg. Er worden geen
ruimte-ID’s of gespreksverslagen naar de server verstuurd.

Bezoekers hebben `id` en `role`; als een bezoeker in de volgende snapshot ontbreekt,
eindigt het bezoek. Sessies bevatten `id`, `title` en `at` in UTC. Geplande taken
hebben `name`, `next` in UTC, `result` (`ok`, `error`, `unknown`) en een optionele
opake `id`. De Hermes-collector gebruikt de eerste 24 hexadecimale tekens
van de SHA-256-hash van de volledige lokale cronjob-ID. Zo zijn taken met dezelfde
naam te onderscheiden zonder lokale ID’s of prompts te exporteren. Voor
planningsacties is deze ID vereist. Ze bereiden een chatverzoek voor dat de
eigenaar beoordeelt; ze wijzigen nooit rechtstreeks de collector, snapshots of
lokale cronbestanden. Korte weergavetekst telt 1–140 tekens. `tokens` is een
optioneel gerapporteerd aantal, nooit een geldbedrag. De Hermes-collector
rapporteert de som van invoer- en uitvoertokens voor de laatst gestarte sessie,
ook als die nul is. `model` hoort bij die sessie en het optionele veld `usageSince`
in UTC geeft de starttijd aan. Dit is geen dagtotaal of facturerings- of
quotaperiode van een aanbieder. Er zijn geen velden voor prompts, antwoorden,
toolargumenten, bestandsinhoud, omgevingsgegevens of onbewerkte uitzonderingen.
Tekst wordt weergegeven in tekstknooppunten of getekend op lokale canvassen,
niet geïnterpreteerd als opmaak.

Na 60 seconden wordt een waarneming lokaal `stale`. Een heartbeat kan de
geldigheidsduur van een agentwaarneming niet verlengen. Verouderde verzoeken
en taken verdwijnen uit de actuele weergave; de laatste waarneming blijft
zichtbaar. Een verouderde heartbeat maakt alle huidige statussen ongeldig;
`observing: false` duidt op een bereikbare collector zonder zicht op de bron.
Dagcijfers verlopen ook om middernacht lokale tijd. De geschiedenis bewaart
acht overgangen per agent. Bij een wijziging van status, taak of actieve sessie
begint een nieuw item. Een herhaalde waarneming kan sessiemetadata aanvullen
zonder het tijdstip van de overgang te wijzigen.

## Verbruiksmeting

`data.day` is `YYYY-MM-DD`. `agents` bevat 1–500 unieke waarden voor `agentId`.
Elk item kan `periods` bevatten met vier verplichte groepen: `today`, `week`
(7 dagen), `month` (30 dagen) en `all`. De startdatum van de bewaarde sessie
bepaalt de periode, niet het tijdstip van elke modelaanroep. Elke groep bevat
de niet-negatieve gehele aantallen `claude`, `gpt` en `other` (invoer + uitvoer),
elk maximaal `floor((2^53-1)/1500)`. De optionele velden `claudeIncluded` en
`gptIncluded` zijn bevestigde delen van die aantallen, geen extra tokens.
Laat `periods` weg als tellers ontbreken. De client koppelt de opake ID's
aan de huidige projectindeling. Bij een verouderde heartbeat, een waarneming
ouder dan 60 seconden of een nieuwe dag verdwijnt het overzicht.

`limits` mag leeg zijn. De optionele objecten `claude` en `gpt` bevatten
`at` in UTC en minstens één venster: `session`, `week`, of (alleen bij Claude)
`sonnet` en `opus`. Een venster bevat `used` (0–100 procent, decimalen toegestaan)
en optioneel `resetsAt` in UTC. De meettijd staat los van de snapshottijd.
Markeer de meting na 60 seconden als verouderd. Toon geen toekomstige metingen,
metingen ouder dan 15 minuten of vensters na de reset. Het contract bevat geen
abonnementsnaam, accountidentiteit, ruwe providerantwoorden of inloggegevens.

## Conventies voor collectors

De [collector](collector/README.nl.md) verstuurt gebeurtenissen volgens hetzelfde
contract. Sessie-, profiel- en taak-ID’s zijn lokaal berekende hashwaarden zonder
interpreteerbare betekenis. Voor een vaste tekst in een weergaveveld (`name`,
`role`, `title`, `task`, `request`, `reason`, `label` of `lastError`) kunnen
producenten het gereserveerde voorvoegsel `@space:` gebruiken, gevolgd door `agent`,
`visitor`, `session`, `job`, `task`, `discussion`, `discord-question`, `input`,
`clarify`, `approval`, `sudo`, `failed`, `tool`, `rate_limit`, `billing`, `timeout`,
`server_error` of `overloaded`. De Nederlandse catalogus vertaalt precies deze
vaste teksten; onbekende tekst blijft gewone tekst. Zo kan een verzoek of fout
worden geclassificeerd zonder de tekst ervan te versturen. De browser heeft
geen collectorspecifieke route, SDK van de aanbieder of toegangsgegevens nodig.
