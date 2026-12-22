export const HR_NAMESPACE = "https://example.org/hr#";

export function isHrIri(value: string): boolean {
  return /^https:\/\/example\.org\/hr#[A-Za-z0-9_.-]+$/.test(value);
}

export type HealthResponse = { status: string; store: "ok" | "unreachable" };

export type EntityRef = { iri: string; label: string | null };

/** Labels are sparse in the snapshot; fall back to the IRI's local name, not the whole IRI. */
export function displayName(ref: { iri: string; label: string | null }): string {
  if (ref.label) return ref.label;
  return ref.iri.split("#").pop() ?? ref.iri;
}

export type SearchResult = EntityRef & { type: string };
export type SearchResponse = { results: SearchResult[]; truncated: boolean };

export type Position = EntityRef & { isKeyPosition: boolean };

export type Employment = {
  iri: string;
  company: EntityRef | null;
  jobTitle: string | null;
  startDate: string | null;
  endDate: string | null;
  isManagerial: boolean | null;
  position: Position | null;
};

export type Project = EntityRef & { isLead: boolean };

export type EntityResponse = {
  iri: string;
  label: string | null;
  types: string[];
  wikidataId: string | null;
  belongsTo: EntityRef | null;
  employments: Employment[];
  skills: EntityRef[];
  projects: Project[];
  manager: EntityRef | null;
  reports: EntityRef[];
  reportingChain: EntityRef[];
};

export type NeighbourhoodNode = { id: string; label: string | null; type: string | null };
export type NeighbourhoodEdge = { source: string; target: string; predicate: string };
export type NeighbourhoodResponse = {
  nodes: NeighbourhoodNode[];
  edges: NeighbourhoodEdge[];
  truncated: boolean;
};

export type ParamType = "iri" | "string" | "int" | "date";

export type ParamInfo = {
  name: string;
  label: string;
  type: ParamType;
  required: boolean;
  example: string;
};

export type QueryInfo = { name: string; label: string; params: ParamInfo[]; sparql: string };
export type QueriesResponse = { queries: QueryInfo[] };

export type QueryResult =
  | { kind: "bindings"; columns: string[]; rows: (string | null)[][] }
  | { kind: "boolean"; value: boolean }
  | { kind: "graph"; contentType: string; data: string };

export type QualityResult = {
  shape: string;
  severity: "Violation" | "Warning" | "Info";
  focusNode: string | null;
  focusLabel: string | null;
  path: string | null;
  value: string | null;
  message: string | null;
};

export type QualityReport = {
  conforms: boolean;
  violationCount: number;
  warningCount: number;
  results: QualityResult[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function toApiError(exc: unknown): { status: number; message: string } {
  return exc instanceof ApiError
    ? { status: exc.status, message: exc.message }
    : { status: 0, message: String(exc) };
}

async function request<T>(url: string | URL, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { detail?: string };
      detail = body.detail ?? detail;
    } catch {
      // Not JSON; keep the status text.
    }
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return request<T>(url);
}

export const health = () => get<HealthResponse>("/api/health");
export const search = (q: string, limit = 20) => get<SearchResponse>("/api/search", { q, limit: String(limit) });
export const entity = (iri: string) => get<EntityResponse>("/api/entity", { iri });
export const neighbourhood = (iri: string) => get<NeighbourhoodResponse>("/api/neighbourhood", { iri });
export const queries = () => get<QueriesResponse>("/api/queries");
export const savedQuery = (name: string, params: Record<string, string>) =>
  get<QueryResult>(`/api/cq/${encodeURIComponent(name)}`, params);
export const adHocQuery = (query: string) =>
  request<QueryResult>("/api/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
export const quality = (demo: boolean) => get<QualityReport>("/api/quality", { demo: String(demo) });

export type EntityClass = "Employee" | "Company" | "Skill" | "Project" | "OrgUnit" | "Position";

export type GraphOverview = {
  counts: Record<EntityClass, number>;
  totalTriples: number;
};

export type SkillStat = {
  iri: string;
  label: string;
  count: number;
};

const COUNT_QUERY = `PREFIX hr: <https://example.org/hr#>
SELECT ?type (COUNT(DISTINCT ?s) AS ?count) WHERE {
  VALUES ?type { hr:Employee hr:Company hr:Skill hr:Project hr:OrgUnit hr:Position }
  ?s a ?type .
}
GROUP BY ?type`;

const TOTAL_TRIPLES_QUERY = `SELECT (COUNT(*) AS ?count) WHERE { ?s ?p ?o }`;

const TOP_SKILLS_QUERY = `PREFIX hr: <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?skill ?label (COUNT(DISTINCT ?emp) AS ?count) WHERE {
  ?emp hr:hasSkill ?skill .
  OPTIONAL { ?skill rdfs:label ?label }
}
GROUP BY ?skill ?label
ORDER BY DESC(?count) ?label
LIMIT 8`;

const TOP_COMPANIES_QUERY = `PREFIX hr: <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?company ?label (COUNT(DISTINCT ?emp) AS ?count) WHERE {
  ?emp hr:hasEmployment ?e .
  ?e hr:atCompany ?company .
  OPTIONAL { ?company rdfs:label ?label }
}
GROUP BY ?company ?label
ORDER BY DESC(?count) ?label
LIMIT 6`;

export async function fetchGraphOverview(): Promise<GraphOverview> {
  const [classRes, tripleRes] = await Promise.all([
    adHocQuery(COUNT_QUERY),
    adHocQuery(TOTAL_TRIPLES_QUERY),
  ]);
  const counts: Record<EntityClass, number> = {
    Employee: 0,
    Company: 0,
    Skill: 0,
    Project: 0,
    OrgUnit: 0,
    Position: 0,
  };
  if (classRes.kind === "bindings") {
    for (const row of classRes.rows) {
      const local = (row[0] ?? "").split("#").pop() as EntityClass | undefined;
      const n = Number(row[1] ?? 0);
      if (local && local in counts && Number.isFinite(n)) {
        counts[local] = n;
      }
    }
  }
  let totalTriples = 0;
  if (tripleRes.kind === "bindings" && tripleRes.rows[0]?.[0]) {
    totalTriples = Number(tripleRes.rows[0][0]) || 0;
  }
  return { counts, totalTriples };
}

export async function fetchTopSkills(): Promise<SkillStat[]> {
  const res = await adHocQuery(TOP_SKILLS_QUERY);
  if (res.kind !== "bindings") return [];
  return res.rows
    .filter((row) => row[0] !== null)
    .map((row) => {
      const iri = row[0] ?? "";
      return {
        iri,
        label: row[1] ?? iri.split("#").pop() ?? iri,
        count: Number(row[2] ?? 0) || 0,
      };
    });
}

export async function fetchTopCompanies(): Promise<SkillStat[]> {
  const res = await adHocQuery(TOP_COMPANIES_QUERY);
  if (res.kind !== "bindings") return [];
  return res.rows
    .filter((row) => row[0] !== null)
    .map((row) => {
      const iri = row[0] ?? "";
      return {
        iri,
        label: row[1] ?? iri.split("#").pop() ?? iri,
        count: Number(row[2] ?? 0) || 0,
      };
    });
}

export async function fetchDirectory(entityClass: EntityClass, limit = 12): Promise<SearchResult[]> {
  const query = `PREFIX hr: <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?iri ?label WHERE {
  ?iri a hr:${entityClass} .
  OPTIONAL { ?iri rdfs:label ?label }
}
ORDER BY ?label ?iri
LIMIT ${limit}`;
  const res = await adHocQuery(query);
  if (res.kind !== "bindings") return [];
  return res.rows
    .filter((row) => row[0] !== null)
    .map((row) => ({
      iri: row[0] ?? "",
      label: row[1] ?? null,
      type: entityClass,
    }));
}

export type OrgEdge = {
  employeeIri: string;
  employeeLabel: string | null;
  managerIri: string;
  managerLabel: string | null;
  unitLabel: string | null;
};

const ORG_EDGES_QUERY = `PREFIX hr: <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?emp ?empLabel ?mgr ?mgrLabel ?unitLabel WHERE {
  ?emp hr:reportsTo ?mgr .
  OPTIONAL { ?emp rdfs:label ?empLabel }
  OPTIONAL { ?mgr rdfs:label ?mgrLabel }
  OPTIONAL {
    ?emp hr:belongsTo ?unit .
    OPTIONAL { ?unit rdfs:label ?unitLabel }
  }
}
ORDER BY ?mgrLabel ?empLabel`;

export async function fetchOrgEdges(): Promise<OrgEdge[]> {
  const res = await adHocQuery(ORG_EDGES_QUERY);
  if (res.kind !== "bindings") return [];
  return res.rows
    .filter((row) => row[0] !== null && row[2] !== null)
    .map((row) => ({
      employeeIri: row[0] ?? "",
      employeeLabel: row[1] ?? null,
      managerIri: row[2] ?? "",
      managerLabel: row[3] ?? null,
      unitLabel: row[4] ?? null,
    }));
}

export async function fetchPositionRequiredSkills(positionIri: string): Promise<EntityRef[]> {
  if (!isHrIri(positionIri)) return [];
  const query = `PREFIX hr: <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT DISTINCT ?skill ?label WHERE {
  <${positionIri}> hr:requiresSkill ?skill .
  OPTIONAL { ?skill rdfs:label ?label }
}
ORDER BY ?label ?skill`;
  const res = await adHocQuery(query);
  if (res.kind !== "bindings") return [];
  return res.rows
    .filter((row) => row[0] !== null)
    .map((row) => ({
      iri: row[0] ?? "",
      label: row[1] ?? null,
    }));
}
