# 05 — Security, privacy and threat model

## Assets and boundaries

Private file bytes, metadata, login credentials, session tokens, share tokens, Azure identity and local backups are sensitive. Assume malicious internet clients, accidental owner errors, stolen sessions, untrusted uploaded files, API misuse and VM/storage compromise. One owner means no signup, not no authorization. Client -> proxy -> API -> DB/storage are separate trust boundaries. Cloud encryption at rest is not end-to-end encryption; the server can read normal files.

| Threat | Control | Verification |
|---|---|---|
| Brute force | Argon2id (benchmark memory/time, start OWASP baseline 19 MiB/2 iterations/1 lane), per-IP and account rate limits, generic errors | repeated attempts -> 429 without leaking account |
| Session theft/fixation | 32 random bytes, store hash, rotate on login/password change, secure HttpOnly SameSite=Lax cookie, absolute 7 days / idle 24 h, revocation | old cookie fails, logout invalidates |
| CSRF | exact Origin check + per-session CSRF token on mutations; no cross-origin credentialed API | hostile Origin rejected |
| IDOR | owner-scoped queries and ancestor validation for every node/version/chunk/share | wrong IDs return 404, no metadata leak |
| Path traversal | generated object keys, validate display names, never join paths from URL or names; local path root confinement and no symlink following | ../, encoded traversal, symlink tests |
| XSS/active file | React escaping, strict CSP, nosniff, attachment by default, no inline SVG/HTML/office, safe plain text; PDF.js hardened/no eval and isolate if feasible | malicious filenames and HTML served inert |
| Upload DoS / cost abuse | atomic quota, size/rate/concurrency caps, bounded body, timeouts, no public upload initially | oversize and concurrent reservation tests |
| Share leak | >=128-bit random token (recommend 32 bytes), hashed at rest, explicit expiry default 24h, revoke, optional Argon2id password, per-link rate limits | expired/revoked fail incl. Range, no raw tokens in logs |
| Storage secret theft | system-assigned managed identity, minimal scoped RBAC, disallow public Blob access and Shared Key where compatible, no credentials in repo or UI | anonymous direct request fails |
| Data loss | immutable objects, trash, verified off-Azure export, tested restore, bounded retention | delete and recreate VM in test plan |
| Supply chain | pinned versions/CI action SHAs, dependency audits, reproducible binary checksums, no untrusted install scripts | CI scans and release review |
| Malicious or corrupted files | MIME sniff for preview, allowlist, checksums, quarantine suspicious/public uploads later | mismatched types not inline; corruption fails verify |

## Authentication details

Bootstrap owner via local admin CLI reading password securely; enforce long passphrase (e.g. minimum 12 characters) and reasonable maximum input length. Use cryptographic random session ID and DB hash. Cookie name `__Host-aether_session`, Secure, HttpOnly, SameSite=Lax, Path=/, no Domain. Rotate on privilege/session change. Session list with revoke-all; never use query-string auth for normal owner routes. Login and logout use Origin checks; mutations require CSRF token. Lockout rate limits with bounded memory and durable/account controls as appropriate, not indefinite lockout. Add passkeys or TOTP only after core auth review; recovery via operator CLI over restricted SSH, not email reset service. Enable MFA for Azure owner account. Avoid inventing cryptographic algorithms.

## Azure access and server hardening

Ubuntu LTS with security updates, SSH key only, disable password and root login; NSG port 22 only owner IP (or approved private management path), 80/443 only if public web is intended. Do not open SMB 445, DB, debug or API port externally. API binds loopback; Caddy reverse proxy with TLS. Unprivileged service account, systemd ProtectSystem/NoNewPrivileges/PrivateTmp and explicit writable paths (test managed identity endpoint access). Root-owned config mode 0600 where secret-bearing. Managed identity avoids storage keys: Blob Data Contributor scoped to container; Azure Files OAuth backup-intent role scoped to dedicated share and acknowledges ACL bypass. Do not reuse a shared account containing unrelated personal data. Storage firewall restrict network when validated (service endpoint or approved network path), no automatic paid private endpoint. If public storage endpoint is needed, it still must require authorization. Disable anonymous access and verify both control/data planes. No credentials, SAS, file contents or full paths in logs.

## Preview and share policy

Serve `Cache-Control: private, no-store` for private metadata/content and share pages; public share pages `Referrer-Policy: no-referrer`, no third-party scripts, no indexing, CSP. Use HTTPS only. Caddy access logs must omit/redact share token URLs and query strings; application audit logs use safe IDs. Recipient links are bearer secrets; revocation blocks future requests but cannot recall downloaded copies or interrupt all existing in-flight transfers. Public shares default off until tests pass. File-level read only, pinned to immutable version; disabled on trash. No directory shares or anonymous upload MVP. Never send storage SAS directly for public share until revocation semantics explicitly documented.

## Privacy and incident response

Collect no analytics by default. Audit login/logout, upload/purge, share create/revoke and config changes; retention 30 days or capped log budget. Avoid sensitive filenames in audit records; allow owner export. Backup encrypted with age or other established tool on trusted local disk, recovery key stored separately; never commit archive or keys. Azure disk/blob encryption and HTTPS are baseline, not zero knowledge. On incident: disable sharing, isolate VM/NSG, revoke sessions and managed identity access as needed, preserve redacted evidence, restore known-good system, rotate affected credentials, review storage and cost. Do not delete evidence blindly. For account loss, use off-Azure backup. If relying on Blob soft delete, retained data may still be billed and deletion is not instantaneous. Do not advertise compliance certification.
