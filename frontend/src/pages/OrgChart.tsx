import { useEffect, useMemo, useState } from "react";
import { ApiError, displayName, fetchOrgEdges, type OrgEdge } from "../api";
import { ErrorState } from "../components/ErrorState";
import { EntityAvatar, UsersIcon } from "../components/Icons";

type TreeNode = {
  iri: string;
  label: string | null;
  unitLabel: string | null;
  children: TreeNode[];
};

function buildForest(edges: OrgEdge[]): {
  roots: TreeNode[];
  nodeCount: number;
  maxDepth: number;
} {
  const labels = new Map<string, string | null>();
  const units = new Map<string, string | null>();
  const childrenMap = new Map<string, string[]>();
  const hasManager = new Set<string>();

  for (const edge of edges) {
    if (!labels.has(edge.employeeIri) || edge.employeeLabel) {
      labels.set(edge.employeeIri, edge.employeeLabel);
    }
    if (!labels.has(edge.managerIri) || edge.managerLabel) {
      labels.set(edge.managerIri, edge.managerLabel);
    }
    if (edge.unitLabel && !units.has(edge.employeeIri)) {
      units.set(edge.employeeIri, edge.unitLabel);
    }
    hasManager.add(edge.employeeIri);
    const list = childrenMap.get(edge.managerIri) ?? [];
    if (!list.includes(edge.employeeIri)) {
      list.push(edge.employeeIri);
      childrenMap.set(edge.managerIri, list);
    }
  }

  const allNodes = new Set([...labels.keys()]);
  const rootIris = [...allNodes]
    .filter((iri) => !hasManager.has(iri) && (childrenMap.get(iri)?.length ?? 0) > 0)
    .sort((a, b) =>
      displayName({ iri: a, label: labels.get(a) ?? null }).localeCompare(
        displayName({ iri: b, label: labels.get(b) ?? null }),
      ),
    );

  let maxDepth = 0;

  function buildNode(iri: string, path: Set<string>, depth: number): TreeNode {
    if (depth > maxDepth) maxDepth = depth;
    const nextPath = new Set(path);
    nextPath.add(iri);
    const kids = (childrenMap.get(iri) ?? [])
      .filter((childIri) => !nextPath.has(childIri))
      .sort((a, b) =>
        displayName({ iri: a, label: labels.get(a) ?? null }).localeCompare(
          displayName({ iri: b, label: labels.get(b) ?? null }),
        ),
      )
      .map((childIri) => buildNode(childIri, nextPath, depth + 1));

    return {
      iri,
      label: labels.get(iri) ?? null,
      unitLabel: units.get(iri) ?? null,
      children: kids,
    };
  }

  const roots = rootIris.map((iri) => buildNode(iri, new Set(), 1));
  return { roots, nodeCount: allNodes.size, maxDepth };
}

function collectExpandable(nodes: TreeNode[], out: Set<string>) {
  for (const node of nodes) {
    if (node.children.length > 0) {
      out.add(node.iri);
      collectExpandable(node.children, out);
    }
  }
}

function filterTree(nodes: TreeNode[], needle: string): TreeNode[] {
  if (!needle) return nodes;
  const kept: TreeNode[] = [];
  for (const node of nodes) {
    const name = displayName({ iri: node.iri, label: node.label }).toLowerCase();
    const unit = (node.unitLabel ?? "").toLowerCase();
    const filteredChildren = filterTree(node.children, needle);
    if (name.includes(needle) || unit.includes(needle) || filteredChildren.length > 0) {
      kept.push({ ...node, children: filteredChildren });
    }
  }
  return kept;
}

function OrgTreeBranch({
  node,
  expanded,
  onToggle,
  depth = 0,
}: {
  node: TreeNode;
  expanded: Set<string>;
  onToggle: (iri: string) => void;
  depth?: number;
}) {
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(node.iri);
  const name = displayName({ iri: node.iri, label: node.label });

  return (
    <li className="org-explorer-item">
      <div className="org-explorer-row" style={{ paddingLeft: `${depth * 1.4}rem` }}>
        {hasChildren ? (
          <button
            type="button"
            className={`org-toggle-btn${isOpen ? " org-toggle-btn-open" : ""}`}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${name}`}
            onClick={() => onToggle(node.iri)}
          >
            <span className="org-toggle-chevron" aria-hidden="true">
              ▸
            </span>
          </button>
        ) : (
          <span className="org-toggle-spacer" aria-hidden="true">
            ·
          </span>
        )}
        <EntityAvatar label={name} type="Employee" />
        <a
          className="org-explorer-link"
          href={`#/entity?iri=${encodeURIComponent(node.iri)}`}
        >
          {name}
        </a>
        {node.unitLabel && <span className="tag">{node.unitLabel}</span>}
        {hasChildren && (
          <span className="count-pill">
            {node.children.length} direct report{node.children.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {hasChildren && (
        <div
          className={`org-branch-collapse${isOpen ? " org-branch-open" : ""}`}
          aria-hidden={!isOpen}
        >
          <div className="org-branch-inner">
            <ul className="org-explorer-list">
              {node.children.map((child) => (
                <OrgTreeBranch
                  key={child.iri}
                  node={child}
                  expanded={expanded}
                  onToggle={onToggle}
                  depth={depth + 1}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}

export function OrgChart() {
  const [edges, setEdges] = useState<OrgEdge[] | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchOrgEdges()
      .then((rows) => {
        if (cancelled) return;
        setEdges(rows);
        const { roots } = buildForest(rows);
        setExpanded(new Set(roots.map((r) => r.iri)));
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const forest = useMemo(() => (edges ? buildForest(edges) : null), [edges]);
  const visibleRoots = useMemo(() => {
    if (!forest) return [];
    return filterTree(forest.roots, query.trim().toLowerCase());
  }, [forest, query]);

  function toggleNode(iri: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(iri)) {
        next.delete(iri);
      } else {
        next.add(iri);
      }
      return next;
    });
  }

  function expandAll() {
    if (!forest) return;
    const all = new Set<string>();
    collectExpandable(forest.roots, all);
    setExpanded(all);
  }

  function collapseAll() {
    setExpanded(new Set());
  }

  return (
    <article>
      <div className="section-banner">
        <div className="section-banner-copy">
          <h2 className="section-banner-title">Organisation Reporting Explorer</h2>
          <p className="section-banner-sub">
            Interactive hierarchy derived from <span className="mono">hr:reportsTo</span> triples
            in Oxigraph. Expand branches or filter by employee name and unit.
          </p>
        </div>
        <div className="section-banner-visual">
          <div className="topbar-right" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="entity-banner-btn" onClick={expandAll}>
              Expand all
            </button>
            <button type="button" className="entity-banner-btn" onClick={collapseAll}>
              Collapse all
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <p className="status" role="status">
          Loading reporting hierarchy from Oxigraph…
        </p>
      )}

      {error !== null && (
        <ErrorState
          status={error.status}
          message={error.message}
          onRetry={() => setReloadTick((n) => n + 1)}
        />
      )}

      {!loading && !error && forest && edges && (
        <div className="panel-enter">
          <div className="stat-strip stagger-list" style={{ marginBottom: "1.25rem" }}>
            <div className="stat-card">
              <span className="stat-label">People in Hierarchy</span>
              <span className="stat-value tabular">{forest.nodeCount}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Top-Level Managers</span>
              <span className="stat-value tabular">{forest.roots.length}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Reporting Links</span>
              <span className="stat-value tabular">{edges.length}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Max Chain Depth</span>
              <span className="stat-value tabular">{forest.maxDepth}</span>
            </div>
          </div>

          <div className="quality-controls">
            <div className="topbar-right">
              <label htmlFor="org-filter" style={{ margin: 0, fontWeight: 500, fontSize: "0.82rem" }}>
                Filter tree
              </label>
              <input
                id="org-filter"
                type="search"
                className="quality-filter-input"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target.value.trim()) expandAll();
                }}
                placeholder="Employee or unit…"
              />
            </div>
            <span className="muted tabular" style={{ fontSize: "0.8rem" }}>
              {visibleRoots.length} top-level branch{visibleRoots.length === 1 ? "" : "es"} shown
            </span>
          </div>

          {forest.roots.length === 0 ? (
            <div className="empty-well">
              <UsersIcon width={18} height={18} className="empty-well-icon" />
              <p className="empty">No hr:reportsTo relationships recorded in the loaded graph.</p>
            </div>
          ) : visibleRoots.length === 0 ? (
            <p className="empty">No people match “{query.trim()}”.</p>
          ) : (
            <section className="card">
              <ul className="org-explorer-list org-explorer-root">
                {visibleRoots.map((root) => (
                  <OrgTreeBranch
                    key={root.iri}
                    node={root}
                    expanded={expanded}
                    onToggle={toggleNode}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </article>
  );
}
