# Future iterations

## Deployment hardening: POST-only mutation APIs

**Status:** Deferred — required before public or customer-facing deployment

Audit all Frappe whitelisted API methods and restrict every state-changing
operation to `POST`. The currently identified methods include identity creation,
identity enablement, access grant/revocation, and the legacy Offer, Product, and
Program creation endpoints. Add HTTP-level coverage proving that `GET` is
rejected and that mutations require authentication and CSRF protection.

## Revision-persisted generated metadata

**Status:** Deferred

Content and assessment rules should eventually support metadata automation rather
than serve as another form of object validation. A rule would inspect existing
metadata and populate other metadata fields—for example, an offer's distribution
channels could drive a generated classification or system code.

### Decisions recorded

- Generated values belong to the business object's content and are stored in
  each object revision.
- This capability remains separate from platform validation and metadata
  governance policies.
- Rule evaluation, generated-field authoring, and their UI are outside the
  current scope.
- Generated fields should eventually have a distinct filling experience rather
  than appear indistinguishable from manually entered fields.

### Questions for the future design

- When rules run or re-run as source metadata changes.
- How the UI distinguishes source, manually entered, and generated values.
- Whether a user may override a generated value and how conflicts are resolved.
- What rule identity, version, and input provenance must be retained with a
  revision so a generated value can be explained later.
- How stale generated values are detected before a revision is published.

## Production runtime for Rule Applications

**Status:** Deferred — deliberately outside the Rule Builder contract

ADR-002 and `docs/product/RULE_LIBRARY_CONTRACT.md` cover typed authoring,
executable examples, publication, exact pins, and isolated upgrades. They do not
select an engine or claim execution over customer rows. A production-runtime
proposal must independently define:

- how an exact Rule Application checksum is resolved and verified;
- how exact upstream-application pins are loaded in acyclic topological order;
- how runtime values preserve declared type, grain, and `One`/`Many`
  cardinality without implicit conversion;
- row, group, and window semantics for each supported application context;
- null/error behavior, resource limits, determinism, and observability;
- delivery/result lineage and reconciliation to the pinned configuration graph;
- performance and isolation requirements without moving bank rows into Frappe;
- how the runtime's supported Ledger FEEL contract revision is advertised;
- evidence required before a data product can become Ask-ready.

DMN interoperability is not implied. If a customer requires it, design and test
an explicit import/export adapter against a named DMN version.

## Legacy v1 Rule migration and version retention

**Status:** Deferred — v1 remains preserved on its legacy path

Legacy source-bound `Ledger Decision` records remain readable. A later migration
may copy one into a Draft source-agnostic Rule and a Draft contextual Rule
Application, but must not rewrite or delete the original. Before enabling bulk
migration, define logical-grain extraction, multi-output signature extraction,
constrained-expression review, exact application/upstream pins, checksum lineage,
failure handling, and owner approval.

Also define a retention/retirement policy for coexisting Published Rule versions.
Exact pins and historical lineage must remain resolvable even after a version is
no longer available for new applications.
