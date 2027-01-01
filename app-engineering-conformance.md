# AI Agent Space — engineering conformance

[English](app-engineering-conformance.md) · [Nederlands](app-engineering-conformance.nl.md)

Container and chat bridge 0.0.23, compatible with monitoring collector 0.0.22. The first deployment uses a single Node
process with an operator-managed proxy and persistent local SQLite database.
One isolated VM initiates verified HTTPS requests through the reverse proxy.

## Performance and release gates

Target: at least 60 rendered frames/s at 1366×768, DPR 1 with 12 agents on a
hardware-accelerated laptop. Production build, headless Edge, Intel Iris Xe,
3 s warm-up and 12 s in the 12-agent night scene: 1,323 animation frames with
instanced WebGL draws (110.1/s; p95 interval 16.6 ms). These are submitted
frames, not a measurement of physical display refresh. Chromium SwiftShader
managed only about 3 fps on this host; use the list on software renderers.

The initial JS is about 119 kB gzip. The separately imported office is about
268 kB gzip and exceeds Vite's 500 kB uncompressed chunk warning threshold.
The phone test checks that the list skips it. Bundled assets are hashed;
application-data caching, CDN, WebP, search debounce and font preloads do
not apply to this local procedural scene. A loading message accompanies import.
Toolchain: [Node 24 LTS](https://nodejs.org/en/about/previous-releases),
[React 19](https://react.dev/versions), [Vite 8](https://vite.dev/releases)
and [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation).
Exact versions and dependency integrity are in `package-lock.json`.

Ingestion accepts 100 events or 524,288 bytes per request, whichever comes
first. Authentication POSTs are limited to 20/minute per route and peer IP.
Before production, exercise 10 batches/s for five minutes (p95 under 250 ms,
p99 under 1 s), target 99.5% monthly availability via 30 s health checks,
and test restoring a daily backup (24 h RPO, 1 h RTO). These are targets,
not measurements. Require TLS 1.2+ at the proxy and check expiry before
deployment. CI covers authentication, event transport and container replacement;
it cannot certify the operator's storage, proxy, backups or identity provider.

| # | Topic | Status | Evidence / reason | Control |
|--:|---|---|---|---|
| 1 | Rate limiting | partial | server/app.test.ts checks setup throttling. Gap: proxy ingestion limits. | application |
| 2 | Caching | partial | Vite hashes build assets. Gap: server cache headers. | build |
| 3 | Load balancing | n/a | One local process. | |
| 4 | Reverse proxies | partial | README documents NPM and SSE. Gap: real proxy trial. | |
| 5 | API gateways | n/a | No gateway tier. | |
| 6 | CI/CD | partial | Self-hosted checks and publish.yml. Gap: first registry publication. | application |
| 7 | Docker | applies | Dockerfile and docker-compose.yml bind /data. | application |
| 8 | Kubernetes | n/a | Single-host target. | |
| 9 | Service discovery | n/a | No cluster. | |
| 10 | Circuit breakers | n/a | One sender with bounded backoff, no synchronous remote dependency in Hermes. | |
| 11 | Timeouts | applies | server/app.ts bounds requests and collector/delivery.py sets a five-second socket timeout. | application |
| 12 | Retries | applies | collector/test_collector.py verifies HTTP 503 and restart replay. | application |
| 13 | Exponential backoff | applies | collector/delivery.py retries with jitter capped at 60 seconds. | application |
| 14 | Idempotency | applies | server/app.test.ts checks durable deduplication and replay. | application |
| 15 | Message queues | applies | collector/delivery.py persists up to 10 MiB of filtered payloads. | application |
| 16 | Pub/Sub | n/a | No broker. | |
| 17 | Event-driven architecture | applies | simulator.ts emits events through ingest. | application |
| 18 | Distributed transactions | n/a | Read-only projection. | |
| 19 | Saga pattern | n/a | No multi-service mutation. | |
| 20 | Dead letter queues | n/a | Rejections keep FIFO order and emit a journal warning rather than a second sensitive store. | |
| 21 | Cron jobs | applies | collector/metadata.py reads scheduled metadata only. | application |
| 22 | WebSockets | n/a | Browser transport is SSE. | |
| 23 | Long polling | applies | server/chat.ts holds one outbound bridge poll for at most ten seconds. | application |
| 24 | Server-Sent Events | applies | tests/office.spec.ts exercises authenticated live delivery. | application |
| 25 | Database indexing | applies | server/store.ts indexes source, stream, sequence and event identity. | application |
| 26 | Query optimization | partial | server/store.ts bounds event history. Gap: large-board benchmarking. | |
| 27 | N+1 queries | applies | server/store.ts retrieves snapshot and history in one query. | |
| 28 | Connection pooling | n/a | No network database. | |
| 29 | Read replicas | n/a | Single local store planned. | |
| 30 | Sharding | n/a | One installation. | |
| 31 | Partitioning | n/a | Bounded history rather than partitions. | |
| 32 | Replication | n/a | No shared database. | |
| 33 | Leader election | n/a | No cluster. | |
| 34 | CAP theorem | n/a | No replicated database. | |
| 35 | Eventual consistency | applies | events.ts expires observations and collector/office.py refreshes snapshots. | application |
| 36 | Optimistic locking | n/a | No concurrent editing. | |
| 37 | Pessimistic locking | n/a | No user writes. | |
| 38 | Distributed locks | n/a | One writer planned. | |
| 39 | Race conditions | partial | events.ts ignores superseded sequences. Gap: concurrent HTTP delivery tests. | application |
| 40 | Deadlocks | n/a | No locks in the browser. | |
| 41 | Memory leaks | partial | Screens.tsx disposes replaced textures. Gap: long soak test. | |
| 42 | Garbage collection | applies | events.ts retains eight transitions per agent. | |
| 43 | Thread safety | n/a | Single JS event loop. | |
| 44 | Backpressure | applies | server/app.ts waits for socket drain after large snapshots. Pending SSE frames are limited to 1 MiB per client; writes after 30 seconds of backpressure disconnect the client. server/app.test.ts exercises a real socket with chat enabled. | application |
| 45 | Autoscaling | n/a | Fixed host. | |
| 46 | Horizontal scaling | n/a | Single instance. | |
| 47 | Vertical scaling | not-now | Assess server resource use after packaging. | |
| 48 | CDN | n/a | All assets local. | application |
| 49 | Edge caching | n/a | No edge service. | |
| 50 | Cache invalidation | applies | npm run build includes content hashes. | build |
| 51 | Feature flags | n/a | No production rollout in this stage. | |
| 52 | Blue-green deployment | n/a | No parallel environments. | |
| 53 | Canary releases | n/a | Local review only. | |
| 54 | Rolling deployments | n/a | Single host. | |
| 55 | Rollbacks | partial | README describes tag and data restore. Gap: operator drill. | |
| 56 | Health checks | applies | GET /healthz checks database access. | application |
| 57 | Liveness and readiness probes | applies | Dockerfile uses the application probe. | application |
| 58 | Monitoring | partial | events.ts distinguishes stale data. Gap: no service metrics. | application |
| 59 | Logging | not-now | Assess server log policy before deployment. | |
| 60 | Distributed tracing | n/a | One browser process. | |
| 61 | Metrics | partial | Frame sample above. Gap: no server counters. | |
| 62 | Alerts | partial | server/push.ts notifies opted-in devices of requests and chat replies. Gap: delivery depends on OS and browser. | application |
| 63 | SLOs | not-now | No running service before deployment. | |
| 64 | SLIs | not-now | Set with server monitoring. | |
| 65 | Error budgets | not-now | Await availability objective. | |
| 66 | Observability | applies | collector/collector.py sends heartbeats independently of the data queue. | application |
| 67 | Secrets management | partial | server/config.ts requires independent credentials. Gap: operator backup policy. | application |
| 68 | IAM | applies | server/auth.ts restricts access to one enrolled owner. | application |
| 69 | OAuth | partial | Signed OIDC fixtures in server/app.test.ts. Gap: live Authentik. | application |
| 70 | JWT rotation | partial | openid-client resolves issuer signing keys. Gap: operator rollover drill. | |
| 71 | TLS | partial | server/config.ts requires HTTPS except loopback. Gap: proxy policy. | |
| 72 | Encryption at rest | partial | server/auth.ts encrypts TOTP; server/chat.ts and server/files.ts encrypt chat, attachment names and bytes with a separate derived key. Gap: host disk encryption. | |
| 73 | Encryption in transit | partial | README defines HTTPS. Gap: deployment network verification. | |
| 74 | WAF | not-now | Review proxy policy before deployment. | |
| 75 | DDoS protection | not-now | Review exposure with proxy. | |
| 76 | CORS | applies | server/app.ts does not grant cross-origin reads. | |
| 77 | CSRF | applies | server/app.ts checks exact Origin on browser mutations. | application |
| 78 | SQL injection | applies | server/store.ts binds values in prepared queries. | |
| 79 | XSS | applies | server/app.ts sends CSP; Playwright verifies text-only display. | application |
| 80 | SSRF | applies | server/config.ts limits issuer configuration to the operator. | |
| 81 | Database migrations | applies | server/chat.ts adds an independent table and indexes idempotently at startup. | application |
| 82 | Schema versioning | applies | events.ts requires version 1. | application |
| 83 | Disaster recovery | partial | README includes owner recovery. Gap: host restore drill. | |
| 84 | Backups | partial | README covers offline backup. Gap: host backup schedule. | |
| 85 | Failover | n/a | Single host. | |
| 86 | Multi-region deployment | n/a | Self-hosted. | |
| 87 | Chaos engineering | partial | Simulated connection loss in office.spec.ts. Gap: actual network cuts. | application |
| 88 | Cost optimization | n/a | No paid services in demo. | |
| 89 | Cold starts | partial | Lazy import tested in office.spec.ts. Gap: real network timings. | application |
| 90 | Serverless limits | n/a | No serverless runtime. | |
| 91 | Latency | partial | Frame interval measured above. Gap: server read latency. | |
| 92 | Throughput | partial | Rendering measurement above. Gap: ingestion load test. | |
| 93 | P99 latency | not-now | Await API workload. | |
| 94 | Tail latency | not-now | Measure with server storage. | |
| 95 | Network partitions | partial | collector/test_collector.py replays to a local HTTPS receiver. Gap: live firewall test. | application |
| 96 | Clock skew | partial | events.ts rejects future freshness. Gap: server time comparison. | |
| 97 | DNS | not-now | No service hostname until proxy setup. | |
| 98 | TCP vs UDP | applies | README specifies TCP and HTTPS for the reverse proxy. | |
| 99 | HTTP/2 and HTTP/3 | not-now | Verify SSE through proxy at deployment. | |
| 100 | gRPC | n/a | JSON events only. | |
| 101 | Webhooks | n/a | Local simulator uses no third-party hooks. | |
| 102 | API versioning | applies | EVENTS.md specifies v1 and the matching HTTP routes. | application |
| 103 | Semantic versioning | applies | VERSION and scripts/version.mjs. | application |
| 104 | Infrastructure as Code | applies | docker-compose.yml and .env.example. | application |
| 105 | Terraform | n/a | No cloud resources. | |
| 106 | Helm charts | n/a | No Kubernetes. | |
| 107 | Build caching | applies | checks.yml caches npm downloads. Dockerfile shares one locked BuildKit npm cache across dependency stages. | application |
| 108 | Dependency hell | applies | npm ci uses package-lock.json. | application |
| 109 | Production incidents | not-now | No production until authenticated release. | |
| 110 | On-call | not-now | Review with operator at deployment. | |
| 111 | Postmortems | not-now | Define with incident runbooks. | |
