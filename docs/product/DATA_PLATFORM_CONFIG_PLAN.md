# Ledger — Data Platform Configuration Layer: Plan

> Status: **approved implementation baseline** (updated 2026-11-30). Builds on DISCOVERY_LOG.md D-001…D-015, PLATFORM_CONFIG_SHAPES.md, ADR-001, ADR-002, and RULE_LIBRARY_CONTRACT.md.
> Scope: the **configuration** layer (control plane) — UI + backend. Not ingestion runtime, not demo scope.

## Accepted direction (supersedes the draft assumptions below)

1. Create an independently owned Frappe app named `ledger_data_configuration` on the **existing bench and site**. Do not create a second bench for the first vertical slice.
2. Use fixed, application-owned DocTypes for the vertical configuration graph. Adaptability comes from records and generalized metadata references, not from generated/dynamic control-plane schemas.
3. Treat the experimental `BankDatasetDefinition`, `BankSourceMapping`, `BankDataDelivery`, `BankInvestigationRun`, and `BankStrategyDefinition` as discovery artifacts. Reuse their concepts where useful; do not migrate or preserve their schemas.
4. Replace fulfillment's Offer-only root with a typed metadata reference to published landscape records (`BankObjectKind`, `BankObjectType`, `BankObjectNode`, or `BankLinkDefinition`). Pin the referenced revision/version needed for reproducibility.
5. Keep all bank rows outside Frappe. Frappe stores configuration, aggregate delivery profiles, external locators/checksums, lineage, and execution evidence only.
6. Definitions are versioned and follow Draft → Published → Retired. Published definitions are immutable and checksum-addressed. New rules use the constrained, typed Ledger FEEL authoring subset; Ledger does not claim DMN conformance or require an external executor for this milestone.
7. The existing Ask/reward slice is frozen. Ask is gated until a data product and all dependencies are published, tested, and executable.

The earlier inventory and proposal are retained below as decision history. Where they conflict with this section, ADR-001, ADR-002, or `RULE_LIBRARY_CONTRACT.md`, the newer accepted decision is authoritative.

### Rule Library amendment (accepted 2026-11-30)

- `Ledger Decision` is the persisted identity for a source-agnostic **Rule**: logical grain, typed input/output designer with one or more outputs, constrained per-output expressions, executable examples, version, lifecycle, and checksum.
- `Ledger Rule Application` is the contextual adapter: an exact Rule version/checksum pin, exact context and grain, typed input mappings from binding fields, constants, metadata references, or exact-pinned upstream application outputs, contextual output names, examples, lifecycle, and its own checksum.
- Rule Applications compose as a DAG. Each upstream edge pins `upstream_application` identity, version, checksum, and output name. Publication rejects cycles and any implicit type, grain, or cardinality conversion.
- Multiple versions of a Rule may remain Published. Upgrades create a new Draft application version and move one consumer explicitly; no floating `latest` reference and no implicit cascade are permitted.
- The product workflow is Rule Library catalog → Rule Builder/test/publish → Used by/isolated upgrade. Legacy v1 decisions remain readable and are not rewritten.
- Executable examples gate Rule and Rule Application publication. They validate the authoring contract only; they do not establish production row execution or Ask readiness.
- Riverbend acceptance reuses one exact `REQUIRED_IDENTIFIER-v1` checksum in Account Master and Campaign Exposure contexts, publishes v2 alongside v1, and upgrades only one application.

ADR-002 and `RULE_LIBRARY_CONTRACT.md` are authoritative for this amendment. They supersede the DMN-conformance and external-DMN-engine assumptions retained later in this document as history; they do not change ADR-001's control-plane/data-plane boundary.

## 1. Where we start from (inventory, not assumptions)

### Fulfillment baseline (two services)
| Service | Role | Store |
|---|---|---|
| `fulfillment_ms` | Configuration: Report, ReportMapping, DataSourceGroup, EventSourceLink/JoinCondition, Rule, RuleGroup, JsRule, AggregationRule, Filter, ExportConfiguration… | MySQL |
| `fulfillment_dp` | Data plane: ingestion, rule execution (JS/GraalVM), report runs, export | MongoDB |

Lesson kept: **configuration and execution are separate services**; the BO landscape is not where data-platform config lives.

### Ledger backend today (`banking-configuration`, Frappe app `banking_dashboard`)
| Already exists | What it is | Fit for this layer |
|---|---|---|
| `BankObjectType` (+Group, Field) | Meta-model for **managed** entities (Offer, Product, Program); generates typed child DocTypes | Managed entities ✅ |
| `BankLinkDefinition` (+Revision) | **Business-object** relationships; publishing materializes a DocType for instances | Business-object relationships ✅ |
| `BankChangeSet` (+Item), `BankRevisionDependency` | Governance / approvals / impact | Governance ✅ reuse |
| `BankDatasetDefinition` | Logical dataset contract; "describes incoming files but never stores their customer rows" | Experimental precedent only; schema not reused |
| `BankSourceMapping` | Versioned client-column → logical-dataset mapping | Experimental precedent only; schema not reused |
| `BankDataDelivery` | Immutable delivery: snapshot/changes, checksum, row/error counts | Experimental precedent only; schema not reused |
| `BankObjectMapping` (+Field) | **Outbound** contract: canonical object → external system | Not this layer (naming collision risk) ⚠️ |
| `BankInvestigationRun` | Investigation runs | Experimental precedent only; schema not reused |

Gaps addressed by the new app: code maps, data relationships + bridges across sources, source-agnostic Rules, contextual Rule Applications, data products, external delivery manifests, run records with version pinning, and lineage.

Historical observation: `logical_fields_json`, `record_key_json`, `source_to_logical_json` are JSON blobs → no row-level validation, weak UI, hard to diff. **Resolved:** the new app uses typed child tables for authored structure; JSON is limited to bounded machine evidence such as profiles and pinned-version manifests.

## 2. Decisions this plan relies on
- **D-007** meta-model (managed | ingested entities; 3 relationship kinds; rule/rollup/measure; output; governance).
- **D-008 (historical, narrowed by D-013):** one deterministic definition language remains the goal; the accepted Rule Builder language is the constrained Ledger FEEL subset without DMN conformance.
- **OQ-006 resolved**: no primary table; source-aligned data; each definition declares its grain.
- **D-009:** control plane in Frappe, as a separate app on the same bench and site; execution outside Frappe.
- **D-010:** fixed vertical schemas with generalized, version-pinned metadata references; no Offer-only root.
- **D-011:** publication readiness gates execution and Ask.

## 3. Architecture

```mermaid
flowchart LR
  UI["Vue UI (test-project-ui)<br/>Data Platform section"] -->|REST| CP
  subgraph BENCH["Frappe bench (one site per tenant)"]
    BD["banking_dashboard app<br/>BO landscape: types, objects,<br/>link definitions, change sets"]
    CP["ledger_data_configuration app<br/>sources · bindings · code maps · relations<br/>Rule Library · Rule Applications · data products · evidence"]
    CP -- Link fields --> BD
  end
  CP --> RB["Rule Builder<br/>type-check · examples · publish"]
  CP --> UA["Used by / DAG<br/>exact application pins · cycle checks · isolated upgrades"]
  ST[("External source-aligned data<br/>never stored in Frappe")]
  CP -. "future production-runtime contract; not claimed here" .-> ST
```

Why a **separate Frappe app** on the same bench and site: keeps the fulfillment-style boundary (config ≠ landscape) while sharing users, permissions, deployment plumbing, and governed references to the metadata landscape. Existing experimental `BankDataset*` DocTypes are not moved; the new app owns its fixed schema from inception.

Why this plan makes **no production executor claim**: Frappe remains the control plane and must not evaluate rules over customer rows. The Rule Builder's local evaluator runs fabricated executable examples for authoring evidence. A future data-plane runtime must consume exact Rule Application pins under its own approved contract; this milestone neither selects an engine nor claims DMN/FEEL interoperability.

Frappe must never receive raw customer, account, transaction, exposure, or other source rows. A delivery manifest may record an external URI, checksum, coverage window, row/error counts, and bounded profile data; the external location is the data-plane boundary.

## 4. Accepted control-plane model (DocTypes)

| Area | DocType | Contract |
|---|---|---|
| Metadata boundary | `LedgerMetadataReference` | Typed reference to a published landscape record; stores display/type context and a pinned revision for deterministic use |
| Source contract | `LedgerDataSource` + `LedgerDataSourceField` | Versioned external schema, grain, connector/format, locator pattern, classification, and synthetic examples; never source rows |
| Binding | `LedgerSourceBinding` + `LedgerFieldBinding` | Version-pinned source-to-logical bindings using direct, code-map, constant, or metadata-bridge mappings |
| Normalization | `LedgerCodeMap` + `LedgerCodeMapEntry` | Versioned source value → governed value/metadata-reference mapping |
| Relationship | `LedgerDataRelation` | Versioned data or bridge relation, fields, cardinality, and governed metadata target |
| Reusable logic | `Ledger Decision` + typed input/output/example rows | Source-agnostic Rule identity and logical grain; one or more typed/cardinality-aware outputs with constrained expressions; examples, coexisting Published versions, checksum |
| Contextual adoption | `Ledger Rule Application` + mapping/output/example rows | Exact Rule and context pins; binding-field, constant, metadata-reference, or exact upstream-application mappings; compatible grain/cardinality; DAG composition and isolated upgrades |
| Consumption | `LedgerDataProduct` + input/output rows | Versioned governed question/report contract; exact Rule Application pins, scope, grain, parameters, dependencies, and answer shape |
| Delivery evidence | `LedgerDeliveryManifest` | Immutable external pointer, checksum, coverage, aggregate counts, and bounded profile JSON |
| Execution evidence | `LedgerExecutionRun` | Immutable product/config versions, `as_of`, engine identity, external result pointer, counts, hash, and lineage |

All authored definitions share Draft → Published → Retired. Publishing computes a canonical checksum. Rules are the deliberate exception to single-current-version behavior: multiple Published Rule versions coexist so exact-pinned applications can upgrade independently. A new version never mutates an existing Published definition. The first slice exposes authoring and publication evidence without claiming that a data-plane executor exists.

### Historical draft model (superseded; retained for traceability)

| Step | DocType | Key fields | Versioned | Notes |
|---|---|---|---|---|
| 1 | `BankDatasetDefinition` (existing) | code, logical fields, record key, timestamp field | add | = ingested entity / source schema |
| 1 | `BankSourceMapping` (existing) | dataset, client, version, field rows (direct \| code-mapped), checks, classification | ✅ | consider rename → *Source Binding* to avoid "Mapping" collision |
| 1 | `LedgerCodeMap` + rows | code, source value → target (BO instance or value), effective_from | ✅ | resolves bridges |
| 1 | `BankDataDelivery` (existing) | delivery metadata | immutable | bronze record |
| 2 | `LedgerDataRelation` | kind (data \| bridge), from dataset/field, to dataset or BO type, match expression, cardinality | ✅ | business-object relations stay in `BankLinkDefinition` |
| 3 | `LedgerDecision` | name, kind (rule \| rollup \| measure), grain, inputs (catalog refs), DMN model, hit policy, tests (child) | ✅ | D-008 |
| 3 | `LedgerOutput` | name, grain, parameters, columns, decisions used, lifecycle | ✅ | Q-017-style definitions |
| — | `LedgerRun` | output + version, as_of, data version, decision versions, engine version, row/ERR/null counts, result hash | immutable | written by executor |

Historical lifecycle proposal: **Draft → Published → Retired**; published content immutable; checksum at publish; new change = clone to next Draft. The lifecycle remains accepted. Reuse of `BankChangeSet` is deferred until the app's own publication boundary is proven.

Contract every definition must satisfy: deterministic (time only through declared inputs) · side-effect free · versioned · example-testable · emits lineage. Rules declare grain and typed/cardinality-aware input/output ports; Rule Applications and data products carry exact catalog/checksum references. No implicit type, grain, or cardinality conversion is allowed.

## 5. UI plan (read `docs/UI_UX_GUIDE.md` before building)

| Screen | Step | Purpose |
|---|---|---|
| Data Platform overview | 1–3 | one vertical flow: sources → bindings/relations → Rules/applications → data products; readiness is visible |
| Sources list / detail | 1 | external contract, fields, grain, locator pattern, classifications, delivery evidence; no raw-row browser |
| Source binding editor | 1 | source field → logical field, kind (direct / code-map / constant / metadata bridge), checks, classification; version + lifecycle |
| Code maps | 1 | value table with effective dates |
| Relations | 2 | list + graph of data relations and bridges; BO relations shown read-only from landscape |
| Rule Library | 3 | catalog all Rules and versions with signature, state, checksum, example status, usage counts, and Legacy v1 labeling |
| Rule Builder | 3 | logical grain, typed/cardinality-aware input and multi-output designer, per-output constrained Ledger FEEL expressions, diagnostics, examples, diff, publish gate |
| Rule Application editor | 3 | exact Rule/context pins; field, constant, metadata-reference, and exact upstream-output mappings; compatibility diagnostics, output naming, examples, upgrade workflow |
| Used by / DAG | 3 | direct and upstream/downstream applications plus transitive data products grouped by exact versions; cycle-safe graph and isolated upgrade entry points |
| Data products | 3 | question/report contract, scope, grain, parameters, answer columns, and version-pinned dependency view |
| Runs | — | run records, counts, ERR/null, pinned versions |

Placement: a visible "Data Platform" section alongside Landscape. Existing Ask routes remain available only as frozen legacy routes until a product passes readiness. The first slice uses the app's explicit publish lifecycle; Change Set integration can follow without weakening the boundary.

## 6. Decision register (resolved for this build)
1. **Frappe for control plane:** accepted on the existing bench/site as `ledger_data_configuration` (D-009, ADR-001).
2. **Existing `BankDataset*` DocTypes:** leave untouched in `banking_dashboard`; reuse concepts, not schemas (D-010).
3. **JSON blobs vs child tables:** typed child tables for authoring and validation; bounded JSON only for machine evidence.
4. **Naming:** use Source and Source Binding in the new app; do not rename legacy experimental records.
5. **Definition language:** constrained Ledger FEEL authoring subset (D-013, ADR-002). It is not DMN conformance and this build has no external-executor dependency.
6. **Data-plane storage for the POC:** external-only, fabricated Riverbend locators/manifests; no source rows in Frappe.
7. **Ask:** frozen and gated until a published, tested, executable data product exists (D-011).
8. **Rule reuse/composition:** source-agnostic Rule identity + grain and multi-output typed contract, plus contextual exact-pinned Rule Applications composed as a cycle-free DAG. Mappings support binding fields, constants, metadata references, and exact upstream outputs; multiple Published Rule versions coexist and upgrades are isolated (D-012, D-014).
9. **Legacy:** retain v1 decisions, APIs, and behavior on their existing path; v2 is additive and conversion is copy-and-review only.

## 7. Phases (each ends with something reviewable)
| Phase | Deliverable | Exit criteria |
|---|---|---|
| 0 | ADR for D-009–D-011 + resolved §6 decisions; runtime and experimental schemas inspected | Decisions logged with local evidence |
| 1 | Separate `ledger_data_configuration` app; sources, bindings, code maps, delivery manifests (backend + UI) | Fabricated Riverbend card activity + exposure represented by configuration and external manifests only |
| 2 | Step 2 config: data relations + bridges, relation graph | DebitTxn → Account → Customer path declared and visible |
| 3 | Rule Library, multi-output Rule Builder, Rule Applications, Used by/DAG, and publication gates | one exact `REQUIRED_IDENTIFIER-v1` checksum is used in two Riverbend contexts; an exact upstream edge is visible; cycles/incompatible grain or cardinality are rejected; v2 coexists and only one application upgrades |
| 4 | Data products + run-record contract | Q-017 exposes honest readiness blockers; execution is enabled only after a separately approved production runtime can produce a pinned run |
| 5 | Lineage / evidence view | Any output cell traces to decisions → relations → source fields |

## 8. Risks
- Production row-evaluation semantics, engine choice, and scale are intentionally undefined; authoring-example success must not be represented as production readiness.
- The constrained Ledger FEEL subset may require explicit capability revisions; unsupported syntax must fail clearly rather than be passed to another evaluator.
- Coexisting Published Rule versions require a later retention/retirement policy, but exact pins must remain reproducible.
- Frappe dynamic-DocType generation must **not** be used to store ingested rows (control plane never holds bank data).
- Fixed control-plane schemas can require application changes for genuinely new primitive kinds; generalized metadata references and typed child rows are the intended extension points.
- Two backends (Frappe + JVM executor) add operational surface.
- If Ledger is ever folded into the Spring Boot service suite, Frappe is an org-stack misfit.
