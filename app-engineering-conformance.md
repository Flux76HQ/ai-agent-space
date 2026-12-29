# AI Agent Space — engineering conformance

Local demo 0.0.2, 2026-12-29. This is the scope of the first visual review,
not a production readiness claim. Reassess server topics before deployment
and transport topics before connecting a real source.

## Performance and release gates

Target: at least 60 rendered frames/s at 1366×768, DPR 1 with 12 agents on a
hardware-accelerated laptop. Production build, headless Edge, Intel Iris Xe,
3 s warm-up and 12 s in the expanded scenario: 1,439 animation frames with
instanced WebGL draws (119.9/s; p95 interval 8.5 ms). These are submitted
frames, not a measurement of physical display refresh. Chromium SwiftShader
managed only about 3 fps on this host; use the list on software renderers.

The initial JS is about 104 kB gzip. The separately imported office is about
258 kB gzip and exceeds Vite's 500 kB uncompressed chunk warning threshold.
The phone test checks that the list skips it. Bundled assets are hashed;
application-data caching, CDN, WebP, search debounce and font preloads do
not apply to this local procedural scene. A loading message accompanies import.
Toolchain: [Node 24 LTS](https://nodejs.org/en/about/previous-releases),
[React 19](https://react.dev/versions), [Vite 8](https://vite.dev/releases)
and [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation).
Exact versions and dependency integrity are in `package-lock.json`.

Accepted external events: 0. No deployment or remote API exists, so latency
percentiles, throughput, availability, RPO/RTO, TLS and response-header
targets await the server review. This build is not eligible for deployment.

| # | Topic | Status | Evidence / reason | Control |
|--:|---|---|---|---|
| 1 | Rate limiting | not-now | No API until server stage. | |
| 2 | Caching | partial | Vite hashes build assets. Gap: server cache headers. | build |
| 3 | Load balancing | n/a | One local process. | |
| 4 | Reverse proxies | not-now | No authenticated origin until server stage. | |
| 5 | API gateways | n/a | No gateway tier. | |
| 6 | CI/CD | partial | Self-hosted Linux x64 checks in checks.yml. Gap: no deployment. | demo |
| 7 | Docker | not-now | Package the authenticated server, not the demo. | |
| 8 | Kubernetes | n/a | Single-host target. | |
| 9 | Service discovery | n/a | No cluster. | |
| 10 | Circuit breakers | not-now | Assess at collector stage. | |
| 11 | Timeouts | partial | playwright.config.ts bounds tests. Gap: transport timeouts. | demo |
| 12 | Retries | not-now | No delivery until collector stage. | |
| 13 | Exponential backoff | not-now | Collector transport pending. | |
| 14 | Idempotency | partial | events.test.ts checks sequence replay. Gap: durable event IDs. | demo |
| 15 | Message queues | not-now | Local spool belongs to collector. | |
| 16 | Pub/Sub | n/a | No broker. | |
| 17 | Event-driven architecture | applies | simulator.ts emits events through ingest. | demo |
| 18 | Distributed transactions | n/a | Read-only projection. | |
| 19 | Saga pattern | n/a | No multi-service mutation. | |
| 20 | Dead letter queues | not-now | Assess rejected events during collector work. | |
| 21 | Cron jobs | partial | Job fixtures in simulator.ts. Gap: no live schedule reads. | demo |
| 22 | WebSockets | n/a | Browser transport will be SSE. | |
| 23 | Long polling | n/a | No command channel. | |
| 24 | Server-Sent Events | not-now | Requires authenticated server. | |
| 25 | Database indexing | not-now | No SQLite until server stage. | |
| 26 | Query optimization | not-now | No queries before server. | |
| 27 | N+1 queries | not-now | Review snapshot loading with server. | |
| 28 | Connection pooling | n/a | No network database. | |
| 29 | Read replicas | n/a | Single local store planned. | |
| 30 | Sharding | n/a | One installation. | |
| 31 | Partitioning | n/a | Bounded history rather than partitions. | |
| 32 | Replication | n/a | No shared database. | |
| 33 | Leader election | n/a | No cluster. | |
| 34 | CAP theorem | n/a | No replicated database. | |
| 35 | Eventual consistency | partial | events.ts expires observations. Gap: reconnect reconciliation. | demo |
| 36 | Optimistic locking | n/a | No concurrent editing. | |
| 37 | Pessimistic locking | n/a | No user writes. | |
| 38 | Distributed locks | n/a | One writer planned. | |
| 39 | Race conditions | partial | events.ts ignores superseded sequences. Gap: concurrent HTTP delivery. | demo |
| 40 | Deadlocks | n/a | No locks in the browser. | |
| 41 | Memory leaks | partial | Screens.tsx disposes replaced textures. Gap: long soak test. | |
| 42 | Garbage collection | applies | events.ts retains eight transitions per agent. | |
| 43 | Thread safety | n/a | Single JS event loop. | |
| 44 | Backpressure | not-now | Collector and streaming server pending. | |
| 45 | Autoscaling | n/a | Fixed host. | |
| 46 | Horizontal scaling | n/a | Single instance. | |
| 47 | Vertical scaling | not-now | Assess server resource use after packaging. | |
| 48 | CDN | n/a | All assets local. | demo |
| 49 | Edge caching | n/a | No edge service. | |
| 50 | Cache invalidation | applies | npm run build includes content hashes. | build |
| 51 | Feature flags | n/a | No production rollout in this stage. | |
| 52 | Blue-green deployment | n/a | No parallel environments. | |
| 53 | Canary releases | n/a | Local review only. | |
| 54 | Rolling deployments | n/a | Single host. | |
| 55 | Rollbacks | not-now | Review with image publication. | |
| 56 | Health checks | partial | README describes loopback GET. Gap: no server probe. | demo |
| 57 | Liveness and readiness probes | not-now | Require a container. | |
| 58 | Monitoring | partial | events.ts distinguishes stale data. Gap: no service metrics. | demo |
| 59 | Logging | not-now | Assess server log policy before deployment. | |
| 60 | Distributed tracing | n/a | One browser process. | |
| 61 | Metrics | partial | Frame sample above. Gap: no server counters. | |
| 62 | Alerts | partial | main.tsx shows lost connection. Gap: no host alerts. | demo |
| 63 | SLOs | not-now | No running service before deployment. | |
| 64 | SLIs | not-now | Set with server monitoring. | |
| 65 | Error budgets | not-now | Await availability objective. | |
| 66 | Observability | partial | events.test.ts checks stale state. Gap: real heartbeat. | demo |
| 67 | Secrets management | partial | .gitignore excludes env files. Gap: no collector token yet. | |
| 68 | IAM | not-now | Login required before server deployment. | |
| 69 | OAuth | not-now | Authentik OIDC in server stage. | |
| 70 | JWT rotation | not-now | Review OIDC key refresh with login. | |
| 71 | TLS | not-now | Loopback only until reverse proxy. | |
| 72 | Encryption at rest | not-now | No persisted user data yet. | |
| 73 | Encryption in transit | not-now | No external traffic until server. | |
| 74 | WAF | not-now | Review proxy policy before deployment. | |
| 75 | DDoS protection | not-now | Review exposure with proxy. | |
| 76 | CORS | not-now | Set with API origin. | |
| 77 | CSRF | not-now | No sessions before login. | |
| 78 | SQL injection | not-now | Verify parameter binding at SQLite stage. | |
| 79 | XSS | partial | main.tsx uses React text; Screens.tsx uses fillText. Gap: hosted CSP. | |
| 80 | SSRF | n/a | Demo cannot fetch external input URLs. | |
| 81 | Database migrations | not-now | SQLite pending. | |
| 82 | Schema versioning | applies | events.ts requires version 1. | demo |
| 83 | Disaster recovery | not-now | Assess before persistent storage. | |
| 84 | Backups | not-now | Simulator resets on reload. Revisit with SQLite. | |
| 85 | Failover | n/a | Single host. | |
| 86 | Multi-region deployment | n/a | Self-hosted. | |
| 87 | Chaos engineering | partial | Simulated connection loss in office.spec.ts. Gap: actual network cuts. | demo |
| 88 | Cost optimization | n/a | No paid services in demo. | |
| 89 | Cold starts | partial | Lazy import tested in office.spec.ts. Gap: real network timings. | demo |
| 90 | Serverless limits | n/a | No serverless runtime. | |
| 91 | Latency | partial | Frame interval measured above. Gap: server read latency. | |
| 92 | Throughput | partial | Rendering measurement above. Gap: ingestion load test. | |
| 93 | P99 latency | not-now | Await API workload. | |
| 94 | Tail latency | not-now | Measure with server storage. | |
| 95 | Network partitions | partial | Outage scenario in simulator.ts. Gap: real transport replay. | demo |
| 96 | Clock skew | partial | events.ts rejects future freshness. Gap: server time comparison. | |
| 97 | DNS | not-now | No service hostname until proxy setup. | |
| 98 | TCP vs UDP | not-now | Decide transport settings with server. | |
| 99 | HTTP/2 and HTTP/3 | not-now | Verify SSE through proxy at deployment. | |
| 100 | gRPC | n/a | JSON events only. | |
| 101 | Webhooks | n/a | Local simulator uses no third-party hooks. | |
| 102 | API versioning | partial | EVENTS.md specifies v1. Gap: no HTTP routes. | demo |
| 103 | Semantic versioning | applies | VERSION and scripts/version.mjs. | demo |
| 104 | Infrastructure as Code | not-now | Compose at server stage. | |
| 105 | Terraform | n/a | No cloud resources. | |
| 106 | Helm charts | n/a | No Kubernetes. | |
| 107 | Build caching | applies | checks.yml caches npm downloads. | demo |
| 108 | Dependency hell | applies | npm ci uses package-lock.json. | demo |
| 109 | Production incidents | not-now | No production until authenticated release. | |
| 110 | On-call | not-now | Review with operator at deployment. | |
| 111 | Postmortems | not-now | Define with incident runbooks. | |
