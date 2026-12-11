# Ledger Rule Library contract brief

> **Status:** Accepted, contract revision 2 (2026-11-30)
>
> **Authority:** ADR-002 and DISCOVERY_LOG D-012…D-015
>
> **Purpose:** define the product contract independently of Frappe DocType layout, Vue components, or a future production runtime

## 1. Scope

This contract covers authoring, testing, publishing, cataloging, adopting, and upgrading reusable typed rules. It defines two records:

- **Rule** — source-agnostic logic (`Ledger Decision` in persisted naming).
- **Rule Application** — a contextual, exact-version adapter (`Ledger Rule Application`).

It does not define ingestion, storage of bank rows, bulk rule execution, scheduling, result materialization, DMN interchange, or Ask answers.

## 2. Rule contract

A Rule revision has this logical shape:

```yaml
rule_code: REQUIRED_IDENTIFIER
version: 1
state: Draft | Published | Retired
label: Required identifier
purpose: True when a required identifier is present.
contract_revision: 2
grain: SourceRow
inputs:
  - name: value
    type: Text
    cardinality: One
    nullable: true
outputs:
  - name: present
    type: Boolean
    cardinality: One
    nullable: false
    expression: value != null and value != ""
  - name: normalized_value
    type: Text
    cardinality: One
    nullable: true
    expression: if value != null and value != "" then value else null
examples:
  - name: populated
    inputs: { value: RB-A-100042 }
    expected: { present: true, normalized_value: RB-A-100042 }
  - name: empty
    inputs: { value: "" }
    expected: { present: false, normalized_value: null }
  - name: null
    inputs: { value: null }
    expected: { present: false, normalized_value: null }
checksum: sha256:<canonical-content-hash>
```

Normative invariants:

1. `(rule_code, version)` is unique and immutable after publication.
2. The logical grain is required and source-agnostic. It defines one evaluation unit; it is not a Source Binding reference.
3. Input names are unique and ordered. Each declares a logical type, `One` or `Many` cardinality, and nullability. Output names are unique and ordered under the same typed/cardinality contract.
4. At least one output is required. Every output owns a constrained expression whose static result matches that output's type, cardinality, and nullability. Expressions may reference only declared inputs.
5. Rule content contains no source binding, source field, metadata instance, product, credential, or external locator.
6. At least one executable example is required; every example supplies all required inputs and expected values for every output.
7. Published versions are immutable and checksum-addressed. Multiple versions for one `rule_code` may be Published concurrently.

## 3. Rule Application contract

A Rule Application revision has this logical shape:

```yaml
application_code: RIVERBEND_ACCOUNT_REQUIRED_IDENTIFIER
version: 1
state: Draft | Published | Retired
context:
  kind: SourceBinding
  reference: RIVERBEND_ACCOUNT-v1
  checksum: sha256:<source-binding-hash>
  grain: SourceRow
rule_pin:
  rule_code: REQUIRED_IDENTIFIER
  version: 1
  checksum: sha256:<rule-v1-hash>
input_mappings:
  - input: value
    kind: BindingField
    binding:
      reference: RIVERBEND_ACCOUNT-v1
      checksum: sha256:<source-binding-hash>
    field: account_id
    value_type: Text
    cardinality: One
output_mappings:
  - rule_output: present
    contextual_name: has_required_account_id
  - rule_output: normalized_value
    contextual_name: normalized_account_id
examples:
  - name: account identifier mapped
    context: { account_id: RB-A-100042 }
    expected: { has_required_account_id: true, normalized_account_id: RB-A-100042 }
checksum: sha256:<canonical-application-hash>
```

Normative invariants:

1. An application pins one existing Published Rule by code, version, and checksum. A code/version match with a checksum mismatch is invalid.
2. It maps every Rule input exactly once. Extra mappings are invalid.
3. Approved mapping kinds are `BindingField`, typed `Constant`, governed `MetadataReference`, and `UpstreamRuleOutput`.
4. `BindingField` pins the binding version/checksum and names one field. `MetadataReference` pins the governed reference/revision/checksum. `UpstreamRuleOutput` pins `upstream_application` identity, version, checksum, and output name. None may float to `latest`.
5. A mapped value must be compatible with the Rule input's type, nullability, cardinality, and grain. No implicit cast, aggregation, explode, join, or grain conversion is allowed.
6. Every Rule output is exposed exactly once under a contextual name. Type, cardinality, and grain are inherited and cannot be overridden.
7. The context and all referenced definitions are exact-version checksum pins.
8. Application examples execute the mapping against fabricated context/upstream outputs, then execute the pinned Rule example evaluator. No bank row is stored.
9. Published applications are immutable and checksum-addressed.

An upstream mapping has this minimum shape:

```yaml
- input: identifier_present
  kind: UpstreamRuleOutput
  upstream_application:
    application_code: RIVERBEND_ACCOUNT_REQUIRED_IDENTIFIER
    version: 1
    checksum: sha256:<application-v1-hash>
  output: has_required_account_id
  value_type: Boolean
  cardinality: One
```

## 4. Compatibility and DAG composition

Compatibility is explicit and checked before examples run:

- **Type:** source and destination logical types must match, except for conversions represented by a separately authored Rule. The application does not cast.
- **Cardinality:** `One` maps only to `One`; `Many` maps only to `Many`. Aggregation, flattening, and broadcasting require explicit governed logic.
- **Grain:** the Rule grain, application invocation grain, binding/upstream output grain, and downstream input grain must be compatible under the declared grain contract. The initial contract requires the same grain identity; labels or field names never imply conversion.
- **Nullability:** a nullable value cannot map to a required non-null input unless an explicit upstream Rule produces a non-null contract.

Each `UpstreamRuleOutput` creates a directed edge from the exact upstream application revision to the downstream application revision. The configuration graph must be acyclic. Save/validation reports cycle paths; publication rejects direct self-reference and indirect cycles. A deterministic topological order is configuration evidence only, not a production execution claim.

## 5. Ledger FEEL subset

"Ledger FEEL" names Ledger's bounded authoring syntax. Similarity to FEEL is a readability choice, not a conformance claim.

The contract revision controls the accepted capabilities. The initial subset is:

| Construct | Accepted form |
|---|---|
| Literals | text, finite decimal number, `true`, `false`, `null`, typed date/datetime literals when the active type capability enables them |
| References | declared input name only |
| Comparison | `=`, `!=`, `<`, `<=`, `>`, `>=` for compatible types |
| Boolean | `and`, `or`, `not` on Boolean operands |
| Arithmetic | `+`, `-`, `*`, `/` on compatible numeric types |
| Conditional | `if <Boolean> then <value> else <value>` with compatible branch types |
| Functions | only functions explicitly allowlisted by the active contract revision |
| Grouping | parentheses |

The subset rejects undeclared names, object/property traversal, arbitrary function calls, assignment, mutation, I/O, network access, current time, randomness, unbounded iteration, embedded SQL/Python/JavaScript, and unsupported FEEL or DMN constructs.

Null behavior is explicit:

- equality and inequality may compare with `null`;
- arithmetic and ordering with `null` produce `null` only when the statically inferred result and declared output permit it, otherwise validation fails;
- Boolean operators and an `if` condition require non-null Boolean operands;
- a required, non-null output may never evaluate to `null` in a publication example.

The parser produces a typed abstract syntax tree. Canonical serialization of that tree, not editor whitespace, participates in the checksum. The Builder must show unsupported syntax as an error; it must never pass an expression through to an unspecified evaluator.

## 6. Publication gates

### Rule

Publication succeeds only when:

- identity and version are valid;
- grain is declared;
- all inputs and one or more outputs have supported types, cardinalities, and nullability;
- every output expression parses and type-checks under the declared contract revision;
- no forbidden or undeclared construct appears;
- at least one executable example exists and all saved examples pass;
- canonical content produces a SHA-256 checksum;
- the author has publish permission.

### Rule Application

Publication succeeds only when:

- the Rule pin resolves to the exact Published checksum;
- the context pin resolves to an exact eligible checksum;
- binding, metadata, and upstream-application pins resolve exactly;
- mappings are complete, unique, and type/grain/cardinality-compatible without implicit conversion;
- every Rule output has one valid contextual name;
- the exact application dependency graph is acyclic;
- at least one application example exists and all examples pass through mapping and Rule evaluation;
- canonical application content produces a SHA-256 checksum;
- the author has publish permission.

Examples and mappings are checksum content. Publication timestamps, display-only usage counts, and editor layout are not.

## 7. Catalog, Builder, and Used by

### Rule Library catalog

The catalog exposes stable rule code, label, all versions, state, grain, complete input/output signature, contract revision, checksum, example pass count, direct application count, and transitive application/data-product count. It defaults to Published versions but can show Draft, Retired, and Legacy v1 records explicitly.

### Rule Builder

The Builder supports Draft creation, grain selection, typed/cardinality-aware input and multi-output editing, one constrained expression per output, parse/type diagnostics, executable multi-output examples, canonical diff, and publish. Published content is read-only. "New version" copies content into a new Draft without changing the source revision.

### Used by

Used by is computed from exact pins and groups consumers by Rule version. It shows:

- direct Rule Applications with their version, state, context, and pinned checksum;
- exact upstream and downstream application edges, named ports, and DAG paths;
- transitive data products and their pinned application versions;
- available newer Rule versions;
- whether an application can upgrade without mapping changes.

Usage is evidence, not editable denormalized metadata.

## 8. Isolated upgrade protocol

1. Select one Published Rule Application from Used by.
2. Create its next Draft version.
3. Change the pin to a newer Published Rule checksum.
4. Resolve added, removed, renamed, or retyped inputs/outputs and every grain/cardinality change explicitly.
5. Run Rule and application examples.
6. Review the signature, expressions, mappings, exact upstream/downstream pins, DAG, and transitive-used-by diff.
7. Publish the application revision.

No other application or data product changes. Downstream applications remain pinned to the old application revision until separately upgraded. A data product adopts the new application through its own reviewed exact-pin update.

## 9. Legacy v1 compatibility

Legacy v1 decisions may contain source bindings, grain, DMN XML, and the original test rows. Their existing records, APIs, and behavior remain available on the legacy path. The catalog labels them `Legacy v1`; the v2 Builder does not reinterpret or edit them under the new contract.

Conversion is copy-only:

1. copy source-independent logic and its reviewed logical grain into a new Draft Rule;
2. copy the concrete source binding, input paths, and contextual output names into a new Draft Rule Application;
3. convert examples and review the constrained expression;
4. publish only after v2 gates pass;
5. retain the v1 record for history.

There is no automatic reinterpretation, checksum reuse, or in-place migration.

## 10. Riverbend acceptance

The minimum end-to-end acceptance is:

- `REQUIRED_IDENTIFIER-v1` at `SourceRow` grain is Published with typed `value: Text? (One)`, `present: Boolean (One)` and `normalized_value: Text? (One)` outputs, three passing fabricated examples, and a checksum;
- Account Master `account_id` and Campaign Exposure `exposure_id` are two Published Rule Applications pinned to that same Rule checksum, exact binding checksums, and compatible `SourceRow` grain;
- a downstream fabricated application maps one input from the exact Account application version/checksum and named `has_required_account_id` contextual output;
- the Library shows v1 once, while Used by/DAG shows both direct contexts and the exact downstream edge;
- invalid grain, `One`/`Many` cardinality, floating upstream pin, and cycle fixtures are rejected;
- `REQUIRED_IDENTIFIER-v2` can be Published while v1 remains Published;
- only the Account application is upgraded through a new application version;
- the Campaign Exposure and downstream applications remain on their exact old pins until explicitly upgraded;
- Used by shows the split accurately and neither application changes implicitly;
- all values and examples are visibly fabricated Riverbend data.

## 11. Ask gate

Rule and application publication are necessary configuration evidence, not sufficient execution evidence. Ask remains disabled until the selected data product and its complete transitive dependency graph are exact-version published, delivery evidence is accepted, an output contract exists, and a production execution path is approved. Authoring-example results must never be displayed as answers over bank data.
