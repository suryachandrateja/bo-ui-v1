# Bank of America public catalog demo

`bofa_public_demo.py` is an opt-in, idempotent Frappe fixture for the Ledger demo
deployment. It translates public Bank of America product, offer, pricing,
program, disclosure, and transition evidence into Ledger's five main business
object kinds.

It deliberately contains no customer or applicant records. Optional internal
IDs, owners, approvals, retention controls, strategy IDs, risk applicability,
and change tickets exist in the metadata contract but remain blank.

## Dataset

- Dataset ID: `BOFA_PUBLIC_DEMO_2026`
- Observed on: `2026-10-29`
- Five Object Types, six named business objects
- 247 published metadata fields and five Draft-only pricing-governance fields
- Nine Audience / Business Capability values
- Seven Relationship Definitions and seven governed edges
- One `ANY` audience lens: `Consumer Cards — Acquisition & Rewards`
- One real transition: `Preferred Rewards®` → `BofA Rewards™`

The Pricing Object Type is published first and used by the pricing object. An
additive Draft is then opened with blank internal pricing-governance fields.
This makes the Published/Draft catalog selector demonstrable without asserting
any private bank data.

## Public sources

- [Customized Cash Rewards product page](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/)
- [Official offer, rate, and fee disclosure](https://secure.bankofamerica.com/apply-now-services/credit-cards/rest/get-disclosures/v1/usa/show-in-browser?cId=4079158&isMobile=true&locale=en_US&poCd=4V)
- [Cash-back category choices](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/cash-back-category-choices/)
- [Customized Cash Rewards card agreement](https://www.bankofamerica.com/content/documents/creditcard/bank_of_america_customized_cash_rewards_english.pdf)
- [BofA Rewards](https://info.bankofamerica.com/en/rewards/bofa-rewards)
- [BofA Rewards transition announcement](https://newsroom.bankofamerica.com/content/newsroom/press-releases/2026/02/new-bofa-rewards--program-to-reach-millions-more-clients-with-ex.html)

## Production execution

The reviewed production path bind-mounts this file read-only into an ephemeral
backend container. It does not deploy an image or copy code into a live
container. The `/bin/bash` entrypoint override is required because the image's
default entrypoint rewrites the shared `sites/assets` path.

Run `preflight`, create a database backup, run `ensure`, run `audit`, then run
`ensure` and `audit` a second time. The second `ensure` must report
`mutation_count: 0`.

The production site is `ledger.local`. Use all production Compose overlays and
the existing `/opt/ledger/production.env`; never start dependencies for this
one-off operation (`--no-deps --pull never --rm`).

## Removal

`cleanup_manifest()` is read-only and returns the exact stable codes, resolved
node IDs, and required deletion order. It never deletes data. Cleanup requires
separate approval and must verify both manifest membership and the
`source_dataset_id = BOFA_PUBLIC_DEMO_2026` marker before removing anything.

The IDs, generated schema names, pre-seed backup paths, source checksum, and
verified cleanup order from the production application are recorded in
`bofa_public_demo.cleanup.json`. That file is a recovery record, not an
executable deletion script.

The safe order is edges, lens, assignments/content/nodes, relationship schemas,
Object Type schemas, unused classification values, unused Program references,
and finally the `Disclosure` kind only if the fixture created it and it is no
longer used.
