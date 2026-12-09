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

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url);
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

export const search = (q: string, limit = 20) => get<SearchResponse>("/api/search", { q, limit: String(limit) });
export const entity = (iri: string) => get<EntityResponse>("/api/entity", { iri });
export const neighbourhood = (iri: string) => get<NeighbourhoodResponse>("/api/neighbourhood", { iri });
