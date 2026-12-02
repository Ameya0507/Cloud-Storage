# 01 — Product requirements

## Objective and constraints

Build a drive that feels fast, quiet and trustworthy: upload notes, PDFs, photos and other files, browse them anywhere, locate them quickly, share selectively, recover accidental deletions and export all data. The core is one owner using a phone and desktop; public registration, collaboration and business use are explicitly out of scope. Keep the cloud project educational/noncommercial in accordance with the student offer. Do not store the only copy of important files here.

Success targets: upload a 100 MB PDF on a typical home connection without loading its full content into server RAM; reliably preserve the exact bytes; browse 10,000 metadata entries with paginated queries; recover a file from trash; export and restore the system; pass permission and failure tests. Performance goals (to measure on actual VM): p95 cached folder metadata <300 ms server time for 100 items, <350 MB API RSS under two transfers, initial UI JS budget 250 KB gzip excluding lazy-loaded preview modules, and <2.5 s LCP on a representative mobile connection. No SLA.

## Personas and jobs

- Owner: organize coursework, photos and personal documents; upload from mobile; find a file immediately; see available storage; export or delete files.
- Recipient (later): open an explicitly shared file without creating an account; see only permitted content until expiration.
- Operator (same owner): manage updates, monitor spending, restore data and move to a different host.

## Scope and priorities

| ID | Feature | Priority | Acceptance condition |
|---|---|---|---|
| F01 | Single owner login/logout | P0 | No registration; protected routes and APIs reject unauthenticated requests |
| F02 | Files and folders | P0 | Create, rename, move and navigate; prevent cycles and duplicate sibling names |
| F03 | Upload files | P0 | Drag/drop and picker; bounded streaming/chunks, progress, cancel, retry, conflict prompt |
| F04 | Download | P0 | Exact original bytes, correct attachment name, range requests for supported previews |
| F05 | Search | P0 | Search names, extensions and tags (tags P1); results scoped to visible files |
| F06 | Trash | P0 | Restore to original folder or choose new one; permanent delete confirmation; scheduled purge |
| F07 | Storage dashboard | P0 | Live, trashed, reserved and pending-purge bytes; quota warning and rejection |
| F08 | Responsive UI | P0 | Desktop list/grid, mobile list, keyboard focus, empty/loading/error states |
| F09 | Export & restore | P0 | Download metadata manifest + objects to trusted local disk and verify checksums |
| F10 | PDF/image/text preview | P1 | Lazy PDF viewer, safe media rendering, unsupported format fallback |
| F11 | Favorites, recents, tags | P1 | Personal organization, no duplicate file bytes |
| F12 | Private sharing | P1 | Expiring token, revoke, optional password and access logs; read-only file sharing first |
| F13 | Installable PWA | P1 | Home screen installation where supported; offline shell only, no private cache by default |
| F14 | Version history | P2 | Immutable prior versions with bounded retention and quota accounting |
| F15 | Resumable upload | P0 for network retries within session; P2 for cross-reload recovery | Resume from validated offsets; after reload requires file reselection unless safe persistence is supported |
| F16 | Study library | P2 | PDF collections, tags, reading progress and device-friendly downloads |
| F17 | Duplicate detection | P2 | Hash-based suggestions; never delete originals silently |
| F18 | File requests | P3 | Restricted upload-only link, quota reservation, review/quarantine; abuse protection |
| F19 | Client-side encrypted vault | P3 | Independently reviewed protocol; keys never sent to server; explicit loss warnings |
| F20 | Sync/WebDAV/desktop client | P3 | Change feed, conflict handling, scoped tokens and no silent data loss |

P0 = release blocker. P1 = polished v1. P2 = after operational stability. P3 = research/optional. Tags and favorites may share metadata screens. No automatic image recognition, OCR service, multiuser editing, office editing, media transcoding, or paid AI in first release.

## Core journeys

1. First run: operator creates owner account locally via CLI; browser opens login; successful sign-in shows empty Files with a primary Upload action and a subtle quota indicator.
2. Upload: select or drop files; confirm collisions (keep both, replace only when versioning is enabled, or skip); reserve capacity; show per-file progress; navigate away without stopping active transfers within the SPA; announce completion and show item.
3. Organize: multi-select and move using folder picker; rename inline or via dialog; preserve content identifier, change metadata only; use explicit undo where reversible.
4. Find: global search with keyboard shortcut, chips for type/date, clear filters; open preview or containing folder.
5. Recover: trash item, undo toast, browse Trash, restore; if target parent is missing prompt for destination. Purge explicitly or after retention.
6. Share: choose read-only file, expiry and optional password; show a copyable URL once, list and revoke links; recipient sees file name, size and download button, no drive navigation.
7. Operate: dashboard shows internal usage estimate and external billing link; backup now via CLI, verify archive locally, test recovery.

## Nonfunctional and release constraints

Privacy by default, TLS, no telemetry by default, no arbitrary HTML preview. Fully usable at 360 px and with keyboard. WCAG 2.2 AA is a target, not certified compliance. All user-visible failures offer recovery; avoid destructive shortcuts. The owner can export independently of Azure and recreate metadata on another VM. Quota and expiry are visible, and expensive actions cannot silently provision new resources.
