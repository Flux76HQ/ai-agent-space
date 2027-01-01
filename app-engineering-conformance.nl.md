# AI Agent Space — naleving van technische richtlijnen

[English](app-engineering-conformance.md) · [Nederlands](app-engineering-conformance.nl.md)

Container en chatbrug 0.0.23, compatibel met monitoringcollector 0.0.22. De eerste
implementatie gebruikt één Node-proces met een door de beheerder beheerde proxy
en een permanente lokale SQLite-database. Eén geïsoleerde VM initieert
geverifieerde HTTPS-verzoeken via de reverse proxy.

## Prestaties en vrijgavecriteria

Doel: minimaal 60 gerenderde frames/s bij 1366×768, DPR 1 en 12 agents op een
laptop met hardwareversnelling. Productiebuild, Edge zonder grafische interface,
Intel Iris Xe, 3 s opwarmtijd en 12 s in de nachtscène met 12 agents: 1.323
animatieframes met WebGL-instancing (110,1/s; p95-interval 16,6 ms). Dit zijn
ingediende frames, geen meting van de fysieke verversingsfrequentie van het
scherm. Chromium met SwiftShader haalde op deze host slechts ongeveer 3 fps;
gebruik bij softwarerendering de lijst.

De initiële JavaScript-bundel is met gzip ongeveer 119 kB. De apart geïmporteerde
kantoorweergave is met gzip ongeveer 268 kB en overschrijdt de waarschuwingsgrens
van Vite van 500 kB per ongecomprimeerde chunk. De telefoontest controleert of de
lijst deze import overslaat. De gebundelde bestanden krijgen een hash. Caching van
applicatiegegevens, een CDN, WebP, het bundelen van snel opeenvolgende zoekopdrachten
en het vooraf laden van lettertypen zijn niet van toepassing op deze lokale,
procedureel opgebouwde scène. Tijdens de import verschijnt een laadmelding.
Ontwikkeltools: [Node 24 LTS](https://nodejs.org/en/about/previous-releases),
[React 19](https://react.dev/versions), [Vite 8](https://vite.dev/releases)
en [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation).
De exacte versies en integriteitsgegevens van de afhankelijkheden staan in `package-lock.json`.

Per verzoek accepteert de server maximaal 100 gebeurtenissen of 524.288 bytes,
afhankelijk van welke grens het eerst wordt bereikt. Voor authenticatie geldt een
limiet van 20 POST-verzoeken per minuut per route en IP-adres van de directe
verbindingspartner. Test vóór ingebruikname in productie vijf minuten lang met
10 batches/s (p95 onder 250 ms, p99 onder 1 s), streef naar 99,5% maandelijkse
beschikbaarheid met statuscontroles om de 30 s en test het terugzetten van een
dagelijkse back-up (RPO 24 uur, RTO 1 uur). Dit zijn doelen, geen metingen.
Vereis TLS 1.2 of hoger op de proxy en controleer de vervaldatum van het certificaat
vóór de implementatie. CI test authenticatie, het transport van gebeurtenissen en
het vervangen van de container, maar kan geen garanties geven over de opslag,
proxy, back-ups of identiteitsprovider van de beheerder.

Status: `applies` = van toepassing, `partial` = gedeeltelijk, `n/a` = niet van
toepassing, `not-now` = voorlopig uitgesteld.

| # | Onderwerp | Status | Onderbouwing / reden | Beheer |
|--:|---|---|---|---|
| 1 | Verzoeklimieten | partial | server/app.test.ts controleert de limiet bij de eerste configuratie. Ontbreekt: limieten op de proxy voor binnenkomende gebeurtenissen. | applicatie |
| 2 | Caching | partial | Vite berekent hashes van de buildbestanden. Ontbreekt: cacheheaders van de server. | build |
| 3 | Lastverdeling | n/a | Eén lokaal proces. | |
| 4 | Reverse proxy’s | partial | De [README](README.nl.md) beschrijft NPM en SSE. Ontbreekt: test met een echte proxy. | |
| 5 | API-gateways | n/a | Geen gatewaylaag. | |
| 6 | CI/CD | partial | Controles op eigen infrastructuur en publish.yml. Ontbreekt: eerste publicatie in het register. | applicatie |
| 7 | Docker | applies | Dockerfile en docker-compose.yml koppelen /data als volume. | applicatie |
| 8 | Kubernetes | n/a | Bedoeld voor één host. | |
| 9 | Servicedetectie | n/a | Geen cluster. | |
| 10 | Circuitbreakers | n/a | Eén afzender met begrensde wachttijd tussen pogingen; Hermes heeft geen synchrone afhankelijkheid van een externe dienst. | |
| 11 | Time-outs | applies | server/app.ts begrenst verzoeken en collector/delivery.py stelt een sockettime-out van vijf seconden in. | applicatie |
| 12 | Nieuwe pogingen | applies | collector/test_collector.py controleert HTTP 503 en het opnieuw afspelen na een herstart. | applicatie |
| 13 | Exponentieel oplopende wachttijd | applies | collector/delivery.py probeert het opnieuw met een willekeurige variatie in de wachttijd, tot maximaal 60 seconden. | applicatie |
| 14 | Idempotentie | applies | server/app.test.ts controleert blijvende deduplicatie en het opnieuw afspelen. | applicatie |
| 15 | Berichtenwachtrijen | applies | collector/delivery.py bewaart maximaal 10 MiB aan gefilterde berichtinhoud in permanente opslag. | applicatie |
| 16 | Pub/Sub | n/a | Geen berichtenbroker. | |
| 17 | Gebeurtenisgestuurde architectuur | applies | simulator.ts verstuurt gebeurtenissen via ingest. | applicatie |
| 18 | Gedistribueerde transacties | n/a | De projectie kan alleen worden gelezen. | |
| 19 | Sagapatroon | n/a | Geen wijziging die meerdere diensten omvat. | |
| 20 | Wachtrijen voor niet-afleverbare berichten | n/a | Bij afwijzing blijft de FIFO-volgorde behouden en verschijnt een waarschuwing in het logboek, in plaats van een tweede opslag voor gevoelige gegevens. | |
| 21 | Cronjobs | applies | collector/metadata.py leest alleen metadata van geplande taken. | applicatie |
| 22 | WebSockets | n/a | De browser gebruikt SSE voor het transport. | |
| 23 | Long polling | applies | server/chat.ts houdt één uitgaand pollverzoek van de brug maximaal tien seconden open. | applicatie |
| 24 | Server-Sent Events | applies | tests/office.spec.ts test geauthenticeerde livelevering. | applicatie |
| 25 | Database-indexering | applies | server/store.ts indexeert bron, stream, volgnummer en gebeurtenis-ID. | applicatie |
| 26 | Queryoptimalisatie | partial | server/store.ts begrenst de gebeurtenisgeschiedenis. Ontbreekt: prestatiemeting met grote borden. | |
| 27 | N+1-query’s | applies | server/store.ts haalt de snapshot en geschiedenis in één query op. | |
| 28 | Verbindingspools | n/a | Geen database via het netwerk. | |
| 29 | Leesreplica’s | n/a | Eén lokale gegevensopslag gepland. | |
| 30 | Sharding | n/a | Eén installatie. | |
| 31 | Partitionering | n/a | Begrensde geschiedenis in plaats van partities. | |
| 32 | Replicatie | n/a | Geen gedeelde database. | |
| 33 | Leiderverkiezing | n/a | Geen cluster. | |
| 34 | CAP-stelling | n/a | Geen gerepliceerde database. | |
| 35 | Uiteindelijke consistentie | applies | events.ts laat waarnemingen verlopen en collector/office.py vernieuwt snapshots. | applicatie |
| 36 | Optimistische vergrendeling | n/a | Geen gelijktijdige bewerkingen. | |
| 37 | Pessimistische vergrendeling | n/a | Geen schrijfacties door gebruikers. | |
| 38 | Gedistribueerde vergrendelingen | n/a | Eén schrijvend proces gepland. | |
| 39 | Racecondities | partial | events.ts negeert achterhaalde volgnummers. Ontbreekt: tests voor gelijktijdige levering via HTTP. | applicatie |
| 40 | Deadlocks | n/a | Geen vergrendelingen in de browser. | |
| 41 | Geheugenlekken | partial | Screens.tsx geeft vervangen texturen vrij. Ontbreekt: langdurige belastingstest. | |
| 42 | Garbage collection | applies | events.ts bewaart acht overgangen per agent. | |
| 43 | Threadveiligheid | n/a | Eén JavaScript-eventloop. | |
| 44 | Tegendruk | applies | server/app.ts wacht na grote snapshots tot de socketbuffer is geleegd. Per client mag maximaal 1 MiB aan SSE-frames in de wachtrij staan; bij een schrijfactie na 30 seconden tegendruk wordt de verbinding met de client verbroken. server/app.test.ts test een echte socket met ingeschakelde chat. | applicatie |
| 45 | Automatisch schalen | n/a | Vaste host. | |
| 46 | Horizontaal schalen | n/a | Eén instantie. | |
| 47 | Verticaal schalen | not-now | Beoordeel na het verpakken van de applicatie het resourcegebruik van de server. | |
| 48 | CDN | n/a | Alle bestanden staan lokaal. | applicatie |
| 49 | Edgecaching | n/a | Geen edgedienst. | |
| 50 | Cache ongeldig maken | applies | npm run build neemt inhoudshashes op. | build |
| 51 | Functieschakelaars | n/a | Geen uitrol naar productie in deze fase. | |
| 52 | Blauw-groene implementatie | n/a | Geen parallelle omgevingen. | |
| 53 | Canaryreleases | n/a | Alleen lokale beoordeling. | |
| 54 | Gefaseerde implementaties | n/a | Eén host. | |
| 55 | Terugzetten van versies | partial | De [README](README.nl.md) beschrijft het herstellen van de tag en de gegevens. Ontbreekt: oefening door de beheerder. | |
| 56 | Statuscontroles | applies | GET /healthz controleert de toegang tot de database. | applicatie |
| 57 | Controles op werking en gereedheid | applies | Dockerfile gebruikt de statuscontrole van de applicatie. | applicatie |
| 58 | Monitoring | partial | events.ts herkent verouderde gegevens. Ontbreekt: meetgegevens van de dienst. | applicatie |
| 59 | Logregistratie | not-now | Beoordeel het logbeleid van de server vóór de implementatie. | |
| 60 | Gedistribueerde tracering | n/a | Eén browserproces. | |
| 61 | Meetgegevens | partial | De framemeting staat hierboven. Ontbreekt: tellers op de server. | |
| 62 | Meldingen | partial | server/push.ts meldt verzoeken en chatantwoorden aan apparaten waarvoor meldingen zijn ingeschakeld. Beperking: levering hangt af van het besturingssysteem en de browser. | applicatie |
| 63 | SLO’s | not-now | Vóór de implementatie draait er geen dienst. | |
| 64 | SLI’s | not-now | Stel deze vast bij het inrichten van servermonitoring. | |
| 65 | Foutbudgetten | not-now | Wacht op de beschikbaarheidsdoelstelling. | |
| 66 | Waarneembaarheid | applies | collector/collector.py verstuurt heartbeats onafhankelijk van de gegevenswachtrij. | applicatie |
| 67 | Beheer van geheimen | partial | server/config.ts vereist onafhankelijke toegangsgegevens. Ontbreekt: back-upbeleid van de beheerder. | applicatie |
| 68 | IAM | applies | server/auth.ts beperkt de toegang tot één geregistreerde eigenaar. | applicatie |
| 69 | OAuth | partial | Ondertekende OIDC-testgegevens in server/app.test.ts. Ontbreekt: test met een actieve Authentik-instantie. | applicatie |
| 70 | JWT-rotatie | partial | openid-client zoekt de ondertekeningssleutels van de uitgever op. Ontbreekt: oefening met sleutelrotatie door de beheerder. | |
| 71 | TLS | partial | server/config.ts vereist HTTPS behalve voor loopback. Ontbreekt: proxybeleid. | |
| 72 | Versleuteling bij opslag | partial | server/auth.ts versleutelt TOTP; server/chat.ts en server/files.ts versleutelen de chat en de namen en bytes van bijlagen met een aparte afgeleide sleutel. Ontbreekt: schijfversleuteling op de host. | |
| 73 | Versleuteling tijdens transport | partial | De [README](README.nl.md) schrijft HTTPS voor. Ontbreekt: verificatie van het netwerk van de implementatie. | |
| 74 | WAF | not-now | Beoordeel het proxybeleid vóór de implementatie. | |
| 75 | DDoS-bescherming | not-now | Beoordeel de blootstelling bij gebruik van de proxy. | |
| 76 | CORS | applies | server/app.ts staat geen leesverzoeken vanuit andere origins toe. | |
| 77 | CSRF | applies | server/app.ts controleert bij wijzigingen vanuit de browser of Origin exact overeenkomt. | applicatie |
| 78 | SQL-injectie | applies | server/store.ts bindt waarden in voorbereide query’s. | |
| 79 | XSS | applies | server/app.ts verstuurt CSP; Playwright controleert dat de inhoud alleen als tekst wordt weergegeven. | applicatie |
| 80 | SSRF | applies | In server/config.ts kan alleen de beheerder de uitgever configureren. | |
| 81 | Databasemigraties | applies | server/chat.ts voegt bij het opstarten op idempotente wijze een aparte tabel en indexen toe. | applicatie |
| 82 | Schemaversiebeheer | applies | events.ts vereist versie 1. | applicatie |
| 83 | Herstel na calamiteiten | partial | De [README](README.nl.md) beschrijft het herstel van eigenaarstoegang. Ontbreekt: oefening met hostherstel. | |
| 84 | Back-ups | partial | De [README](README.nl.md) behandelt offline back-ups. Ontbreekt: back-upschema van de host. | |
| 85 | Failover | n/a | Eén host. | |
| 86 | Implementatie in meerdere regio’s | n/a | Op eigen infrastructuur gehost. | |
| 87 | Chaos engineering | partial | Gesimuleerd verbindingsverlies in office.spec.ts. Ontbreekt: daadwerkelijke netwerkonderbrekingen. | applicatie |
| 88 | Kostenoptimalisatie | n/a | Geen betaalde diensten in de demo. | |
| 89 | Koude starts | partial | Uitgesteld importeren is getest in office.spec.ts. Ontbreekt: tijdmetingen op een echt netwerk. | applicatie |
| 90 | Serverlesslimieten | n/a | Geen serverless-uitvoeromgeving. | |
| 91 | Latentie | partial | Het frame-interval is hierboven gemeten. Ontbreekt: leeslatentie van de server. | |
| 92 | Doorvoersnelheid | partial | De meting van de rendersnelheid staat hierboven. Ontbreekt: belastingstest voor de inname van gebeurtenissen. | |
| 93 | P99-latentie | not-now | Wacht op de API-werklast. | |
| 94 | Latentie aan de staart van de verdeling | not-now | Meet deze met de serveropslag. | |
| 95 | Netwerkpartities | partial | collector/test_collector.py speelt gebeurtenissen opnieuw af naar een lokale HTTPS-ontvanger. Ontbreekt: test met een actieve firewall. | applicatie |
| 96 | Klokafwijking | partial | events.ts beschouwt waarnemingen uit de toekomst niet als actueel. Ontbreekt: vergelijking met de servertijd. | |
| 97 | DNS | not-now | Geen hostnaam voor de dienst totdat de proxy is ingesteld. | |
| 98 | TCP versus UDP | applies | De [README](README.nl.md) specificeert TCP en HTTPS voor de reverse proxy. | |
| 99 | HTTP/2 en HTTP/3 | not-now | Controleer bij de implementatie of SSE via de proxy werkt. | |
| 100 | gRPC | n/a | Alleen JSON-gebeurtenissen. | |
| 101 | Webhooks | n/a | De lokale simulator gebruikt geen hooks van derden. | |
| 102 | API-versiebeheer | applies | [EVENTS.nl.md](EVENTS.nl.md) beschrijft v1 en de bijbehorende HTTP-routes. | applicatie |
| 103 | Semantisch versiebeheer | applies | VERSION en scripts/version.mjs. | applicatie |
| 104 | Infrastructuur als code | applies | docker-compose.yml en .env.example. | applicatie |
| 105 | Terraform | n/a | Geen cloudresources. | |
| 106 | Helm-charts | n/a | Geen Kubernetes. | |
| 107 | Buildcache | applies | checks.yml bewaart npm-downloads in de cache. Dockerfile deelt één vergrendelde BuildKit-cache voor npm tussen de fasen voor afhankelijkheden. | applicatie |
| 108 | Afhankelijkheidsconflicten | applies | npm ci gebruikt package-lock.json. | applicatie |
| 109 | Productie-incidenten | not-now | Geen productie tot de release met authenticatie. | |
| 110 | Bereikbaarheidsdienst | not-now | Bespreek dit bij de implementatie met de beheerder. | |
| 111 | Incidentevaluaties | not-now | Leg deze samen met de draaiboeken voor incidenten vast. | |
