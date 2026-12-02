# 02 — System architecture and technical choices

## Deployment model

```mermaid
flowchart LR
  U[Browser / PWA] -->|HTTPS| C[Caddy]
  C -->|Static SPA| W[React assets]
  C -->|/api/v1| G[Go modular monolith]
  G --> S[(SQLite metadata on persistent OS disk)]
  G --> A[Storage adapter]
  A --> F[Azure Files OR Azure Blob OR local disk]
  G --> J[Bounded maintenance worker]
  G --> L[Redacted rotating logs]
  O[Owner local machine] -->|Export via authenticated CLI/API| G
```

The API is the trust boundary. Clients never receive storage account keys or filesystem paths. Static frontend and API share an origin. File names and hierarchy are metadata, not cloud object names. One service and one SQLite writer are enough for single-owner scale. Separate web serving, policy, persistence and storage interfaces in code, not microservices.

## Technology choices

| Layer | Selection | Reason / alternative |
|---|---|---|
| Frontend | React, TypeScript, Vite | Static output, no SSR memory overhead; Svelte is a reasonable alternative |
| UI | Tailwind CSS, Radix primitives, Lucide, CSS tokens | Accessible primitives; consistent custom components rather than stock dashboard look |
| Routing / server cache | React Router, TanStack Query | URL navigation, invalidation and retries; transfer queue lives in app context, not query cache |
| API | Go stable release, net/http + chi | Small binary, bounded streaming, straightforward deployment; no Node server |
| Persistence | SQLite + WAL, modernc.org/sqlite or reviewed CGO driver, SQL migrations | One database file, low overhead, FTS5 if selected build supports it; PostgreSQL later for multiuser |
| Storage | Azure Go SDK azblob / azfile, local adapter | Cloud file bytes independent of metadata; SDK retries and auth |
| Auth | Argon2id via Go x/crypto, server-side random opaque sessions | No browser JWT/localStorage, no custom cryptography; owner CLI bootstrap |
| Preview | PDF.js lazy load, browser images/audio/video, text rendered as text | No server render/transcode; restrict formats and limits |
| Reverse proxy | Caddy | HTTPS, compression of text assets only, request routing |
| Runtime | Ubuntu LTS; systemd, unprivileged user | Low RAM footprint; native deployment; Docker Compose optional locally |
| Dev & CI | Git, GitHub Actions, Go tests, Vitest, Playwright, axe | Build on runner/laptop; no compiler on production VM |
| IaC | Azure Bicep + cloud-init after manual smoke test | Reproducibility and cost review using what-if |

Use current stable releases at implementation time, pin exact versions, checksums and CI action SHAs. Maintain lockfiles and update deliberately. Do not assume all SDK features are available on the student subscription; run capability spike. Prefer amd64 B2ats v2 if eligible, ARM B2pts v2 otherwise; build corresponding binary and test architecture.

## Storage strategy: choose one production backend

A. **Azure Files** (preferred capacity path if confirmed): general-purpose v2, standard LRS, eligible classic PAYG tier, one private share. Advertised 100 GB free capacity but writes/other meters can cost credit; app quota initially 80 GB (decimal) subject to confirmed entitlement. Use FileREST via Go SDK over HTTPS. Prototype token auth with explicit backup intent and share-scoped privileged data contributor (bypasses file ACLs; application enforces authorization). If unsupported, choose Blob instead of silently using account keys. Use CreateFile and bounded UploadRange writes; unique staging key, declared size, no visibility until all ranges verified. Count allocated logical size even during uploads. Finalization can use the same immutable key (no expensive copy/rename needed).

B. **Azure Blob** (fallback or simple object-storage learning path): GPv2 Hot LRS private container; 3.5 GB app quota if 5 GB entitlement confirmed. Use PutBlock and CommitBlockList, deterministic block IDs, immutable object keys, stream downloads. Optional direct-to-Blob upload/download only after security and quota spike; SAS cannot enforce total upload size by itself, so proxy by default. Use container-scoped managed identity permissions. Never issue broad account SAS.

C. **Local managed data disk** (fallback): if eligible P6 64 GB disk exists, mount by UUID at `/srv/aether/objects`, use a separate filesystem and quotas, require successful mount before service starts (never accidentally write to OS root). E.g. 45 GB app quota after checking usable disk/backup overhead. Use temp file then atomic rename, fsync and checksum. Local storage is VM-attached, not an independent backup. A dev adapter uses a temporary directory.

Never pool quotas automatically. Add adapters only when needed; support migration offline with manifest, verification, maintenance mode, backend switch and retained source until backup checks pass. Avoid storing mutable database on network share. Azure Files requires real-cloud integration tests; Azurite supports Blob but not Azure Files. Adapter contract tests must run against each selected backend.

## Interfaces (conceptual Go)

```go
type Store interface {
    Begin(ctx context.Context, key string, size int64) error
    WriteChunk(ctx context.Context, key string, offset int64, body io.Reader, n int64) error
    Finalize(ctx context.Context, key string, chunks []Chunk) (ObjectInfo, error)
    Stat(ctx context.Context, key string) (ObjectInfo, error)
    OpenRange(ctx context.Context, key string, offset, length int64) (io.ReadCloser, error)
    Delete(ctx context.Context, key string) error // missing is success
    Abort(ctx context.Context, key string) error
}
```

Contract: keys are random server-generated, chunks fixed-size except last, idempotent retries, no unbounded reads, published bytes immutable, explicit handling of provider timeouts and partial failures. `Finalize` verifies size and expected completed ranges; server-side checksum can be computed via streaming read (budget this extra I/O), never infer integrity from Azure ETag. Zero-byte object special case. One bounded job worker handles cleanup, checksum jobs and expiry; persistent jobs table with retries, leases and dead-letter status.

## Repository layout

```
aether-drive/
  web/src/{app,features,components,styles,lib}/
  web/e2e/
  server/cmd/{aether,admin}/
  server/internal/{auth,drive,uploads,shares,quota,store,db,jobs,httpapi}/
  server/internal/store/{local,blob,azurefiles}/
  server/migrations/
  infra/{main.bicep,parameters.example.json,cloud-init.yaml,Caddyfile,aether.service}/
  scripts/{backup,restore,smoke}/
  docs/{adr,api,runbooks}/
  .github/workflows/
  .env.example
```

## Resource envelope and fault model

Candidate 1 GiB VM: OS + proxy + API + filesystem cache, no large services. Start API `GOMEMLIMIT=256MiB` (soft target), service memory cap only after measurement; max 2 active transfers globally, chunks 4 MiB, metadata page 100, uploads up to 250 MB initially. Transfer rates depend on link/provider. Offload builds. Bound logs (e.g. 50 MB), SQLite size and temp storage. Do not buffer archives; export file-by-file. Single point of failure is accepted; recovery from independently saved backup required. No load balancer or high availability. A failed cloud request must not mark a file available; retry with backoff and reconcile. Store external bytes independently of deployment binaries.
