# 03 — Data model, API and workflows

## SQLite data model

Use foreign keys ON, WAL, busy timeout, migration version tracking, parameterized SQL and short write transactions. IDs are server-generated random UUIDs. Timestamps UTC; sizes integer bytes. Root folder is a fixed per-owner row. Never expose cloud object keys in public API.

| Table | Key fields / constraints |
|---|---|
| users | id, email UNIQUE, password_hash, created_at, disabled_at; only one owner initially |
| sessions | id_hash UNIQUE, user_id FK, expires_at, last_seen_at, revoked_at |
| nodes | id, owner_id, parent_id, kind FILE/FOLDER, name, normalized_name, current_version_id nullable, created_at, updated_at, trashed_at, original_parent_id, revision |
| versions | id, node_id, object_key UNIQUE, provider, size_bytes, sha256 nullable until verified, media_type, state, created_at |
| uploads | id, owner_id, parent_id, proposed_name, object_key UNIQUE, total_bytes, chunk_size, state, expires_at, reserved_bytes, idempotency_key |
| upload_chunks | upload_id, idx, offset, length, digest, status; PK(upload_id,idx) |
| shares | id, node_id, pinned_version_id, token_hash UNIQUE, expires_at, revoked_at, password_hash optional, last_access_at |
| favorites | user_id,node_id composite PK |
| tags / node_tags | tag id, owner, name, normalized name; mapping unique |
| jobs | id, kind, payload, dedupe_key, state, attempts, next_run_at, lease_until, last_error |
| audit_events | id, actor_id nullable, action, node_id nullable, safe_details, occurred_at |
| quota | owner_id, hard_limit_bytes, used_bytes, reserved_bytes; derived/reconciled against objects |

Index `(owner_id,parent_id,normalized_name)` with unique partial index for nontrashed siblings, `(owner_id,parent_id,updated_at,id)` for folder listing, `(owner_id,trashed_at)`, job state/time, session expiry, and share token hash. Enforce same owner for parent/child and version via application plus composite constraints where possible. Reject slash, NUL, control characters, reserved names and `.`/`..`; trim policy, Unicode NFC + casefold for collision detection, preserve display name. Cap names at 200 UTF-8 bytes and folder depth at 32. Case-insensitive unique names. Check cycles using recursive CTE under transaction. Trashed ancestor makes descendants inaccessible; restore root of trashed subtree only, with collision resolution. Prevent operations on descendants of trashed folders. Use recursive checks or a materialized ancestor approach only if profiling requires it.

Search: start with escaped LIKE on normalized file names within owner scope; FTS5 on names/tags when available, update transactionally. No content indexing in MVP. Return stable cursor ordered by selected sort key and ID; allowlist sort and filters. Cursor opaque and bound to query; not authority.

## REST API contract

JSON under `/api/v1`; content routes stream bytes. Cookie session + CSRF for mutations, no CORS for app origin. Success returns data or 204; error `{ "error": { "code": "quota_exceeded", "message": "Not enough space", "requestId": "..." } }`. Status 400 invalid, 401 auth, 403 CSRF, 404 missing/unauthorized object, 409 conflict, 412 revision mismatch, 413 size limit, 416 range invalid, 429 throttled, 503 provider unavailable. No internals in errors.

| Method and route | Behavior |
|---|---|
| POST /auth/login, /auth/logout | Rotate/revoke cookie; login throttled |
| GET /me, /quota | Owner details and physical usage buckets |
| GET /nodes?parent=&cursor=&sort=&limit= | List active children and next cursor; max 100 |
| POST /folders | `{parentId,name}` |
| GET /nodes/{id} | Metadata, permissions, revision, current version info |
| PATCH /nodes/{id} | Rename/move; `If-Match` revision required |
| POST /nodes/{id}/trash | Logical removal, revoke links or make invalid |
| GET /trash | Top-level trash roots; retention info |
| POST /nodes/{id}/restore | `{parentId?,name?}`; conflict returns 409 |
| DELETE /nodes/{id}?permanent=true | Queue purge after explicit owner confirmation; only trashed items |
| POST /uploads | `{parentId,name,size,mediaType?,onConflict}`; idempotency key; returns ID and chunk size |
| PUT /uploads/{id}/chunks/{index} | Exact expected byte range, Content-Length and digest; idempotent |
| GET /uploads/{id} | Received chunks, expiresAt and state |
| POST /uploads/{id}/complete | Validate ranges, finalize, publish or return 202 if queued |
| DELETE /uploads/{id} | Cancel and schedule cleanup |
| GET /nodes/{id}/download | Authenticated attachment; single Range and conditional GET |
| GET /nodes/{id}/preview | Allowlisted inline format, no unsafe active content |
| GET /search?q=&type=&cursor= | Owner-only results |
| POST /nodes/{id}/favorite | Idempotent set/unset |
| POST /shares, GET /shares, DELETE /shares/{id} | Create/list/revoke, token shown on creation only |
| GET /public/share/{token} | Limited metadata or password prompt; no drive browse |
| POST /public/share/{token}/unlock | Throttled, short-lived scoped grant for password links |
| GET /public/share/{token}/download | Check expiry, revocation and grant on every request |
| GET /healthz, /readyz | Minimal health, no secret metadata; readiness bounded checks |

Later endpoints: version list/restore, tags, recents, operation status, export manifest. Generate OpenAPI 3.1 spec and contract tests; use one canonical error envelope. Batch operations P1 return per-item statuses; no misleading all-or-nothing promises.

## Upload transaction workflow

```mermaid
sequenceDiagram
  participant B as Browser
  participant API as Go API
  participant DB as SQLite
  participant S as Storage
  B->>API: Create upload (size, name, idempotency key)
  API->>DB: Check quota + reserve bytes atomically
  API->>S: Begin unique staging key
  API-->>B: Upload ID + chunk size
  loop 4 MiB chunks
    B->>API: Chunk index + bytes + digest
    API->>S: Idempotent write
    API->>DB: Record committed range
    API-->>B: Chunk acknowledged
  end
  B->>API: Complete
  API->>S: Finalize and verify size/ranges
  API->>DB: Publish node/version + convert reservation to used
  API-->>B: File ready
```

Reserve before writing using `BEGIN IMMEDIATE` or equivalent transaction semantics. Quota must include active, trash, historical, allocated pending uploads, pending-purge and backup objects if in the same account; separate external meter estimates. Per-upload lock (single API process), deterministic chunk IDs, verify actual bytes even if client lies, reject inconsistent repeat digest, cap total size and rate. Stream bounded chunks; verify hash before marking chunk accepted (4 MiB buffer maximum per active transfer or temp spool). If storage succeeds but DB fails, repeat same chunk safely. Finalize state is `pending -> uploading -> finalizing -> available` with `cancelled/failed` branches. No DB transaction spans network I/O. A DB publication transaction rechecks parent and name; conflict leaves staging object reserved until user resolves or cleanup. Idempotent completion returns same node. Recovery worker reconciles stale state and orphan keys; don't free reserved bytes until deletion confirmed or conservative expiry verified. Provider uncommitted block retention may outlast upload expiry; account for it conservatively. Never trust client checksum as sole verification for important exports.

Downloads: check ownership/ancestors and version state; support `HEAD`, single byte ranges and 206 with correct Content-Range; cap concurrent streams and total monthly transfer policy (estimate); never load entire file. Safe filename RFC 6266 encoding. Avoid content compression of already compressed formats. Preview may use browser range reads. Content disposition attachment by default, `nosniff`.

Trash: mark subtree root, preserve objects and quota, hide descendants; retention 7 days configurable. Purge job marks `purging`, deletes cloud objects idempotently, then releases capacity after confirmation and updates DB. Failed purge visible and retryable; cloud soft-delete may retain billable bytes beyond app purge. No claim of instantaneous provider erasure. Audit destructive actions without file contents or share tokens.

Versioning (P2): new immutable object, compare revision and quota, transactionally switch current version, retain capped previous versions. Sharing pins a particular version so replacement cannot silently change public content. Restoring old version can repoint without copying if retained. Reconcile crash windows by jobs rather than pretending SQL and cloud share a transaction.
