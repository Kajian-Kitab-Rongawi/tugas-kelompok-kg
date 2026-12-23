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
