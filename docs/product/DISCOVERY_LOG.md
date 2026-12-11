# Ledger — Discovery & Decision Log

> FDE-style log: decisions, the reasoning behind them, and what would make us revisit them.
> No customer yet (proxy discovery). Personas, banks and numbers below are illustrative.

## Status (2026-11-30)

| Discovery item | Status |
|---|---|
| Persona | ✅ Analysts supporting CFO/CMO (ops, integrations: parked for later) |
| Domain | ✅ Next Best Offer, through the lens of "how the money moves" |
| Product shape | ✅ Governed Question Definitions: draft → test → audit → live |
| Strategic position | ✅ Complement first, then Compete (see D-002) |
| One concrete question | 🟡 Candidate: Q-017 incremental net revenue per offer; intentionally gated |
| Baseline + definition of done | ⬜ |
| Ask / Audit Investigation page | ⬜ Frozen until its governed data product is published and executable |
| Rule authoring contract | ✅ Rule Library + Builder + contextual applications (D-012…D-015) |

## Decisions

### D-001 — Questions are governed definitions, not chat
- **Decision:** Every question is a versioned definition (inputs, method, answer shape, tests, sign-off) that must pass test & audit before going live. Answered by deterministic analytics, predictive models, or both.
- **Why:** Banks already govern models this way (SR 11-7). "Answers anything" reads as "makes things up" to risk teams.
- **Implication:** Generality comes from the bank's declared catalog, not from open-ended questions. Out-of-scope questions are refused explicitly. Every AI output must cite a catalog object/relationship or it doesn't ship.
- **Revisit if:** analysts reject the definition overhead for exploratory work.

### D-002 — Complement first, Compete second
- **Decision:** Phase 1 = governed offer catalog + offer economics (e.g. incremental margin vs holdout). Phase 2 = governed next-best-offer decisioning trained on Phase 1 outcome history.
- **Why:** Phase 1 fits what exists (catalog, governance), has lower regulatory exposure, and produces the outcome data + trust Phase 2 needs. Banks with Pega/Salesforce won't rip them out but may buy accountability for them.
- **Trigger to Phase 2 (draft):** 4 quarters of offer→outcome history incl. holdouts; reconciliation tests passing each quarter; a bank's model-risk function agrees to review.
- **Status:** "works for now" — provisional.

### D-003 — Configuration-driven ingestion onto a canonical catalog
- **Decision:** Each bank's sources (any number of files/fields) are mapped by configuration onto the canonical business objects in the catalog. No per-bank ingestion code.
- **Why:** Banks differ in sources and field counts (e.g. bank 1: 4 fields / 4 files; bank 2: 8 fields / 6 files). A product needs one common foothold for all of them.
- **Open:** minimum contents of a mapping entry (join key, meaning, owner, validity…) — being worked out.
- **Caution:** the config schema itself should be derived from the first 2–3 real mappings, not designed upfront.

### D-004 — Build a demo, not a product
- **Decision:** Next build is a feedback demo of the source-mapping layer (direct + derived fields), shown to people who have built similar products.
- **Why:** No customer yet; experts' reactions are the fastest way to get the *right* questions before building asking/answering.
- **Implication:** Fake what experts won't poke at (ingestion runtime); make real what they will (mapping detail, derived-field governance). Every screen exists to provoke a specific piece of feedback.

### D-005 — Row-level rules are defined in DMN decision tables with FEEL expressions *(language/conformance claim superseded by D-013)*
- **Decision:** Derived fields and stipulation/eligibility-style rules are authored as DMN decision tables (OMG standard) with FEEL expressions. Ledger's UI is the authoring surface; DMN is the stored/executed format.
- **Why:** Industry standard banks' decisioning teams already recognize; compliance can read a table; tables can be machine-checked for gaps and overlaps (hit policies); deterministic and side-effect free; mature Java engines (e.g. Apache KIE / Drools DMN) fit the Spring backend.
- **Not covered by this decision:** aggregations (metrics) and merges (identity/joins) — decided separately.
- **Why NOT (known costs):** evaluated row-by-row on the JVM, not pushed down to SQL (like a Spark UDF vs native Spark SQL); DMN XML is verbose; FEEL is unfamiliar to most engineers.
- **Revisit if:** data volumes need SQL pushdown, or experts in the demo say compliance teams don't actually read decision tables.
- **Context:** replaces the imperative JavaScript rule style seen in existing fulfillment systems.
- **Validation spike (to do):** rewrite ~5 fabricated rules shaped like real fulfillment rules (qualification, supporting, stipulation, overall, aggregation) in DMN. If most fit cleanly, keep D-005; the misfits define what a governed escape hatch must cover.

### D-006 — Rule failures resolve to ERR/null; pipelines don't break
- **Decision:** Like the fulfillment baseline, a failing rule yields ERR/null for that record and the run continues. Rule authors own null-safety.
- **Why:** Pipeline continuity matters more than halting on one bad record.
- **Cheap safeguard (proposed):** run record stores per-rule ERR/null counts, so a governed answer can show "computed on 999,000 of 1,000,000 contacts".
- **Revisit if:** experts say CFO-facing answers need hard-fail thresholds.

### P-001 (proposal, not decided) — Governed block layer after metadata
- Options: A) medallion + governed blocks (dbt-like), B) entity feature/state layer (feature-store-like), C) semantic/metrics-first.
- Recommendation: hybrid — Bronze (landed, per-source mapping) → Silver (canonical catalog entities + identity) → Blocks (entity features: derived, rollup, predicted; and metrics) → Gold (governed question answers + run records).
- AI role: compose question definitions from existing blocks, find missing blocks, explain answers via lineage. AI never computes the numbers.
- **Refinement (2026-11-28):** the layers are *internal*. The consumer's surface is only: metadata (model) → ingestion config (bind data) → report config (ask). Blocks are **compiled** from report config + metadata (like Spark's Catalyst turning DataFrame code into a physical plan), not hand-authored. Ledger hardcodes the **meta-model** (kinds of things: entity, attribute, relationship, rule, rollup, measure), never the bank's model. Relationships come in three kinds (user's correction): (1) **business-object relationship** — metadata↔metadata, e.g. Offer → Product, authored and governed in Ledger (control plane); (2) **data relationship** — record↔record, e.g. Customer → Account, declared in metadata as cardinality + join key, instances come from bank data (data plane, resolved by identity/merge); (3) **bridge** — record → business object, e.g. Transaction.promo_cd → Offer CASH-200, resolved by code maps; this is how money movement attaches to business objects. Report-local logic reused across reports gets **promoted** to shared metadata — the rule of three applied to the customer's definitions, not our code.

### Insight I-001 — Record the held-out, not just the enrolled
- A customer relative to a campaign has three states: not targeted · targeted & treated · targeted & held out. Recording only enrolled customers collapses the last two into "no record", making incrementality (Q-017) impossible.
- So the bridge Customer → Campaign must exist for **both** arms, and it carries attributes (arm, assigned_at, channel). A relationship with its own attributes becomes an entity: **Exposure** (association entity, like a join table).
- Lands in bronze from the marketing system feed; linked to Customer and Campaign in silver.

### D-007 — Ledger meta-model (v1)
- **Structure:** Entity (**managed** — records authored/governed in Ledger, e.g. Offer, Product, Campaign; or **ingested** — records come from bank data, e.g. Customer, Account, Transaction, Exposure), Attribute, Relationship (business-object | data | bridge).
- **Binding:** Source, Mapping (direct | code-mapped), Code map.
- **Logic:** Rule (source-agnostic typed logic under D-012), Rule Application (contextual adapter), Rollup (per entity; scope source | report), Measure (cross-entity), Predicted (model output).
- **Consumption:** Report / Question definition.
- **Governance (all):** Version, Change set, Run record.
- **Test:** any bank-specific modeling choice (e.g. holdout as attribute vs object) must be expressible by configuration alone.
- **Later:** third entity kind — static structured / reference datasets that let a bank overlay adaptability onto entity data.

### D-008 — DMN/FEEL is the single definition language (supersedes P-002's multi-language part; itself narrowed by D-013)
- **Decision:** Rules, rollups and measures are all DMN/FEEL. No SQL/Python/JS authoring languages.
- **Why:** One language keeps decisions simple and governance uniform; FEEL covers bounded iteration and list aggregation (`for`, `sum`, `some/every`, filters).
- **Known cost:** rollups/measures evaluate in memory per grain group (executor builds context per grain, like fulfillment's per-contact context) — no SQL pushdown.
- **Revisit if:** volumes require pushdown, or experts insist on SQL/Python for analysts.
- The governance contract from P-002 (declared catalog inputs, deterministic, side-effect free, versioned, tested, lineage) still applies.

### D-009 — Data configuration is a separate Frappe app on the existing bench and site
- **Decision:** Build `ledger_data_configuration` as an independently owned Frappe app, mounted on the same bench and installed on the same site as `banking_dashboard`.
- **Why:** This preserves the product boundary between the metadata landscape and data-platform configuration while reusing authentication, permissions, deployment plumbing, and governed links to published metadata.
- **Boundary:** `banking_dashboard` owns the metadata landscape. `ledger_data_configuration` owns sources, bindings, code maps, data relations, Rules, Rule Applications, data products, delivery manifests, and execution evidence. Bank-row execution cannot occur in Frappe; a production runtime remains a separate future decision.
- **Deployment implication:** one bench/site is the authoritative POC topology; a second bench adds operational cost without creating a useful isolation boundary. The apps remain separately versioned and can be split later.
- **Revisit if:** tenant isolation, release cadence, or runtime load requires independent sites or services.
- **ADR:** `adr/ADR-001-ledger-data-configuration-boundary.md`.

### D-010 — The vertical model uses fixed application-owned schemas and generalized metadata references
- **Decision:** Use fixed DocTypes owned by `ledger_data_configuration`, modeled on fulfillment's explicit configuration graph. Reuse the concepts in the experimental `BankDatasetDefinition`, `BankSourceMapping`, `BankDataDelivery`, `BankInvestigationRun`, and `BankStrategyDefinition`; do not preserve those schemas or make them a compatibility surface.
- **Why:** The required adaptability is in the configured definitions and their links, not in dynamically generating new control-plane DocTypes. Fixed schemas give stable validation, permissions, lifecycle rules, diffs, and APIs.
- **Generalization:** replace fulfillment's Offer-only root with a typed, version-pinned metadata reference that can target published `BankObjectKind`, `BankObjectType`, `BankObjectNode`, or `BankLinkDefinition` records.
- **Constraint:** Frappe stores configuration, delivery manifests, and run evidence only. Customer, account, transaction, exposure, and other bank rows stay in external data-plane storage.
- **Revisit if:** a real vertical cannot be represented through versioned sources, bindings, relations, decisions, and data products without changing application code.

### D-011 — Publication gates execution and Ask
- **Decision:** Definitions follow Draft → Published → Retired. Published content is immutable and checksum-addressed; execution pins exact published versions. Ask is unavailable until the selected data product and every dependency are published, tested, and executable. D-013 supersedes this decision's DMN/FEEL language claim for the Rule Builder contract.
- **Why:** A polished question box over fabricated or incomplete configuration creates false confidence. Readiness must be a computed property of the governed dependency graph, not a UI convention.
- **Initial slice:** use fabricated Riverbend metadata and manifests only. Keep Q-017 in Draft until its baseline, definition of done, fixtures, and executor contract exist.

### D-012 — A rule and its application are separate governed definitions
- **Decision:** `Ledger Decision` becomes the source-agnostic, typed rule definition exposed in the Rule Library. It declares a stable code, integer version, logical grain, named typed inputs, one or more named typed outputs, constrained expressions, and executable examples. It does not declare a source binding, source field, or product placement.
- **Decision:** `Ledger Rule Application` is the contextual adapter. It pins one exact published rule version and checksum, identifies the exact source/product context and compatible grain, maps inputs from binding fields, typed constants, governed metadata references, or exact-pinned upstream Rule Application outputs, and names each contextual output.
- **Composition:** upstream-output mappings form a directed acyclic graph of exact Rule Application revisions. Publication rejects self-reference and indirect cycles.
- **Why:** A source-bound rule is copied instead of reused. Separating pure logic from context makes reuse measurable while keeping source-specific mapping and lineage explicit.
- **Contract:** `RULE_LIBRARY_CONTRACT.md`; architecture decision: `adr/ADR-002-rule-library-and-contextual-applications.md`.

### D-013 — Ledger owns a constrained authoring language, not a DMN conformance claim
- **Decision:** The Rule Builder authors a small, typed **Ledger FEEL subset**. Ledger defines the accepted operators, functions, null behavior, type checking, canonical form, and example evaluator. The subset is FEEL-inspired syntax, not a promise of OMG DMN XML, DMN decision-table semantics, or general FEEL conformance.
- **Boundary:** This milestone evaluates executable examples for validation and publication. It does not select, require, or advertise an external production executor, and it does not claim to evaluate customer rows.
- **Supersedes:** D-005's stored/executed DMN format and D-008's DMN-conformance/external-engine assumptions. Their core goals—one deterministic, side-effect-free language and readable governed logic—remain.
- **Revisit if:** a customer requires DMN interchange. Add an explicit, tested export/import adapter then; do not imply compatibility from similar syntax.

### D-014 — Published rule versions coexist and consumers upgrade explicitly
- **Decision:** Publishing rule v2 does not retire or mutate published v1. Every application pins rule identity, integer version, and canonical SHA-256 checksum. Data products pin applications by the same exact contract.
- **Upgrade:** An owner creates a draft application version, selects a newer published rule, resolves input/output, type, cardinality, and grain changes, runs application examples, reviews the diff and used-by/DAG impact, then publishes. Other applications and downstream `upstream_application` pins remain on their exact versions until separately upgraded.
- **Compatibility:** mappings never perform implicit type, grain, or cardinality conversion. An upstream mapping pins the exact application identity, version, checksum, and output name; publication rejects missing pins, incompatible ports, and cycles.
- **Why:** Automatic floating upgrades make a shared library unsafe. Coexistence plus exact pins turns reuse into an auditable dependency graph and isolates adoption risk.
- **Legacy:** Existing v1 decision records and APIs remain readable and unchanged. The v2 library is additive; no in-place rewrite or automatic conversion is allowed.

### D-015 — Library, Builder, and used-by evidence are one product workflow
- **Decision:** The Rule Library is the catalog; the Rule Builder is the grain + typed input/output + expression + example surface; Used by is the dependency/DAG and upgrade surface. A rule cannot publish without at least one passing executable example, complete input/output types and cardinalities, a valid canonical expression for every output, and a checksum.
- **Riverbend acceptance:** publish one fabricated, multi-output-capable `REQUIRED_IDENTIFIER` rule and apply that exact version in two contexts: Account Master `account_id` and Campaign Exposure `exposure_id`. Add a downstream application using an exact `upstream_application` output pin, show the DAG, and prove an attempted cycle is rejected. Then publish a second rule version and upgrade only one application; the other and downstream consumers must remain pinned until explicitly upgraded.
- **Ask:** remains gated. Passing authoring examples proves the rule contract, not data-product readiness or production row execution.

## Runtime evidence (2026-11-28)
- Local topology: `/Users/tejad/wdcs/banking-configuration-runtime/development/frappe-bench`, with the Vue development server at `development.localhost:5174` and Frappe at `development.localhost:8000`.
- Verified components: Frappe `16.31.0`, Bench `5.31`, Python `3.14.2`, and `banking_dashboard` `0.3.0`.
- Both local HTTP surfaces returned `200` before the new app was introduced. This validates the same-bench starting point; it is not evidence that the new vertical configuration flow is complete.

### P-002 (superseded by D-008 for language; contract retained) — Govern the contract, not the language
- Every definition, in any language, must satisfy one contract: inputs declared as catalog references · deterministic · side-effect free · versioned · testable with fixtures · emits lineage.
- Language per primitive (proposed): Rule → DMN/FEEL · Rollup/Measure → governed SQL subset over catalog entities (SELECT-only, deterministic functions) · Predicted → Python models under model governance · Escape hatch → sandboxed deterministic Python dialect (e.g. Starlark), flagged for extra review.
- Objection handling: "no loops" → FEEL has bounded iteration (for/some/every/sum over lists) + Rollups; "I want Python" → Predicted primitive or escape hatch; "why not SQL" → yes, for Rollups/Measures.

### Insight I-002 — Fulfillment's real strength is entity-centric processing
- Everything is keyed on one subject (contact / naehasId): rules run per subject, in that subject's context. This gives parallelism by key, per-customer state, and per-customer auditability — which is what regulations ask for (adverse action / "why this customer", data subject access & deletion).
- "Dynamic" has two meanings: (a) change rules without deploying — comes from rules-as-data, which DMN keeps; (b) express anything — comes from JS, which Ledger deliberately limits.
- ~~Ledger form: every Rule/Rollup declares an anchor entity.~~
- **OQ-006 resolved (user, 2026-11-28):** Ledger imposes **no primary table or anchor**. Data is freeform and source-aligned: each source lands as its own structured table (credit vs debit txns, business vs individual customers, an enrollment file…), with different columns. Ledger's job is adaptability, not structuring the bank's business.
- Consequence: canonical entities are **logical** (defined by mappings + relationships over source tables), not one consolidated physical table. Materializing is an internal optimization.
- What remains: each definition declares its **grain** (what one result row represents, e.g. `on: Customer`), chosen by the author per rule — not by the platform. Rules/mappings decide what goes where (e.g. enrollment file rows → Exposure/Enrollment bridges).

## Working hypotheses (unverified)
- H-001: The Investigation page's AI sprawl comes from a layer-3 feature built without a defined question or answer shape. If D-001 holds, the page should be the analyst's **definition-drafting workspace** with structured, accept/reject AI scaffolding, not prose answers.

## Baseline: existing fulfillment pipeline (studied 2026-11-27, code reading only)
- Ingestion time (per event, per contact): S3 → validate → split → Kafka → CDPEvent (naehasId) → rules in order: qualification → supporting → aggregation (running fold over events) → merge (contact identity) → MongoDB Contact/OfferState/ReportState.
- Report run time (Step Functions → prep Lambda → AWS Batch chunks), per contact: stipulation (sequenced; can look up related contacts via relationJoinFieldName) → overall (sequenced; final outputs, reads all prior outputs) → snapshot → export.
- Rules: JavaScript on GraalVM, identified by token, ordered by sequence; each rule's output is bound into the context for later rules.
- Failures: rule exceptions are logged and output becomes null; processing continues.
- **Keep:** rule-type taxonomy (validated in production), ingest-time vs report-time split, report run as the unit of execution.
- **Vary:** declarative instead of JS; explicit dependencies instead of sequence order; fail loud/quarantine instead of silent null; versioned run records.

## Open questions
- OQ-001: ~~What do "overall" rules do?~~ From code: per-contact, report-time, final rules reading all prior outputs → row-level, covered by D-005. *Confirm with domain knowledge.*
- OQ-002: ~~What do stipulation rules do?~~ From code: per-contact, report-time, sequenced, optionally joining related contacts → mostly row-level + a relation lookup. *Confirm.*
- OQ-004: Does fulfillment record held-out / ineligible contacts, or only qualified/enrolled ones?
- OQ-005: ~~Holdout as attribute or business object?~~ **Resolved:** either — the bank decides. Ledger must express both with zero code change (meta-model test). Demo shows A (attribute) and mentions B (universal holdout) to experts.
- OQ-003: Do existing banking-configuration entities already cover any of the control-plane model?

## Parked
- Ops / integrations personas.
- New-customer real-time recommendation (belongs to Phase 2).
