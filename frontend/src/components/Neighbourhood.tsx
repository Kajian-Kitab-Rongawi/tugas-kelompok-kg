import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, neighbourhood, type NeighbourhoodResponse } from "../api";
import { ErrorState } from "./ErrorState";
import { notify } from "./Toast";

type Point = { x: number; y: number };
type Placed = { id: string; label: string | null; type: string | null; point: Point };

const CENTRE: Point = { x: 0, y: 0 };
const MIN_RADIUS = 150;
const LABEL_LIMIT = 26;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.2;

/** Deterministic ring layout: the focused node is nodes[0], the rest keep the API's order. */
export function layout(
  nodes: NeighbourhoodResponse["nodes"],
  edges: NeighbourhoodResponse["edges"],
): {
  placed: Placed[];
  paths: { sourceId: string; targetId: string; predicate: string; source: Point; target: Point }[];
  radius: number;
} {
  const ring = nodes.slice(1);
  const radius = Math.max(MIN_RADIUS, ring.length * 9);
  const placed = nodes.map((node, index): Placed => {
    if (index === 0) return { ...node, point: CENTRE };
    const angle = -Math.PI / 2 + ((index - 1) * 2 * Math.PI) / ring.length;
    return {
      ...node,
      point: { x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
    };
  });
  const byId = new Map(placed.map((node) => [node.id, node.point]));
  const paths = edges.flatMap((edge) => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target || edge.source === edge.target) return [];
    return [{ sourceId: edge.source, targetId: edge.target, predicate: edge.predicate, source, target }];
  });
  return { placed, paths, radius };
}

const TYPE_FILL: Record<string, string> = {
  Employee: "#1c4fd6",
  Company: "#0f7b4f",
  Project: "#8a4b17",
  Skill: "#6b3fa0",
  Position: "#b03a48",
  OrgUnit: "#3d5a6c",
};

function shorten(label: string | null, fallback: string): string {
  const text = label ?? fallback.split("#").pop() ?? fallback;
  if (text.length <= LABEL_LIMIT) return text;
  // Keep the tail: unlabelled employment IRIs differ in the middle and at the end.
  return `${text.slice(0, 9)}…${text.slice(-16)}`;
}

function predicateName(iri: string): string {
  return iri.split(/[#/]/).pop() ?? iri;
}

export function Neighbourhood({ iri }: { iri: string }) {
  const [data, setData] = useState<NeighbourhoodResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(() => new Set());
  const [zoom, setZoom] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    setHoveredId(null);
    setHiddenTypes(new Set());
    setZoom(1);
    neighbourhood(iri)
      .then((body) => {
        if (!cancelled) setData(body);
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [iri, reloadTick]);

  const presentTypes = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    for (const node of data.nodes.slice(1)) {
      if (node.type && TYPE_FILL[node.type]) seen.add(node.type);
    }
    return [...seen];
  }, [data]);

  const filteredData = useMemo(() => {
    if (!data || hiddenTypes.size === 0) return data;
    const centre = data.nodes[0];
    const keptNodes = [
      centre,
      ...data.nodes.slice(1).filter((node) => !node.type || !hiddenTypes.has(node.type)),
    ];
    const keptIds = new Set(keptNodes.map((n) => n.id));
    const keptEdges = data.edges.filter((e) => keptIds.has(e.source) && keptIds.has(e.target));
    return { ...data, nodes: keptNodes, edges: keptEdges };
  }, [data, hiddenTypes]);

  function toggleType(type: string) {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }

  if (error !== null) {
    return (
      <ErrorState
        status={error.status}
        message={error.message}
        compact
        onRetry={() => setReloadTick((n) => n + 1)}
      />
    );
  }
  if (data === null || filteredData === null) {
    return <p className="status">Loading the neighbourhood…</p>;
  }
  if (data.nodes.length <= 1) {
    return <p className="empty">No connected entities recorded.</p>;
  }

  const { placed, paths, radius } = layout(filteredData.nodes, filteredData.edges);
  const baseSize = 2 * (radius + 95);
  const size = baseSize / zoom;
  const half = size / 2;

  const hoveredPredicates = hoveredId
    ? [
        ...new Set(
          paths
            .filter((p) => p.sourceId === hoveredId || p.targetId === hoveredId)
            .map((p) => predicateName(p.predicate)),
        ),
      ]
    : [];

  function exportSvg() {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
    styleEl.textContent = `
      text { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 11px; fill: #111318; }
      .centre { font-weight: 700; }
      line { stroke: #9aa7bc; stroke-width: 1.4; }
      marker path { fill: #9aa7bc; }
    `;
    clone.insertBefore(styleEl, clone.firstChild);
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("x", String(-half));
    bg.setAttribute("y", String(-half));
    bg.setAttribute("width", String(size));
    bg.setAttribute("height", String(size));
    bg.setAttribute("fill", "#ffffff");
    clone.insertBefore(bg, styleEl.nextSibling);

    const serializer = new XMLSerializer();
    const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const local = iri.split("#").pop() ?? "graph";
    link.href = url;
    link.download = `neighbourhood-${local}.svg`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Downloaded neighbourhood graph (.svg)");
  }

  return (
    <figure className="graph">
      <div className="graph-toolbar">
        <span className="graph-inspector">
          {hoveredPredicates.length > 0
            ? `hr:${hoveredPredicates.join(", hr:")}`
            : `${placed.length - 1} neighbour${placed.length - 1 === 1 ? "" : "s"} shown`}
        </span>
        <div className="graph-zoom-group" role="group" aria-label="Graph controls">
          <button
            type="button"
            className="btn-sm"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.25).toFixed(2))))}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="btn-sm"
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="btn-sm"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.25).toFixed(2))))}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="btn-sm"
            onClick={exportSvg}
            title="Download neighbourhood graph as SVG"
          >
            Export .svg
          </button>
        </div>
      </div>

      <div className="graph-canvas">
        <svg
          ref={svgRef}
          viewBox={`${-half} ${-half} ${size} ${size}`}
          role="group"
          aria-label={`Neighbourhood of ${placed[0]?.label ?? "this entity"}: ${placed.length - 1} connected entities`}
        >
          <g className="edges">
            {paths.map((path, index) => {
              const isConnected =
                hoveredId !== null && (path.sourceId === hoveredId || path.targetId === hoveredId);
              const highlighted = hoveredId === null || isConnected;
              return (
                <line
                  key={`${path.sourceId}-${path.targetId}-${index}`}
                  x1={path.source.x}
                  y1={path.source.y}
                  x2={path.target.x}
                  y2={path.target.y}
                  markerEnd="url(#arrow)"
                  className={`neighbourhood-edge${isConnected ? " neighbourhood-edge-active" : ""}`}
                  style={{
                    opacity: highlighted ? 1 : 0.18,
                    animationDelay: `${Math.min(index * 18, 240)}ms`,
                  }}
                >
                  <title>{predicateName(path.predicate)}</title>
                </line>
              );
            })}
          </g>
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 z" />
            </marker>
          </defs>
          {placed.map((node, index) => {
            const anchor = index === 0 ? "middle" : node.point.x >= 0 ? "start" : "end";
            const dx = index === 0 ? 0 : node.point.x >= 0 ? 10 : -10;
            const label = shorten(node.label, node.id);
            const isDimmed = hoveredId !== null && hoveredId !== node.id && index !== 0;
            const isHovered = hoveredId === node.id;
            return (
              <a
                key={node.id}
                href={`#/entity?iri=${encodeURIComponent(node.id)}`}
                tabIndex={0}
                className={`graph-node neighbourhood-node${isHovered ? " neighbourhood-node-hover" : ""}`}
                style={{
                  opacity: isDimmed ? 0.32 : 1,
                  animationDelay: `${Math.min(index * 20, 260)}ms`,
                }}
                aria-label={`${label}${node.type ? ` (${node.type})` : ""}`}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(node.id)}
                onBlur={() => setHoveredId(null)}
              >
                <circle
                  cx={node.point.x}
                  cy={node.point.y}
                  r={index === 0 ? 11 : 7}
                  fill={TYPE_FILL[node.type ?? ""] ?? "#5f6773"}
                />
                <text
                  x={node.point.x + dx}
                  y={node.point.y + (index === 0 ? -20 : 4)}
                  textAnchor={anchor}
                  className={index === 0 ? "graph-label centre" : "graph-label"}
                >
                  {label}
                </text>
              </a>
            );
          })}
        </svg>
      </div>

      {presentTypes.length > 0 && (
        <div className="graph-footer">
          <ul className="graph-legend" aria-label="Filter neighbour node types">
            {presentTypes.map((type) => {
              const visible = !hiddenTypes.has(type);
              return (
                <li key={type}>
                  <button
                    type="button"
                    className="legend-btn"
                    aria-pressed={visible}
                    onClick={() => toggleType(type)}
                  >
                    <span
                      className="legend-dot"
                      style={{ background: TYPE_FILL[type] }}
                      aria-hidden="true"
                    />
                    <span>{type}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {data.truncated && <figcaption>Showing the first 100 neighbours.</figcaption>}
    </figure>
  );
}
