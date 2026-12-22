# CQ1–CQ5 → HRIS Core Feature Map (Intent)

Status: **Confirmed intent — 2026-12-22.** Saved as a durable intent doc at the repo owner's request. This is a conceptual course/research map, not an approved spec, design, product definition, or implementation plan. It authorises no code, ontology, pipeline, query, SHACL, web-app, capability-map, or spec changes. **CQ1–CQ5 are untouched.**

Related: [research brief](../research/hris-stakeholder-research.md) · [prior spec-decisions intent](spec-decisions.md) · [capability map](../../specs/CAPABILITY-MAP.md) · [queries spec](../../specs/SPEC-queries.md)

## Purpose and framing

- **Outcome:** stretch CQ1–CQ5 across a complete HRIS core feature set, tracing each feature to a CQ and labelling it Natural / Derived / Forced (or Cross-cutting / Adjacent).
- **Primary audience:** course team and assessors first; a hypothetical HR buyer is secondary framing only.
- **Category boundary:** per the [research brief](../research/hris-stakeholder-research.md), TK-KG is **not** an HRIS/HRMS/HCM. This map is a conceptual stretch, not a claim of current capability. Synthetic reporting/project/skill records are demonstrative and never facts about real named people.
- **Why now:** preserve the five-CQ dashboard as a separate analytical feature while testing whether the five CQs can seed a credible, broader HRIS scope.

## Scope boundaries

- **HRIS core stretch:** employee records, org/position management, ESS, MSS, workflows, reporting, access/compliance, integration/admin.
- **Adjacent graph-native layer (outside HRIS core):** relationship/project records, shared-employment overlap, and succession/talent evidence (CQ3–CQ5-native).
- **Out of scope as full modules:** payroll, time/attendance, benefits, ATS, LMS, performance (interfaces only).
- **Validation:** primary stakeholder interviews/survey are not planned for this course artifact; the interview guide in the research brief remains optional future work.
- **No HRIS module approved:** no module id, acceptance criteria, or capability-map entry is created. The only approved follow-up spec is the [CQ Dashboard delta](../../specs/SPEC-cq-dashboard.md) (approved 2026-12-22; implementation not yet approved).

## Mapping labels

- **Natural:** directly uses the CQ's semantics/data; would exist in a real HRIS as-is.
- **Derived:** supports or extends the CQ but needs extra rules/data/workflow.
- **Forced:** included only to reach a complete HRIS core; needs review and is not CQ-native.
- **Cross-cutting:** required infrastructure with no direct CQ anchor.
- **Adjacent (CQ-native):** outside HRIS core; anchored in CQ3–CQ5 and kept as a separate graph-native layer.

Each feature has exactly one primary label; dual labels from the draft were settled below.

## Settled decisions (2026-12-22)

| Open item | Decision |
|---|---|
| Next deliverable | Save this confirmed intent/feature-map doc as `docs/intent/cq-to-hris-feature-map.md`. No new spec and no implementation. |
| Framing | Course/research concept; course team and assessors first, hypothetical HR buyer secondary. Not a product definition. |
| Forced — kept | Employee documents/credential metadata; position control/headcount establishment; external/regulatory workforce reporting exports. Kept as **Forced**: needed for a complete HRIS core but not CQ-native. |
| Forced — softened to Derived | Dotted/matrix reporting relationships; data-subject-rights workflow; fairness, explainability, and human review for CQ5 ranking. |
| Forced — collapsed to Cross-cutting | Retention/deletion schedule, RBAC/ABAC and field-level access, query/export guardrails and rate limits, DPIA/works-council review, security/ops, identity/SSO, payroll/benefits/ATS/LMS interfaces, admin/configuration, accessibility/localisation. |
| Forced — dropped | HR case/service request management. It is HR service delivery, not HRIS core, and has no CQ anchor. |
| Relationship/project/succession evidence | Split into the adjacent graph-native layer outside HRIS core (CQ3–CQ5-native). |
| Preserved CQ dashboard | Separate analytical surface. The [CQ Dashboard delta spec](../../specs/SPEC-cq-dashboard.md) was approved 2026-12-22; implementation is not yet approved. |
| Stakeholder validation | Not planned for this course artifact. |

## 1. Core employee & employment records

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Employee master record (identity, contact, status, org, manager) | CQ1, CQ2, CQ5 | Derived | Partial: labels/employment rows only |
| Effective-dated employment history (company, title, dates) | CQ2, CQ4 | Natural | Partial: Wikidata periods |
| Role/title and position history | CQ2, CQ5 | Natural | Partial: sparse role labels; synthetic fallback |
| Skills and competency record | CQ5 | Natural | Partial: tiny synthetic skill set |
| Employee documents/credential metadata | CQ2, CQ5 | Forced | None |
| Data-quality checks: duplicates, missing dates, overlap anomalies | CQ4, CQ2 | Derived | Partial: SHACL quality page |
| Former-employee/alumni record and rehire eligibility | CQ2, CQ4 | Derived | None |

## 2. Adjacent graph-native layer (outside HRIS core)

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Project/collaboration associations | CQ3 | Adjacent (CQ-native) | Partial: synthetic projects |
| Shared-employment overlap / conflict-of-interest review | CQ4 | Adjacent (CQ-native) | Query only |
| Relationship path/common manager view | CQ1, CQ3 | Adjacent (CQ-native) | Query exists |
| Succession candidate evidence record (skills, managerial months, led projects, holder chain) | CQ5 | Adjacent (CQ-native) | Query only |

## 3. Org, position & reporting management

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Org unit hierarchy | CQ1, CQ5 | Derived | Partial: synthetic org units |
| Position management and key-position flags | CQ5 | Natural | Partial: synthetic key positions |
| Reporting-line management (direct manager, effective dates) | CQ1, CQ3, CQ5 | Natural | Partial: synthetic, single manager only |
| Org chart, span/layers views | CQ1, CQ3 | Natural | Partial: org chart page + query |
| Dotted/matrix reporting relationships | CQ1, CQ3 | Derived | None; needs ontology/spec change first |
| Position control / headcount establishment | CQ1, CQ2, CQ5 | Forced | None |
| Reorg/org-change workflow | CQ1, CQ3 | Derived | None |
| Effective-dated reporting-relationship history | CQ1, CQ3 | Derived | None |

## 4. Employee self-service

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| My profile and personal-data update requests | CQ2 | Derived | None |
| My employment/role history view | CQ2 | Natural | Partial: read-only entity page |
| My org/team/manager directory view | CQ1, CQ3 | Derived | Partial/query only |
| My skills and development interests | CQ5 | Derived | Partial: read-only skills |
| Access/correction/erasure request portal | CQ2, CQ4 | Derived | None |
| Privacy notice, preferences, document access | Cross-cutting | Cross-cutting | None |

## 5. Manager self-service

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Team roster, direct/indirect reports, org view | CQ1, CQ3 | Natural | Query only / read-only org chart |
| Team change requests and approvals | CQ1, CQ2, CQ5 | Derived | None |
| Position/vacancy request and key-position coverage | CQ5, CQ1 | Derived | None |
| Team insights/alerts (span, layers, tenure, reporting gaps) | CQ1, CQ2 | Derived | Query only |
| Data-quality tasks / confirm reporting changes | CQ1, CQ4 | Derived | None |
| Succession candidate review and talent discussion | CQ5 | Adjacent (CQ-native) | Query only, no workflow |
| Manager access scoping and delegation | CQ1 | Cross-cutting | None |

## 6. Workflows & lifecycle transactions

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Lifecycle workflow engine (hire, transfer, promotion, termination) | CQ1, CQ2, CQ5 | Derived | None |
| Change requests and approvals (field, reporting, position) | CQ1, CQ2, CQ5 | Derived | None |
| Routing by reporting line and role | CQ1, CQ3 | Derived | None |
| Tasks, notifications, reminders | Cross-cutting | Cross-cutting | None |
| Offboarding and alumni handoff | CQ2, CQ4 | Derived | None |
| Change/approval audit trail | CQ2, CQ4 | Cross-cutting | None |

## 7. Reporting & analytics

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Standard operational reports (headcount, tenure, org) | CQ1, CQ2 | Natural | Query only |
| Experience/role compliance reports (N years, role R, as-of) | CQ2 | Natural | Query exists |
| Overlap/shared-history exception report | CQ4 | Natural | Query exists |
| Reporting-path / common-manager / shared-project analysis | CQ3 | Natural | Query exists |
| Succession candidate discovery/slate | CQ5 | Adjacent (CQ-native) | Query exists |
| Data-quality/validation report | CQ4, CQ2 | Natural | Partial: quality page |
| Governed ad hoc reporting/query | Cross-cutting | Derived | Read-only SPARQL console; unsafe for real HR data |
| Management dashboards, scheduled distribution, board packs | CQ1–CQ5 | Derived | None |
| **Preserved CQ dashboard (separate feature)** | CQ1–CQ5 | Natural | Separate analytical surface; concept only, no design approved |
| External/regulatory workforce reporting exports | CQ1, CQ2, CQ5 | Forced | None |

## 8. Access, privacy, compliance & audit

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Authentication / SSO / MFA | Cross-cutting | Cross-cutting | Deferred / None |
| RBAC/ABAC and field-level access | CQ1, CQ3, CQ4, CQ5 | Cross-cutting | None |
| Query/export guardrails and rate limits | CQ3, CQ4, CQ5 | Cross-cutting | None |
| Audit logging and access monitoring | Cross-cutting | Cross-cutting | None |
| Lawful basis, purpose limitation, data minimisation | CQ2, CQ3, CQ4, CQ5 | Cross-cutting | None |
| Data-subject-rights workflow | CQ2, CQ4 | Derived | None |
| DPIA / works-council / monitoring review | CQ1, CQ3, CQ4, CQ5 | Cross-cutting | None |
| Fairness, explainability, human review for CQ5 ranking | CQ5 | Derived | Partial: visible ranking columns; no fairness controls |
| Retention/deletion schedule (active and former records) | CQ2, CQ4 | Cross-cutting | None |
| Processor/controller governance and contracts | Cross-cutting | Cross-cutting | None |
| Encryption, backups, secrets, monitoring | Cross-cutting | Cross-cutting | None |
| Accessibility and localization | Cross-cutting | Cross-cutting | None (responsive only) |

## 9. Integration, configuration & operations

| Feature | CQ anchor | Mapping | TK-KG now |
|---|---|---|---|
| Read/write API and bulk import/export | CQ1, CQ2, CQ5 | Derived | Partial: offline graph build only |
| HR Open Standards mapping (HR master data, org chart, competencies, LER-RS) | CQ1, CQ2, CQ5 | Derived | None: FOAF/ORG alignment only |
| ESCO/O*NET taxonomy import/mapping | CQ2, CQ5 | Derived | None |
| Identity-provider/SSO integration | Cross-cutting | Cross-cutting | None |
| Interfaces to payroll/benefits/ATS/LMS | CQ2, CQ5 | Cross-cutting | None (modules out of scope; interfaces only) |
| Configuration/admin console (org metadata, fields, workflows, roles, retention rules) | Cross-cutting | Cross-cutting | None |
| Provenance/lineage and real-vs-synthetic labelling | CQ2, CQ4, CQ5 | Derived | Partial: spec separation + badges; no full lineage UI |
| Migration validation and reconciliation | CQ2, CQ4 | Derived | Partial: pipeline tests/SHACL |
| Environment/ops (TLS, backups, HA, monitoring, performance) | Cross-cutting | Cross-cutting | None |

## Where the stretch is honest vs forced

- **Strong natural anchors (core):** employment/role history, reporting structure, org chart/span views, skills, CQ reporting.
- **Derived anchors (core):** employee master record, ESS/MSS views, approvals and workflow routing, org-change and reporting history, dashboards, audit trail, compliance reporting, manager insights, DSR workflow, CQ5 fairness/human review.
- **Forced (kept, explicitly not CQ-native):** documents, position control/headcount, external reporting exports. Required for a complete HRIS core but not derived from CQ semantics and should not be sold as CQ-native.
- **Cross-cutting (no CQ anchor):** retention, security/ops, access control, audit, privacy governance, integration/admin, accessibility.
- **Adjacent graph-native layer (outside HRIS core):** relationship paths, shared projects, shared-employment overlap, succession candidate evidence. Graph-native strengths of TK-KG, not an HRIS-core claim; high privacy sensitivity.
- **Dropped from scope:** HR case/service request management.
- **Preserved separately:** the five-CQ dashboard remains a distinct analytical surface and is a documented concept only, not a replacement for operational HRIS screens.

## What this does not change

- CQ1–CQ5 definitions, parameters, semantics, expected results, and saved-query access stay intact (`specs/SPEC-queries.md`, `docs/queries.md`, `queries/*.rq`, query tests, and ontology CQ coverage).
- No spec, capability map, README status table, ontology, pipeline, SHACL, web-app, or query file is changed by this intent.
- No real HR data or PII, Wikidata snapshot, or generated graph is committed or served.
- No new dependency, reasoner, or network access in tests.
- Synthetic reporting/project/skill records remain demonstrative and must never be presented as facts about real named people.
- CQ5 output remains candidate discovery/decision support, not automated succession/hiring/promotion decisions.

## AI Usage

Generative AI (OpenCode research/coding assistant drafted the draft map; Command Code settled the open decisions and saved this intent file) helped draft this feature map and its settled decisions from the repo owner's confirmed intent. The project team/owner must review before treating it as authoritative for any spec or implementation.
