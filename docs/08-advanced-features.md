# 08 — Advanced features and product experiments

All ideas are optional after a stable core. Prioritize actual use and avoid adding paid services, background agents or heavy compute on a 1 GiB VM. Each experiment needs acceptance criteria, threat/cost review, and rollback.

## 1. Study and reading library (high personal utility)

Treat PDF files as documents, not a separate copy of bytes. Add `reading_state(user_id, node_id, page, total_pages, updated_at, revision)` and course collections. PDF.js viewer supports zoom, page jump, fit-width, bookmarks, optional manual notes and local reading history synchronized to API. No server OCR or render farm. Design quiet reading mode and mobile fullscreen. Optional OPDS catalog for compatible reading apps: authenticated catalog and scoped download tokens; Kindle Scribe stock firmware does not imply OPDS or custom sync support. Provide browser-friendly downloads and exports compatible with the device's actual supported methods; do not make jailbreaking a dependency. Avoid storing DRM-restricted books without rights. Acceptance: reopen same document at last page, export notes and download original PDF without duplication.

## 2. Version history and time machine

Immutable objects per revision; timeline panel with dates/sizes, download old version, restore as current with audit record. Default retain last 3 versions or 7 days, whichever policy is chosen and clearly displayed; never exceed quota. Shared links pin version. Account for each version and cloud retained bytes, no unbounded snapshots. Version restore can repoint atomically; old current retained as history. Acceptance: restore previous checksum, conflict handled, quota includes all retained data. No blanket promise of permanent recovery.

## 3. Smart organization without paid AI

Tags, collections, virtual saved searches, extension categories, duplicate suggestions based on size + SHA-256. Client-side extraction of small text PDFs optionally adds a limited index, user opt-in; content index may expose sensitive information, include export/deletion controls. Prefer deterministic metadata and SQLite FTS5. For duplicates, never deduplicate storage until reference-counting, atomicity and deletion safety are proven; suggestions only initially. No automatic file deletion. Acceptance: find a tagged document quickly and remove tag without modifying original.

## 4. Secure sharing and requests

Share links with password, expiry and revoke, optional download count with precise semantics (request versus complete download; prefer rate-limited events not false exact counts). Later folder links require snapshot membership policy, no traversal and explicit sharing disclosure. File requests use restricted upload token, per-link caps, quota reservation, quarantine/review, no public file listing and no open registration. Rate-limit by token and network, revoke immediately for future requests, monitor egress/ingress. Scanning costs CPU; reject risky public uploads or run reviewed scanner on separate approved resources. Acceptance: recipient cannot enumerate unrelated objects, oversize upload denied, expiry enforced, malware risk documented.

## 5. Encrypted vault (research feature, not MVP)

Client-side encryption offers different security than Azure encryption at rest. Use an established, reviewed protocol/library; never design custom encryption. Threat model includes compromised server delivering malicious JS, key loss, metadata leakage, chunk integrity, sharing and device recovery. A browser-only vault cannot fully protect against a malicious server that serves modified JS; evaluate trusted native client. Encrypt filenames and metadata where feasible, use authenticated chunk format with unique nonces, well-reviewed password KDF or device keys, recovery phrase workflow and explicit loss warning. No server previews/search for encrypted contents unless local decrypt. Never label service zero-knowledge until independent review and threat boundaries documented. Acceptance: key never uploaded, corrupted ciphertext rejected, recovery and loss behavior tested with dummy data.

## 6. Desktop sync / WebDAV (large project)

Prefer read-only API client first; then optional WebDAV behind scoped app password or token with revocation. Desktop sync uses change log monotonically increasing sequence, local SQLite index, tombstones, per-file revision, retry journal and hash verification; file system watcher is only signal, reconcile periodic scan. Conflict creates named copy instead of silent overwrite; distinguish deletion propagation from offline absence, detect rename by stable ID. Use selective sync and bandwidth limits; no symlink traversal. Start one-way sync/export before bidirectional. Avoid expensive polling and never expose database. Test disconnect, rename race, duplicate events, conflicting edits, clock skew, partial data and reconnect. PWA cannot promise continuous background sync of large files across browsers. Scope to one platform first.

## 7. Storage provider management and migration

A settings page shows backend, application quota, measured usage and cloud cost links; never display storage keys. Migration via maintenance mode, copy in bounded batches, checksum verify, compare manifest and only then atomically switch config/metadata. Keep source until independent backup, then explicitly delete after review. Optionally add S3-compatible or filesystem adapter later; no multi-cloud pooling initially. Free tier fragmentation, cross-region egress and partial failure are real tradeoffs. Acceptance: restore from provider-independent manifest on local disk and switch without losing hierarchy.

## 8. Photos and media

Timeline grouped by date, filter images, optional EXIF extraction client-side (privacy warning for GPS), small thumbnails lazy/on demand and capped cache; browser native formats only. Video/audio range streaming, no transcode, no auto-play. If browser can't decode, download. Avoid indexing every original image on the VM. Acceptance: gallery loads without fetching all full-resolution files, private URLs are not cached, unsupported formats clearly handled.

## 9. Operational quality of life

One-click metadata export (file-by-file CLI for bulk), storage cleanup recommendations, recent activity, session management, offline read-only shell, status diagnostics without secrets. Optional local notifications for quota and expiring shares; no push infrastructure initially. Support dark/light theme and accessible keyboard command palette. No auto-provisioning or hidden paid dependencies.

## Suggested prioritization after v1

Study library + version history first; sharing and safe storage migration next; photo gallery after measurement; file requests, encryption and full sync last. An advanced feature is not successful merely because it exists: it must have a good interaction design, failure handling, security tests and a documented operational cost.
