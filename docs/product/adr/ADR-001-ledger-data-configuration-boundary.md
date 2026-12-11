# ADR-001: Ledger data configuration boundary

- **Status:** Accepted
- **Date:** 2026-11-28
- **Owners:** Ledger product and engineering
- **Decision scope:** first vertical data-platform configuration slice

## Context

`banking_dashboard` already provides the governed metadata landscape: object kinds, object types, nodes, link definitions, revisions, and change governance. The product now needs a vertical configuration layer that can bind external, source-aligned bank data to that landscape and define deterministic questions over it.

The fulfillment reference architecture demonstrates the useful shape: explicit configuration records for sources, groups, rules, reports, mappings, and runs. Its primary limitation for Ledger is that configuration is rooted in an Offer. Ledger must address the full metadata landscape, including object kinds, types, nodes, and relationship definitions.

Experimental DocTypes in `banking_dashboard` — `BankDatasetDefinition`, `BankSourceMapping`, `BankDataDelivery`, `BankInvestigationRun`, and `BankStrategyDefinition` — proved useful concepts but do not form a coherent, owned vertical boundary. Their schemas are not a compatibility contract.

## Decision

Create `ledger_data_configuration` as a separate, independently versioned Frappe app. For the first slice it is mounted on the same Frappe bench and installed on the same site as `banking_dashboard`.

The ownership boundary is:

| Owner | Responsibilities |
|---|---|
| `banking_dashboard` | Metadata landscape, published object/link definitions, metadata governance |
| `ledger_data_configuration` | External source contracts, field bindings, code maps, data/bridge relations, DMN decisions, governed data products, delivery manifests, execution evidence |
| External data plane | Source-aligned bank rows, joins/grouping, DMN execution, result materialization |

`ledger_data_configuration` uses fixed, application-owned DocTypes. It does not generate control-plane DocTypes to represent each bank's source schema. Bank-specific adaptability is expressed through versioned configuration records and typed child rows.

The Offer-only root is replaced by a generalized metadata reference. A reference may target a published `BankObjectKind`, `BankObjectType`, `BankObjectNode`, or `BankLinkDefinition`; it records enough type/display context and a pinned revision or version to reproduce an execution.

Frappe never stores raw customer, account, transaction, exposure, or other bank rows. It may store external locators, checksums, coverage windows, aggregate counts, bounded profiles, pinned configuration versions, result hashes, and lineage. A locator is evidence about external data, not an attachment or copy of that data.

Authored definitions follow **Draft → Published → Retired**. Published definitions are immutable and have a canonical checksum. Execution uses exact published versions. New content is a new Draft version; publication retires the prior Published version where uniqueness requires it.

Rules, rollups, and measures are defined in DMN/FEEL only. The control plane may validate and fixture-test their contracts, while evaluation over rows remains an external executor concern.

Ask is a downstream capability, not the entry point. The existing Ask/reward slice remains frozen. It is enabled for a data product only when the product and all transitive dependencies are published, tests pass, required external deliveries are accepted, and a compatible executor is available. Until then the UI presents explicit readiness blockers rather than a plausible answer.

The initial demonstration uses fabricated Riverbend metadata, synthetic examples, and `fabricated://` external locators only. Q-017 remains Draft until its baseline, definition of done, fixture coverage, and executor contract are complete.

## Consequences

### Positive

- The metadata landscape and data-platform configuration have distinct ownership and release surfaces without duplicating local infrastructure.
- Fixed DocTypes provide stable validation, permissions, diffs, APIs, and lifecycle enforcement.
- Generalized metadata references let a vertical model relate data to offers, products, programs, relationships, and future published types without an Offer-specific schema.
- The Frappe database remains a defensible control plane rather than becoming an accidental customer-data warehouse.
- Checksums and exact version pins make readiness, lineage, and execution evidence deterministic.

### Costs and constraints

- A genuinely new primitive kind can require an app migration; it cannot be invented solely by generating a new DocType.
- Same-site installation couples availability and major Frappe upgrades even though app versions remain independent.
- A useful answer still requires a separately operated executor and external data store.
- Metadata revision pinning must be explicit because a mutable Link alone cannot reproduce a past run.

## Alternatives considered

### Keep the configuration DocTypes inside `banking_dashboard`

Rejected. It collapses the landscape and vertical data-product boundaries, makes independent evolution harder, and repeats the ambiguity exposed by the experimental DocTypes.

### Create a second Frappe bench now

Deferred. It would add routing, authentication, deployment, and operational work before the app boundary is proven. A separate app on the current site provides the required source and ownership boundary. Split the runtime later if scale, isolation, or release cadence justifies it.

### Reuse or migrate the experimental `BankDataset*` schemas

Rejected. Their JSON-heavy shapes are weak authoring and validation contracts, and preserving them would turn exploratory code into an accidental public API. Their concepts inform the new typed model.

### Generate dynamic DocTypes for each source or vertical

Rejected for the control plane. Source schemas belong in `LedgerDataSource` plus typed field rows; source records belong outside Frappe. Dynamic schemas would complicate migrations, permissions, APIs, and audits without improving the intended adaptability.

### Keep an Offer-only root like fulfillment

Rejected. It cannot represent data products rooted in customers, accounts, transactions, campaigns, products, or governed relationships. The metadata reference is deliberately landscape-wide.

## Runtime evidence at acceptance

The local POC runs from `/Users/tejad/wdcs/banking-configuration-runtime/development/frappe-bench`. Before adding the new app, both `http://development.localhost:8000` and `http://development.localhost:5174` returned HTTP `200`. The installed stack was Frappe `16.31.0`, Bench `5.31`, Python `3.14.2`, and `banking_dashboard` `0.3.0`.

This evidence supports the same-bench starting topology. It does not certify the new app, its migrations, or execution readiness; those require the implementation verification described in the plan.

## Follow-up gates

1. Install and migrate `ledger_data_configuration` on the local site without moving customer rows into Frappe.
2. Seed only fabricated Riverbend definitions and external manifests.
3. Verify publication immutability, checksums, metadata-target validation, and version pinning.
4. Expose readiness blockers through the Data Platform UI.
5. Keep Ask disabled for Q-017 until the full publication and executor contract passes.
