# Offer Type Administration API Requirements

> **Template binding:** Offer Type is the first binding of the generic Object Type
> Administration contract. The backend must implement each capability once with
> `object_kind` as a required discriminator. Product Type and Program Type reuse
> the same aggregate services, revision lifecycle, permissions, registries,
> errors, and APIs; only their installed object-kind binding differs.

## 1. Purpose

The `banking_dashboard` Frappe app must provide a stable, permission-aware API
for administering Offer Types and every configuration area needed by the Offer
Type workspace:

- Groups and Fields;
- Statuses and lifecycle actions;
- Mappings and export profiles;
- Connections;
- Widgets;
- audit history, validation, versioning, and publication.

This is a backend contract. It does not prescribe the Vue page layout. The API
must be usable by the current frontend, another first-party client, automation,
or an authenticated integration without depending on Frappe Desk internals.

The UI term is **Offer Type**. The backend should implement the contract on the
generic `BankObjectType` aggregate with `object_kind = "Offer"` so the same
capabilities can later serve Product Types and Program Types.

## 2. Product Boundary

Offer creation and Offer Type administration are separate workflows.

```text
Offer Type administration
  -> define and publish reusable configuration

Create Offer
  -> choose a published, enabled Offer Type
  -> enter Offer Code
  -> create a Draft Offer
  -> render the published type configuration
```

The runtime `create_offer` API must remain type-first and simple. Complexity
belongs in the administration APIs defined by this document.

## 3. Existing Backend Foundation

The current backend already provides:

- `BankObjectType` identity, enablement, schema version, statuses, and mappings;
- `BankObjectTypeGroup` with ordered, enabled, repeatable groups;
- `BankObjectTypeField` with typed fields and configuration-rule storage;
- materialized Frappe child DocTypes and typed columns for configured metadata;
- runtime `BankOffer`, `BankProduct`, and `BankProgram` DocTypes;
- type-first object creation and metadata read/save methods.

These structures should be evolved rather than replaced. The current generic
Frappe `/api/resource` endpoints remain useful for diagnostics and System
Manager administration, but they are not the supported domain contract for the
Offer Type workspace. The domain APIs below must provide aggregate validation,
permissions, concurrency control, stable error responses, and safe schema
materialization.

## 4. Goals

The backend must:

1. Expose complete Offer Type configuration through documented APIs.
2. Make every visible setting operational; no stored-but-ignored controls.
3. Keep published configuration safe while runtime Offers exist.
4. Enforce permissions and lifecycle rules on the server.
5. Support atomic ordering and enable/disable operations.
6. Preserve existing metadata values when configuration is disabled or retired.
7. Return audit metadata needed by administrative tables.
8. Provide deterministic validation and field-level errors.
9. Remain tenant-isolated through the Frappe site boundary.
10. Use the same contract for UI, automation, and integration clients.

## 5. Non-Goals

This requirement does not authorize:

- arbitrary Python, JavaScript, SQL, or Jinja execution from configuration;
- destructive removal of published columns or runtime values;
- direct status mutation that bypasses transition policy;
- cross-site data access;
- arbitrary frontend component upload through Widgets;
- replacement of the existing type-first runtime Offer creation contract.

## 6. Actors And Permissions

The app must define or map these capabilities to Frappe Roles:

| Capability | Default role |
|---|---|
| Read published Offer Types | `Offer Type Viewer` |
| Create and edit draft Offer Types | `Offer Type Designer` |
| Validate drafts | `Offer Type Designer` |
| Publish, retire, or restore Offer Types | `Offer Type Publisher` |
| Administer adapters and widget registry | `System Manager` |

`System Manager` retains full access. Deployments may assign equivalent custom
roles, but the backend must check capabilities on every method. Hiding a button
in the frontend is not permission enforcement.

Runtime Offer edit and status-transition permissions are configured per Offer
Type and are separate from Offer Type administration permissions.

## 7. Aggregate And Versioning Model

### 7.1 Offer Type aggregate

An Offer Type response must contain:

```json
{
  "name": "BC_Offer_Template",
  "type_code": "BC_Offer_Template",
  "type_name": "BC Offer Template",
  "object_kind": "Offer",
  "definition_state": "Draft",
  "enabled": true,
  "schema_version": 3,
  "default_code_prefix": "OFF",
  "groups": [],
  "statuses": [],
  "mapping_profiles": [],
  "connections": [],
  "widgets": [],
  "audit": {
    "created_at": "2026-08-21T14:00:00Z",
    "created_by": "Administrator",
    "updated_at": "2026-08-21T15:00:00Z",
    "updated_by": "Administrator"
  }
}
```

### 7.2 Definition lifecycle

Offer Type definition lifecycle is distinct from runtime Offer statuses.

| State | Required behavior |
|---|---|
| `Draft` | Editable by designers and never selectable for new Offers |
| `Published` | Selectable when enabled; configuration is immutable as a revision |
| `Retired` | Not selectable for new Offers; existing Offers remain readable |

Editing a published type must create or resume a draft revision. Publishing a
valid draft atomically materializes its schema and advances `schema_version`.
The published revision remains active if publication fails.

Runtime Offers must retain the Offer Type name and the published
`schema_version` used when they were created or last migrated.

### 7.3 Concurrency

Every mutation must accept `expected_modified` or an equivalent revision token.
If the aggregate changed since the client read it, the method must return HTTP
409 with `OFFER_TYPE_CONFLICT`; it must not silently overwrite another user's
work.

Create, clone, publish, and transition methods must accept an idempotency key so
safe client retries do not create duplicates.

## 8. Common API Contract

Methods should live under:

```text
banking_dashboard.object_type_api
```

All methods must:

- require an authenticated Frappe session or API-token authentication;
- use Frappe's CSRF protection for session-authenticated mutations;
- enforce site and DocType permissions;
- return JSON under Frappe's standard `message` envelope;
- use UTC ISO-8601 timestamps;
- return stable identifiers separately from display labels;
- reject unknown properties rather than silently ignoring them;
- commit each mutation atomically;
- log the actor, timestamp, request ID, and affected aggregate.

### 8.1 Success payload

```json
{
  "data": {},
  "schema_version": 3,
  "warnings": []
}
```

### 8.2 Error payload

Domain errors must expose a stable machine-readable structure even when Frappe
also returns its standard exception fields:

```json
{
  "code": "OFFER_TYPE_VALIDATION_FAILED",
  "message": "Offer Type could not be published.",
  "field_errors": [
    {
      "path": "statuses[1].is_default",
      "code": "DEFAULT_STATUS_REQUIRED",
      "message": "Exactly one enabled status must be the default."
    }
  ],
  "request_id": "01J5..."
}
```

Required HTTP semantics:

| Status | Meaning |
|---|---|
| 400 | malformed payload or unsupported operation |
| 401 | unauthenticated |
| 403 | authenticated but not permitted |
| 404 | aggregate or child record does not exist |
| 409 | concurrency, duplicate key, or incompatible published-state conflict |
| 422 | well-formed payload failed domain validation |

### 8.3 Listing conventions

All list methods must support:

- cursor-based pagination;
- bounded `page_size` with a server maximum;
- search by code and display name;
- documented filters such as state and enabled flag;
- allow-listed sorting only;
- total count when it can be returned without an unbounded query.

## 9. Offer Type Identity APIs

| Method | HTTP | Purpose |
|---|---|---|
| `list_object_types` | GET | List/search/filter Offer Types |
| `get_object_type` | GET | Return a complete aggregate or requested sections |
| `create_object_type` | POST | Create a new draft Offer Type |
| `update_object_type` | POST | Update draft identity and policies |
| `clone_object_type` | POST | Create a new draft from an existing revision |
| `validate_object_type` | POST | Validate without publishing or changing runtime schema |
| `publish_object_type` | POST | Atomically publish and materialize a valid draft |
| `retire_object_type` | POST | Prevent new use while preserving existing Offers |
| `restore_object_type` | POST | Restore an eligible retired published revision |

Every method must require or return `object_kind`. The first frontend release
will call these methods with `object_kind = "Offer"`.

`get_object_type` must accept a `sections` list so the frontend can request the
whole aggregate or only `identity`, `groups`, `statuses`, `mappings`,
`connections`, `widgets`, or `audit`.

## 10. Groups And Fields APIs

### 10.1 Group model

Each group must include:

- stable `group_id`;
- friendly name and immutable published `database_name`;
- integer `display_order`;
- instructions and color;
- enabled and repeatable flags;
- field count;
- audit metadata;
- safe-use metadata indicating whether runtime values exist.

### 10.2 Field model

Each field must include:

- stable `field_id`;
- friendly name and immutable published `field_key`;
- integer `display_order`;
- enabled flag and instructions;
- data type and source type;
- structured source configuration;
- static-required flag and conditional required rule;
- visibility rule;
- unique-identifier flag;
- audit metadata.

Supported data types must include the current Frappe-compatible types:

```text
Data, Small Text, Long Text, Int, Float, Currency, Check,
Date, Datetime, Select, Link, User, JSON
```

The API must use canonical values while returning a display label for clients.
For example, `Select` may be displayed as `Single Select Dropdown`.

### 10.3 Field sources

`source_type` must be operational, not descriptive. Supported source types and
their required configuration are:

| Source type | Required behavior |
|---|---|
| `Manual` | Direct user entry |
| `StaticOptions` | Server-validated ordered options |
| `DocType` | Permission-filtered lookup against an allow-listed Frappe DocType |
| `Connection` | Values resolved through a configured Offer Type connection |
| `Rule` | Value or options resolved by the safe rule engine |
| `ContentBlock` | Reference to an allow-listed content entity |
| `User` | Permission-filtered Frappe user lookup |
| `Group` | Permission-filtered role/group lookup |
| `LinkColumn` | Value linked to another configured field |

Source configuration must be structured JSON with a schema specific to the
source type. The backend must not rely on an overloaded newline string for
non-static sources.

### 10.4 Rule semantics

Required and visibility rules must use a documented, versioned declarative
expression schema. Rules must be validated on write and evaluated by the
backend during Offer validation. The API must not accept executable code.

The response must include enough rule metadata for the frontend to provide
matching immediate feedback, but the server remains authoritative.

### 10.5 Methods

| Method | HTTP | Purpose |
|---|---|---|
| `list_groups` | GET | Return ordered groups for a revision |
| `create_group` | POST | Add a group to a draft |
| `update_group` | POST | Update editable group configuration |
| `reorder_groups` | POST | Atomically assign the complete group order |
| `set_group_enabled` | POST | Enable/disable without deleting values |
| `delete_group` | POST | Delete only when unpublished and unused |
| `list_fields` | GET | Return ordered fields for a group |
| `create_field` | POST | Add a field to a draft group |
| `update_field` | POST | Update editable field configuration |
| `reorder_fields` | POST | Atomically assign the complete field order |
| `set_field_enabled` | POST | Enable/disable without dropping its column |
| `delete_field` | POST | Delete only when unpublished and unused |
| `search_field_options` | GET | Resolve paginated options using field source policy |

Reorder methods must receive the complete ordered list of stable IDs, reject
duplicates or omissions, and update all rows in one transaction.

Disabling a group or field must hide it from new editing while retaining its
generated table/column and all existing values. Published keys cannot be
renamed in place.

## 11. Statuses And Lifecycle APIs

### 11.1 Status model

Each runtime Offer status must include:

- stable `status_id` and status name;
- optional status group;
- color;
- display order;
- default and enabled flags;
- `offers_editable` flag;
- roles allowed to edit Offers in this status;
- roles allowed to leave or enter the status;
- required-field validation policy;
- zero or more transition actions;
- audit metadata.

Exactly one enabled status must be the default.

### 11.2 Transition action model

Each action must include:

- stable action code and display label;
- source status and target status;
- allowed roles;
- confirmation policy and confirmation text;
- whether all required and conditional rules must pass;
- optional registered server handler from an allow-list;
- enabled flag and display order.

Configuration must never contain an arbitrary import path or executable code.
Registered handlers are installed code selected by a stable handler key.

### 11.3 Enforcement

The backend must:

- reject a status not enabled for the Offer Type;
- prevent direct status writes outside the transition method;
- enforce edit roles and `offers_editable` during every Offer mutation;
- enforce transition roles and configured source/target pairs;
- evaluate required and conditional field rules before guarded transitions;
- write an immutable transition audit event;
- use optimistic concurrency to prevent double transitions.

### 11.4 Methods

| Method | HTTP | Purpose |
|---|---|---|
| `list_statuses` | GET | Return ordered statuses and actions |
| `create_status` | POST | Add a status to a draft revision |
| `update_status` | POST | Update status policy |
| `reorder_statuses` | POST | Atomically set status order |
| `set_status_enabled` | POST | Enable/disable with usage validation |
| `delete_status` | POST | Delete only when unpublished and unused |
| `create_status_action` | POST | Add an allowed transition |
| `update_status_action` | POST | Update transition policy |
| `delete_status_action` | POST | Remove an unused draft action |
| `get_available_offer_actions` | GET | Return actions the current user may perform |
| `transition_offer` | POST | Execute one permitted runtime transition |

The normal Offer update endpoint must reject clients that attempt to bypass
`transition_offer` by changing `status` directly.

## 12. Mappings And Export Profiles APIs

### 12.1 Model

The backend must distinguish:

1. a reusable `BankExportProfile` describing a target format and adapter; and
2. Offer Type mapping entries associating source fields with profile paths.

Each mapping entry must include:

- stable mapping ID and display name;
- associated export profile;
- source group and field stable IDs;
- target path;
- optional declarative transform;
- enabled flag and audit metadata.

Transforms must use a documented safe DSL. They may not evaluate arbitrary
Python or JavaScript.

### 12.2 Methods

| Method | HTTP | Purpose |
|---|---|---|
| `list_mapping_profiles` | GET | List mappings and associated export profiles |
| `create_mapping_profile` | POST | Create draft mapping configuration |
| `update_mapping_profile` | POST | Update profile association and metadata |
| `delete_mapping_profile` | POST | Delete only when unpublished and unused |
| `upsert_mapping_entries` | POST | Atomically replace validated entries |
| `validate_mapping_profile` | POST | Validate paths, sources, and transforms |
| `preview_mapping` | POST | Produce a redacted preview without delivery |
| `export_offer` | POST | Build an export for an authorized Offer/profile |

Publishing an Offer Type must fail when an enabled mapping references a missing
or disabled group, field, profile, adapter, or invalid target path.

## 13. Connections APIs

### 13.1 Model

Add an Offer Type-owned connection model. A connection must include:

- stable `connection_id`, code, and display name;
- target business-object kind or allow-listed DocType;
- relationship cardinality (`One` or `Many`);
- source and target key configuration;
- declarative filters and sort policy;
- display order and enabled flag;
- audit metadata.

A connection is not equivalent to a generic Frappe Link field. It describes a
reusable relationship that fields and the Connections widget can query.

### 13.2 Methods

| Method | HTTP | Purpose |
|---|---|---|
| `list_connections` | GET | Return ordered Offer Type connections |
| `create_connection` | POST | Add a connection to a draft revision |
| `update_connection` | POST | Update relationship configuration |
| `reorder_connections` | POST | Atomically set display order |
| `set_connection_enabled` | POST | Enable/disable safely |
| `delete_connection` | POST | Delete only when unpublished and unreferenced |
| `search_connection_targets` | GET | Permission-filtered target lookup |
| `get_offer_connections` | GET | Resolve connected records for a runtime Offer |

Connection queries must apply target DocType permissions, tenant isolation,
bounded pagination, allow-listed filters, and query timeouts.

## 14. Widgets APIs

### 14.1 Model

Widgets are selected from a server-owned registry. Initial registry keys are:

```text
connections
files
notes_comments
```

Each Offer Type widget configuration must include:

- registry key and display name;
- display order;
- enabled flag;
- structured, schema-validated settings;
- optional visibility roles;
- audit metadata.

Configuration cannot upload or execute arbitrary frontend components.

### 14.2 Methods

| Method | HTTP | Purpose |
|---|---|---|
| `list_available_widgets` | GET | Return registry capabilities and setting schemas |
| `list_object_type_widgets` | GET | Return ordered configuration for an Offer Type |
| `update_object_type_widgets` | POST | Atomically update order, enablement, and settings |
| `get_offer_widget_data` | GET | Return permission-filtered data for one runtime widget |

Files and notes/comments may use Frappe's standard document services internally,
but per-type enablement and role visibility must be enforced by these domain
APIs as well as the frontend.

## 15. Audit APIs

Every root and child response must include creation and last-modification actor
and timestamp. The backend must retain append-only events for:

- draft creation and cloning;
- configuration changes;
- ordering and enablement changes;
- validation attempts;
- publication, retirement, and restoration;
- runtime status transitions;
- mapping preview/export requests;
- rejected privileged operations.

Required methods:

```text
GET banking_dashboard.object_type_api.get_object_type_history
GET banking_dashboard.object_type_api.get_object_type_revision_diff
```

History must be paginated and permission-filtered. Sensitive field values,
credentials, session data, and adapter secrets must be redacted.

## 16. Publication And Schema Materialization

`publish_object_type` must perform these steps in one controlled operation:

1. Acquire an aggregate-level lock.
2. Verify the expected revision and idempotency key.
3. Run complete aggregate validation.
4. Produce a schema-change plan and compatibility warnings.
5. Materialize or update generated Frappe child DocTypes and parent Table fields.
6. Preserve disabled and removed published columns as hidden storage.
7. Persist the immutable published revision.
8. Advance `schema_version` exactly once.
9. Clear relevant Frappe metadata caches.
10. Emit audit and observability events.

If any required step fails, the previously published revision and runtime
schema must remain usable. The method must return the failed step and a stable
error code.

Published schema changes must follow these compatibility rules:

| Change | Required behavior |
|---|---|
| Add optional field/group | Allowed |
| Disable field/group | Hide and preserve stored data |
| Rename display label | Allowed |
| Rename published database key | Reject; create a replacement instead |
| Change to incompatible data type | Reject unless an explicit tested migration exists |
| Make a populated field conditionally required | Warn and block guarded transitions until corrected |
| Delete published field/group with values | Reject destructive deletion |

## 17. Runtime Metadata Contract

The existing methods remain required:

```text
banking_dashboard.api.create_offer
banking_dashboard.api.get_object_metadata
banking_dashboard.api.save_object_metadata
```

They must be extended so that:

- `create_offer` accepts only a published, enabled Offer Type;
- responses include the active `schema_version`;
- metadata reads return only configuration applicable to the Offer's version;
- metadata saves enforce edit roles, status editability, data types, rules,
  allowed sources, and optimistic concurrency;
- disabled fields are not writable but their existing values are preserved;
- unknown group or field IDs are rejected;
- validation errors use the common field-error contract.

## 18. Security Requirements

- All adapters, DocTypes, rule operators, filters, sort fields, handlers, and
  widget keys must be allow-listed.
- Link and connection lookups must enforce target-record permissions.
- API responses must not expose adapter credentials or integration secrets.
- Rules and transforms must have execution limits and cannot access arbitrary
  modules, files, network resources, or SQL.
- Mutation methods must enforce CSRF for cookie-authenticated sessions.
- API-token clients must use normal Frappe authorization and scoped users.
- Site boundaries remain the tenant isolation mechanism.
- All user-provided labels and instructions must be treated as untrusted text.

## 19. Performance And Operational Requirements

- List methods must avoid N+1 child-record queries.
- Expensive connection and lookup operations must be paginated and time-bounded.
- Published type configuration should be cacheable by type and schema version.
- A successful publish must invalidate affected configuration and DocType caches.
- Mutation logs must include request ID, site, user, method, duration, result,
  and affected type without recording secrets.
- Metrics must cover validation failures, conflicts, publish failures, schema
  materialization duration, transition failures, and adapter failures.
- Background work must report durable job status when an approved migration or
  export cannot complete inside the request timeout.

## 20. Acceptance Criteria

The backend is ready for the full Offer Type workspace when automated tests
prove all of the following:

1. A designer can create a draft Offer Type with two ordered groups and fields.
2. Select, Frappe Link, and Connection-backed fields resolve options through
   permission-filtered APIs.
3. Conditional visibility and required rules produce the same result in read,
   save, validation, and transition APIs.
4. Publishing atomically creates/updates the typed runtime schema and advances
   the schema version once.
5. An Offer can be created from the published type using only type and code.
6. An unauthorized user cannot edit type configuration, runtime metadata, or
   perform a status transition.
7. A permitted status action changes status once and writes an audit event.
8. Direct status mutation is rejected.
9. Mapping validation catches missing sources and invalid transforms.
10. Mapping preview returns the expected redacted target payload without
    delivering it.
11. Connections resolve the correct permitted records with bounded pagination.
12. Widget enablement changes the widget data available for the Offer Type.
13. Disabling a field or group preserves all existing runtime values.
14. Two concurrent edits produce a 409 conflict rather than lost updates.
15. Retired types cannot create new Offers but existing Offers remain readable.
16. Publication failure leaves the prior published revision fully usable.
17. Audit history identifies who changed each section and when.
18. The complete contract works independently of Frappe Desk and the Vue UI.

## 21. Required Backend Delta

### Extend existing behavior

- enforce `editable`, `allowed_roles`, and transition policy for statuses;
- execute static and conditional required/visibility rules;
- make `source_type` and `unique_identifier` operational;
- enforce definition lifecycle and version policy;
- expose stable aggregate and child administration methods;
- add concurrency, idempotency, structured errors, and aggregate audit APIs;
- add validation-only and safe publication orchestration.

### Add backend models

- Offer Type definition revision/publication state;
- status groups and status transition actions;
- reusable export profiles and adapter registry;
- Offer Type connections;
- Offer Type widget configuration and widget registry;
- immutable domain audit events.

### Preserve

- `BankObjectType`, group, field, status, and mapping concepts;
- stable `BankOffer`, `BankProduct`, and `BankProgram` runtime DocTypes;
- materialized typed metadata tables and columns;
- type-first runtime creation;
- site-based tenant isolation.

## 22. Definition Of Done

This requirement is complete only when:

- the methods and schemas are documented in the backend repository;
- Frappe permission tests cover every method;
- domain tests cover every acceptance criterion above;
- generated OpenAPI or equivalent machine-readable API documentation is
  published for the installed app version;
- migration notes explain how current `BankObjectType` data is upgraded;
- the frontend can implement all five configuration tabs without direct child
  table assumptions, decorative controls, or client-only enforcement.
