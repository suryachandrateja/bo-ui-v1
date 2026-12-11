# Handoff prompt — Ledger Data Platform Configuration Layer

> **Historical handoff (superseded 2026-11-30).** This file preserves the original Phase 0 instructions and is not the current implementation authority. Read `DISCOVERY_LOG.md` D-009…D-015, `DATA_PLATFORM_CONFIG_PLAN.md`, ADR-001, ADR-002, and `RULE_LIBRARY_CONTRACT.md` for approved decisions. In particular, the current contract uses source-agnostic Rules with logical grain and typed multi-output ports, contextual Rule Applications composed through exact-pinned acyclic dependencies, and a constrained Ledger FEEL authoring subset; it does not claim DMN conformance or require an external executor.

You are taking over implementation planning and build of the **data-platform configuration layer** (control plane) for Ledger, an AI-native governed metadata platform for bank sales/marketing. Work in small, reviewable steps. The owner reads every line you produce — explain non-obvious choices (the *why*), and do not batch large unrelated changes.

## Read first (in this order)
1. `/Users/tejad/wdcs/test-project-ui/docs/product/DISCOVERY_LOG.md` — all decisions (D-001…D-008), proposals (P-001…P-003), insights, open questions. Decisions are binding; proposals are not.
2. `/Users/tejad/wdcs/test-project-ui/docs/product/DATA_PLATFORM_CONFIG_PLAN.md` — the plan you are executing.
3. `/Users/tejad/wdcs/test-project-ui/docs/product/PLATFORM_CONFIG_SHAPES.md` — target configuration shapes (3 steps: bring data in → make relations → prepare outputs).
4. `/Users/tejad/wdcs/test-project-ui/AGENTS.md` and `/Users/tejad/wdcs/test-project-ui/docs/UI_UX_GUIDE.md` — required before any UI change.
5. Backend: `/Users/tejad/wdcs/banking-configuration/README.md`, `docs/OWNERSHIP.md`, `docs/BACKEND_MODEL.md`, `docs/MAPPING_MODEL.md`, `docs/BASE_SYSTEM_ARCHITECTURE.md`, and the DocTypes `bankdatasetdefinition`, `banksourcemapping`, `bankdatadelivery`, `banklinkdefinition`, `bankchangeset`, `bankinvestigationrun` under `/Users/tejad/wdcs/banking-configuration/banking_dashboard/banking_dashboard/doctype/`.

## Repos
- Frontend (Vue): `/Users/tejad/wdcs/test-project-ui` — has many uncommitted changes from other work; do not revert, reformat, or touch unrelated files.
- Backend (Frappe app `banking_dashboard`): `/Users/tejad/wdcs/banking-configuration` — Frappe core is an external pinned dependency; extend via supported hooks only, never patch it.
- Reference only, **read code, never modify, never open data/log/CSV/JSON dumps**: `/Users/tejad/wdcs/clean/fulfillment_dp` (data plane baseline), `/Users/tejad/wdcs/fulfillment_ms` (config baseline). Learn patterns; do not replicate.

## Binding constraints
- **Fabricated data only.** Use clearly fake personas and the fictional "Riverbend Bank". Never use real customer data or anything from secure channels.
- The control plane **never stores bank data rows** — only definitions, profiles (types, null %, masked/synthetic examples), and run records.
- Do not use Frappe dynamic DocType generation to store ingested rows.
- D-008: DMN/FEEL is the only definition language for rules, rollups, measures.
- Every definition satisfies the contract: inputs are catalog references · deterministic (time only via `:as_of`) · side-effect free · versioned (Draft → Published → Retired, published immutable, checksum) · fixture-testable · emits lineage.
- No primary table/anchor imposed by the platform; each definition declares its **grain**.
- Reuse existing DocTypes (`BankDatasetDefinition`, `BankSourceMapping`, `BankDataDelivery`, `BankLinkDefinition`, `BankChangeSet`) before creating new ones.
- Do not commit, push, or create branches unless the owner asks.

## Your scope now: Phase 0 only, then stop
1. Read everything above. Summarize, in ≤1 page, what the existing Dataset/SourceMapping/DataDelivery/LinkDefinition/InvestigationRun code actually does (APIs, validations, lifecycle, tests) and where it diverges from the plan.
2. For each open decision in plan §6, write a recommendation with trade-offs and a "why NOT" — do not decide:
   1. Frappe control plane as a separate app (`ledger_data_platform`) vs inside `banking_dashboard`
   2. Keep or move existing `BankDataset*` DocTypes
   3. JSON blobs vs child tables for logical fields / source→logical mappings
   4. Rename `BankSourceMapping` → Source Binding (collision with outbound `BankObjectMapping`)
   5. DMN engine (Apache KIE DMN vs Camunda DMN) and how a Vue table editor serializes to DMN
   6. POC data-plane storage for fabricated data
3. Draft an ADR for P-003 at `/Users/tejad/wdcs/test-project-ui/docs/product/adr/ADR-001-control-plane-frappe.md` (status: Proposed).
4. Propose a concrete Phase 1 task list (backend + UI), each task small enough to review in one sitting, with exit criteria and tests.
5. **Stop and ask the owner** to resolve §6 before writing any production code. Ask one question at a time.

## When Phase 1 is approved (later)
- Backend: follow existing Frappe conventions in the repo (naming, controllers, API methods, tests that don't leak generated schema).
- Frontend: follow `docs/UI_UX_GUIDE.md`; run `npm run build`; check responsive widths, keyboard access, visible focus, loading/error/empty states.
- After each task: list files changed, what to read carefully, and any hidden-risk areas (null-safety on upstream responses, centralized error handling).
- Append decisions and outcomes to `DISCOVERY_LOG.md`.
