# Ledger — Data Platform Configuration Shapes

> Status: source/binding shapes remain exploratory; the Rule Library split is accepted under D-012…D-015 and ADR-002.
> What a bank configures, technology-agnostic. Uses the D-007 meta-model.
> Example bank, sources, codes and numbers are fabricated (Riverbend Bank).
> Prerequisite: metadata (entities, attributes, business-object relationships) already exists in Landscape.

```mermaid
flowchart LR
  subgraph S1["1 · Bring data in"]
    SRC["Source → Entity<br/>field mappings<br/>code maps"]
  end
  subgraph S2["2 · Make relations"]
    REL["data relationships<br/>bridges"]
  end
  subgraph S3["3 · Consumable outputs"]
    RU["Rule Library<br/>source-agnostic typed logic"] --> AP["Rule Applications<br/>exact contextual pins"]
    AP --> RO["Rollups"] --> ME["Measures"] --> OUT["Output"]
  end
  S1 --> S2 --> S3
```

## Step 1 — Bring data in

```yaml
source: card_activity
  entity: Transaction                      # ingested entity defined in metadata
  fields:
    amount:   { from: txn_amt,  type: money,     checks: [required, ">= 0"] }
    revenue:  { from: rev_amt,  type: money }
    account:  { from: acct_no,  type: id,        classification: PII }
    offer:    { from: promo_cd, via: code_map/riverbend_promo }     # code-mapped
    occurred: { from: txn_ts,   type: timestamp }

source: campaign_exposure
  entity: Exposure
  fields:
    customer: { from: cust_id,  type: id,        classification: PII }
    campaign: { from: camp_cd,  via: code_map/riverbend_campaign }
    arm:      { from: grp,      values: { T: treatment, H: holdout } }
    assigned: { from: assign_dt, type: date }

code_map: riverbend_promo
  C2H: Offer/CASH-200
  B15: Offer/APR-0-15
  T2X: Offer/TRAVEL-2X
```

## Step 2 — Make relations

```yaml
relationships:
  - kind: data                  # record ↔ record
    from: Transaction  to: Account   cardinality: many-to-one
    match: Transaction.account = Account.number

  - kind: data
    from: Account      to: Customer  cardinality: many-to-one
    match: Account.customer_id = Customer.id

  - kind: bridge                # record → business object
    from: Transaction  to: Offer
    match: Transaction.offer    # resolved via code map in step 1

  - kind: bridge
    from: Exposure     to: Campaign
    match: Exposure.campaign

  # business-object relationships already live in metadata, e.g.
  # Offer/CASH-200 → Product/Cash Rewards Card ; Campaign/Spring-CASH-200 → Offer/CASH-200
```

## Step 3 — Prepare consumable outputs

### Accepted v2 Rule Library shape

The Rule owns source-agnostic identity, logical grain, and typed/cardinality-aware input and output ports. Applications bind that contract to compatible contexts and compose through exact upstream pins:

```yaml
rule: REQUIRED_IDENTIFIER
  version: 1
  state: published
  grain: SourceRow
  inputs:
    value: { type: Text, cardinality: One, nullable: true }
  outputs:
    present: { type: Boolean, cardinality: One, nullable: false,
               expression: 'value != null and value != ""' }
    normalized_value: { type: Text, cardinality: One, nullable: true,
                        expression: 'if value != null and value != "" then value else null' }
  examples:
    - { inputs: { value: RB-A-100042 }, expected: { present: true, normalized_value: RB-A-100042 } }
    - { inputs: { value: "" }, expected: { present: false, normalized_value: null } }
    - { inputs: { value: null }, expected: { present: false, normalized_value: null } }
  checksum: sha256:<rule-v1-hash>

application: RIVERBEND_ACCOUNT_REQUIRED_IDENTIFIER
  context: { binding: RIVERBEND_ACCOUNT-v1, grain: SourceRow, checksum: sha256:<binding-hash> }
  rule: { code: REQUIRED_IDENTIFIER, version: 1, checksum: sha256:<rule-v1-hash> }
  inputs:
    value: { kind: BindingField, field: account_id, type: Text, cardinality: One }
  outputs:
    present: has_required_account_id
    normalized_value: normalized_account_id

application: RIVERBEND_EXPOSURE_REQUIRED_IDENTIFIER
  context: { binding: RIVERBEND_CAMPAIGN_EXPOSURE-v1, grain: SourceRow, checksum: sha256:<binding-hash> }
  rule: { code: REQUIRED_IDENTIFIER, version: 1, checksum: sha256:<rule-v1-hash> }
  inputs:
    value: { kind: BindingField, field: exposure_id, type: Text, cardinality: One }
  outputs:
    present: has_required_exposure_id
    normalized_value: normalized_exposure_id

application: RIVERBEND_ACCOUNT_IDENTIFIER_STATUS
  rule: { code: IDENTIFIER_STATUS, version: 1, checksum: sha256:<status-rule-hash> }
  inputs:
    identifier_present:
      kind: UpstreamRuleOutput
      upstream_application: { code: RIVERBEND_ACCOUNT_REQUIRED_IDENTIFIER,
                              version: 1, checksum: sha256:<account-application-hash> }
      output: has_required_account_id
      type: Boolean
      cardinality: One
```

The other approved input mapping kinds are typed `Constant` and exact governed `MetadataReference`. The downstream mapping above creates an exact application edge in the DAG. Type, grain, and `One`/`Many` cardinality must be compatible; no conversion is inferred. Direct or indirect cycles are rejected.

Both direct applications appear under `REQUIRED_IDENTIFIER-v1` in Used by, and the Account application's downstream edge appears in the DAG. Publishing v2 leaves v1 Published. Upgrading the Account application creates its next version; the Exposure and downstream applications remain reproducibly pinned until separately upgraded.

The expression is in the constrained Ledger FEEL authoring subset. Examples are evaluated to gate publication, but this shape does not claim DMN conformance or production execution over Riverbend rows. See `RULE_LIBRARY_CONTRACT.md`.

### Legacy v1 vertical shape (preserved for history)

The following source-bound rule/rollup/measure example describes the first vertical prototype. It remains readable but is not the reusable Rule Library contract:

```yaml
rule: acquired_account                     # row-level decision table
  on: Account
  hit_policy: first
  table:
    | days_from_exposure_to_open | days_to_first_txn | → acquired |
    | <= 90                      | <= 30             | true       |
    | -                          | -                 | false      |

rollup: revenue_12m                        # per entity
  on: Customer
  value: sum(Transaction.revenue)
  window: 12 months after Exposure.assigned
  scope: source

measure: revenue_per_customer              # across entities
  grain: [Offer, Exposure.arm]
  value: avg(Customer.revenue_12m)

measure: incremental_net_revenue
  grain: [Offer]
  value: (revenue_per_customer[arm=treatment] - revenue_per_customer[arm=holdout])
         * count(Customer[arm=treatment])
         - Offer.cost * count(Account[acquired_account = true])

output: Q-017 Incremental net revenue per offer
  grain: Offer
  parameters: { quarter: required }
  filter: Campaign.quarter = :quarter
  columns: [Offer, treated_customers, holdout_customers, acquired_accounts,
            incremental_revenue, cost, incremental_net_revenue]
  evidence: lineage                         # every cell traces back to rules → sources
  lifecycle: draft → in_review → approved
```

### What the output looks like

| Offer | Treated | Holdout | Acquired | Incr. revenue | Cost | **Incr. net** | Evidence |
|---|---|---|---|---|---|---|---|
| CASH-200 | 95,000 | 5,000 | 4,100 | $1.31M | $0.87M | **+$0.44M** | Q-017 v1 · run r-0001 |
| APR-0-15 | 47,500 | 2,500 | 2,300 | $0.52M | $0.61M | **−$0.09M** | Q-017 v1 · run r-0001 |
| TRAVEL-2X | 28,500 | 1,500 | 1,200 | $0.48M | $0.22M | **+$0.26M** | Q-017 v1 · run r-0001 |

Run record footer: `computed on 170,980 of 171,000 customers · 20 ERR/null in acquired_account (D-006)`
