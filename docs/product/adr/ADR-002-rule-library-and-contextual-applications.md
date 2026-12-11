# ADR-002: Source-agnostic rules and contextual applications

- **Status:** Accepted
- **Date:** 2026-11-30
- **Owners:** Ledger product and engineering
- **Decision scope:** Rule Library, Rule Builder, version adoption, and publication evidence
- **Relationship:** refines ADR-001's rule-authoring/runtime assumptions and supersedes the DMN-conformance and external-executor assumptions in D-005 and D-008; ADR-001's app ownership and no-bank-rows boundary remain accepted

## Context

The first `ledger_data_configuration` model made a `Ledger Decision` carry both logic and source context: a concrete Source Binding, source field paths, a context-specific grain string, DMN XML, and examples. That shape can demonstrate one vertical, but it cannot become a safe rule library. The same business predicate used against two sources would be copied, and a copied rule has no single version, checksum, used-by graph, or isolated upgrade path.

The original documents also described the expression as DMN/FEEL and anticipated an external DMN engine. The implementation need is narrower. Ledger needs a deterministic authoring contract it can type-check and exercise with examples. It has not implemented DMN interchange, the full FEEL specification, hit-policy semantics, or production evaluation over bank rows. Claiming those capabilities would make the contract less precise.

## Decision

### `Ledger Decision` is a source-agnostic typed rule

The persisted DocType name remains `Ledger Decision` for continuity; the product calls it a **Rule**. A Rule owns:

- stable rule code and integer version;
- lifecycle state and canonical SHA-256 checksum;
- name and purpose;
- a source-agnostic logical grain that defines one rule evaluation unit;
- ordered, named inputs with Ledger logical types, cardinality, and required/nullability constraints;
- one or more ordered, named outputs with Ledger logical types and cardinality;
- one expression per output in the constrained Ledger FEEL subset;
- executable input/expected-output examples.

A Rule does not own a source binding, source field, metadata instance, data product, or execution placement. Its grain is part of the reusable contract, not a source reference.

### `Ledger Rule Application` adapts a Rule to context

A Rule Application owns:

- its own stable code, version, lifecycle, and checksum;
- the exact Rule document, rule version, and rule checksum;
- one exact contextual target, such as a published Source Binding or governed data-product stage, with its checksum and grain;
- a complete mapping from each Rule input to a binding field, typed constant, governed metadata reference, or named output of an exact-pinned upstream Rule Application;
- one contextual name and lineage label for every Rule output;
- executable examples that validate the adapter as well as the Rule.

The application is the only place where source fields and concrete context enter the rule workflow. Type, grain, and cardinality compatibility are checked at authoring time. A Rule cannot inspect values absent from its signature, and an application cannot silently cast, aggregate, explode, join, or otherwise change grain/cardinality.

### Applications compose as a version-pinned DAG

An upstream-output mapping stores `upstream_application` identity, version, checksum, and output name. That exact published output must match the downstream input's type, cardinality, and grain. A floating application code or `latest` pointer is invalid.

These mappings form a directed graph of exact Rule Application revisions. Validation and publication reject direct self-reference and every indirect cycle. The graph supplies deterministic topological order, dependency/impact evidence, and transitive Used by; it does not claim production row execution.

### Ledger FEEL is a bounded authoring subset

Ledger owns and versions the grammar, type system, null behavior, allowlisted functions, canonical serialization, and example evaluator described in `RULE_LIBRARY_CONTRACT.md`. The syntax is intentionally FEEL-inspired so readable expressions such as `value != null and value != ""` remain familiar.

This is not an OMG DMN conformance statement. Ledger does not store DMN XML for new Rule Library definitions, promise round-trip interchange with a DMN tool, or imply support for arbitrary FEEL expressions. There is no external executor dependency in this milestone. The evaluator executes fabricated authoring examples only; production evaluation of customer rows requires a separate future runtime contract.

### Executable examples are publication evidence

A Rule cannot publish unless its grain, complete input/output design, and every output expression type-check and at least one executable multi-output example passes. A Rule Application cannot publish until its exact Rule/context/upstream pins resolve, all input mappings are complete and type/grain/cardinality-compatible, all outputs are named, its dependency graph is acyclic, and at least one adapter example passes.

Examples are versioned content and participate in the checksum. They are contract evidence, not sample customer rows and not proof of data-product execution readiness.

### Published versions coexist

Multiple versions of the same Rule may remain Published simultaneously. Publishing v2 never edits or implicitly retires v1. Every Rule Application pins the Rule's stable identity, integer version, and canonical checksum. Every downstream data product pins the exact Rule Application checksum.

An upgrade is explicit and isolated:

1. create a new Draft version of the Rule Application;
2. choose the newer Published Rule version;
3. resolve any input/output, type, grain, or cardinality changes;
4. run Rule and application examples;
5. review the diff and upstream/downstream DAG impact;
6. publish the application version.

No sibling or downstream application moves. Every downstream `upstream_application` pin remains unchanged until its owner creates and publishes a compatible new version. Previous application and Rule versions remain available for lineage and reproducibility until explicitly retired under a future retention policy.

### The product surface is Library + Builder + Used by

- **Rule Library:** catalog of rules and all versions, with state, grain, typed input/output signature, checksum, example status, and usage counts.
- **Rule Builder:** grain selector, typed/cardinality-aware input and multi-output designer, per-output constrained expression authoring, diagnostics, examples, canonical diff, and publish gate.
- **Rule Application editor:** exact Rule/context/upstream selectors, the four approved mapping kinds, compatibility diagnostics, output naming, examples, DAG preview, and isolated upgrade workflow.
- **Used by / graph:** direct applications, exact upstream/downstream edges, and transitive data products grouped by pinned version, with upgrade availability but no bulk implicit mutation.

## Compatibility

Existing v1 `Ledger Decision` records, seeded Riverbend data, APIs, and behavior remain available on their legacy path. They are labeled Legacy v1 and are not silently reinterpreted as v2 Rules. The new contract is additive. A future migration may copy a v1 decision into a new Draft Rule plus Draft Rule Application, but it must preserve the original record and require review before publication.

## Acceptance case

The first acceptance uses only fabricated Riverbend contracts:

1. Publish `REQUIRED_IDENTIFIER-v1` at logical grain `SourceRow`, with input `value: Text? (One)`, outputs `present: Boolean (One)` and `normalized_value: Text? (One)`, and passing examples for a populated identifier, an empty string, and null.
2. Publish an Account application mapping `value` to Account Master `account_id`, pinned to the exact Rule and binding checksums, and name both contextual outputs.
3. Publish a Campaign Exposure application mapping `value` to Campaign Exposure `exposure_id`, pinned to the same exact Rule checksum, and name both contextual outputs.
4. Publish a downstream fabricated application whose Boolean input maps from the exact Account application identity, version, checksum, and `has_required_account_id` contextual output. Show the edge in the DAG/Used by views.
5. Prove publication rejects a mismatched grain, a One/Many cardinality mismatch, an unpinned upstream application, and an attempted cycle.
6. Publish `REQUIRED_IDENTIFIER-v2` alongside v1.
7. Upgrade only the Account application through a new application version. The Campaign Exposure and downstream applications must remain on their exact existing pins until explicitly upgraded, and the catalog must show both Rule versions and their distinct used-by sets.

This proves source-agnostic rule identity and grain, typed multi-output authoring, all contextual mapping boundaries, exact pinning, DAG safety, version coexistence, and isolated upgrade. It does not prove production execution.

## Consequences

### Positive

- Shared logic has one identity and one auditable version history.
- Context remains explicit, typed, and traceable rather than leaking into a supposedly reusable rule.
- Exact upstream edges make composed logic reviewable and cycle-safe.
- Upgrades can be assessed and adopted one consumer at a time.
- The product makes only the language and execution claims it can verify locally.
- Executable examples become durable publication evidence.

### Costs and constraints

- The new Rule Application definition and usage graph add another governed object.
- Grain and cardinality must be modeled explicitly; convenient implicit aggregation or scalar/list coercion is intentionally rejected.
- Version coexistence requires explicit retention and retirement policy later.
- A bounded language supports fewer expressions than full FEEL; unsupported constructs must fail clearly rather than fall through.
- Production row evaluation and scale characteristics remain unresolved and cannot be inferred from authoring-example performance.

## Ask boundary

Ask remains gated under D-011. A passing Rule or Rule Application is only one dependency signal. Ask requires a published data product, exact pins across its complete dependency graph, accepted external delivery evidence, an output contract, and an approved production execution path. The Rule Builder must never turn authoring examples into an answer presented as bank data.
