# 09 — Sources, architecture decisions and questions

## Official Azure research (checked 2 December 2026)

- [Azure for Students India](https://azure.microsoft.com/en-in/free/students/): $100 credit, eligibility, selected 12-month services, VM allowance.
- [Azure free services India](https://azure.microsoft.com/en-in/pricing/free-services/): public catalog lists Azure Files 100 GB and 2 million read/list/other operations, Blob 5 GB Hot LRS with transaction limits, P6 disks, bandwidth. Confirm each meter in student subscription; these listings alone are not an account-specific entitlement.
- [Azure for Students program terms overview](https://learn.microsoft.com/en-us/azure/education-hub/azure-dev-tools-teaching/azure-students-program): educational/noncommercial usage, annual renewal eligibility.
- [Student subscription disabled](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/azurestudents-subscription-disabled): credit exhaustion and account reactivation.
- [Azure spending limit](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/spending-limit): limits on credit subscriptions.
- [AMD Basv2 VM sizes](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/basv2-series) and [Arm Bpsv2 VM sizes](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/bpsv2-series): 1 GiB RAM B2ats/B2pts sizes.
- [Public IP pricing](https://azure.microsoft.com/en-us/pricing/details/ip-addresses/), [Bandwidth pricing](https://azure.microsoft.com/en-in/pricing/details/bandwidth/), [Blob pricing](https://azure.microsoft.com/en-us/pricing/details/storage/blobs/), [Azure Files billing](https://learn.microsoft.com/en-us/azure/storage/files/understanding-billing): independent billable meters and tier behavior.
- [Azure Files OAuth over REST](https://learn.microsoft.com/en-us/azure/storage/files/authorize-oauth-rest): backup-intent privileged access and scoped role; validate SDK support before use.
- [Azure Storage security](https://learn.microsoft.com/en-us/azure/storage/common/secure-storage): Entra identity, scoped RBAC, SAS cautions.
- [SAS overview](https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview): delegation SAS for limited access; no application-level quota enforcement by SAS.
- [Blob soft delete](https://learn.microsoft.com/en-us/azure/storage/blobs/soft-delete-blob-overview): retained data billed; recovery limitations.

## Engineering implementation references (documentation entry points; verify versions during build)

- [Go documentation](https://go.dev/doc/), [React](https://react.dev/), [Vite](https://vite.dev/), [SQLite WAL](https://sqlite.org/wal.html), [Caddy](https://caddyserver.com/docs/), [Azure Go SDK](https://learn.microsoft.com/en-us/azure/developer/go/), [PDF.js](https://mozilla.github.io/pdf.js/), [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/), [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Bicep](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview).

## Proposed architecture decision records (ADRs)

| ID | Decision | Alternatives rejected/deferred | Revisit when |
|---|---|---|---|
| ADR-01 | Modular monolith Go + static React | Next.js SSR, microservices, AKS | VM resources or real multiuser needs change |
| ADR-02 | SQLite local metadata WAL | managed SQL, Cosmos DB, network DB file | multiple writers/instances or scale benchmark fails |
| ADR-03 | Storage interface + one selected provider | pooling all quotas, hardcoded filesystem, both cloud adapters at once | verified allowance or migration requirement |
| ADR-04 | Azure Files if 100 GB meter confirmed; Blob fallback | assuming 100 GB on all student subscriptions | entitlement check or auth spike fails |
| ADR-05 | API-proxied bounded chunk transfer | unrestricted SAS direct uploads | secure direct upload quota and verification design proven |
| ADR-06 | Owner account + opaque cookies | open signup, localStorage JWT, external login dependency | multiple real users or identity federation desired |
| ADR-07 | Logical folders, opaque immutable storage keys | provider paths as user-visible tree | interoperability/sync tradeoff requires it |
| ADR-08 | App trash + independently verified exports | only LRS redundancy, unbounded provider versions | operational recovery needs/paid backup budget |
| ADR-09 | systemd/Caddy, CI off VM | containers in prod, Kubernetes | measurable deployment benefits justify overhead |
| ADR-10 | Minimal UI, accessible responsive layouts | generic template, heavy animated dashboard | user testing feedback |
| ADR-11 | No server AI/OCR/transcode | always-on indexing and model hosting | measured spare resources or user-approved budget |

## Assumptions and verification gates

- One owner, educational noncommercial project, low traffic, initial 250 MB per file. Not a production storage SLA. User may revise limits after testing.
- Temporary name Aether Drive, blue/neutral theme and Go/React stack are design decisions, not user-specified preferences. User can substitute them before implementation.
- No Azure subscription accessed, no deployment performed, no actual region/SKU availability or cost quote. Public list differs from entitlement; verify portal and record actual meters, remaining credit, renewal and eligibility before spending.
- No existing domain assumed. VM DNS label and TLS viability to verify; domain purchase or private-access alternative requires decision. Public IP/outbound design may consume credit. Don't open unauthenticated access for convenience.
- No guarantee of 100 GB, 5 GB, two disks or additive allowances. If all are offered, use only the ones that serve the project; capacity is not permanent.
- Azure Files Go SDK OAuth behavior and role assignment scope require a capability test. If it fails, use Blob/local backend rather than weakening security silently.
- No user-specified programming experience, file mix, volume, budget, target sharing or availability; plans choose conservative defaults. Performance and timeline are targets, not measured results. No final visual mockups or code included; wireframes specify interaction design.

## Open decisions for the owner (not blockers to local MVP)

1. Is the actual Azure subscription Students or Starter? What free meters and expiry appear? What VM regions/SKUs are allowed?
2. How much data do you expect in year one and what is the largest file? Is 250 MB max initially sufficient?
3. Will the drive be accessible publicly via HTTPS or only privately on your own devices? Do you have a hostname/domain already?
4. Is sharing required for v1? Is personal backup space on your PC available?
5. Prefer Go for learning or another language? If Go is unfamiliar, budget learning time rather than adding microservices.
6. Which post-MVP feature is actually useful: study library, version history, sharing, photo gallery, or sync?

Do not defer local development while waiting for all answers. Start M1 with local adapter, record actual decisions as they become available, and require cost/security verification before deploying.
