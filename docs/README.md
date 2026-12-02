# Aether Drive — engineering blueprint

**Version:** 0.1 · 2 December 2026 · proposed, not deployed

A single-owner, mobile-friendly personal cloud drive built from scratch as an educational software project. The name is provisional. Target: one small Azure Linux VM, a portable file-storage interface, private storage, and a polished web experience. Start local; deploy only after confirming actual student benefits. This package is a planning baseline, not application source code.

## Read in order

| File | Purpose |
|---|---|
| [01-product.md](01-product.md) | Vision, user stories, feature scope and acceptance criteria |
| [02-architecture.md](02-architecture.md) | Stack, components, storage architecture, repository and decisions |
| [03-data-and-api.md](03-data-and-api.md) | Database, endpoints, lifecycle, concurrency and consistency |
| [04-ui-ux.md](04-ui-ux.md) | Original UI requirements and interaction states |
| [frontend-ui-spec.md](frontend-ui-spec.md) | The Index, the current frontend design and implementation specification |
| [05-security.md](05-security.md) | Threat model, authorization, encryption and privacy |
| [06-azure-deployment.md](06-azure-deployment.md) | Verified offer details, provisioning, cost controls and operations |
| [07-roadmap-and-tests.md](07-roadmap-and-tests.md) | Implementation order, test matrix, release gates and portfolio deliverables |
| [08-advanced-features.md](08-advanced-features.md) | Advanced features and engineering tradeoffs |
| [09-sources-and-decisions.md](09-sources-and-decisions.md) | Official references, assumptions, ADRs and open questions |

## First decision gate

Check the subscription's actual free-service meters, eligible region/SKU, expiry, disk and network costs. If the listed 100 GB Azure Files allowance is present, build that adapter after the local prototype; otherwise start with Hot LRS Blob Storage (5 GB advertised allowance) and an app quota of 3.5 GB. An eligible dedicated managed disk is another possible bulk backend; do not automatically combine capacities or presume eligibility. Use only one production backend at first. Retain an off-Azure backup. No paid infrastructure should be deployed without deliberate approval.

## Proposed build

React + TypeScript + Vite, Go HTTP API, SQLite in WAL mode, Caddy HTTPS reverse proxy, Ubuntu LTS, GitHub Actions, and Azure Files/Blob via Go SDKs. Build frontend and backend off the VM. Avoid Kubernetes, Redis, managed databases, video transcoding and server-side AI on a 1 GiB VM. Use exact dependency versions and lockfiles once implementation starts.

## What is not verified

No access to your Azure subscription or local environment was used. Actual eligibility, allowed regions, prices, quota and domain ownership must be verified. The project is not a production-grade backup service, a permanent free storage entitlement or a zero-knowledge cloud. The plans below set targets, not measured performance. Educational/noncommercial use is assumed.
