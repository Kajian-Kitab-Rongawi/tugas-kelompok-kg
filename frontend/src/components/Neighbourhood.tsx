import { useEffect, useState } from "react";
import { ApiError, neighbourhood, type NeighbourhoodResponse } from "../api";

type Point = { x: number; y: number };
type Placed = { id: string; label: string | null; type: string | null; point: Point };

const CENTRE: Point = { x: 0, y: 0 };
const MIN_RADIUS = 150;
const LABEL_LIMIT = 26;

/** Deterministic ring layout: the focused node is nodes[0], the rest keep the API's order. */
export function layout(
  nodes: NeighbourhoodResponse["nodes"],
  edges: NeighbourhoodResponse["edges"],
): { placed: Placed[]; paths: { source: Point; target: Point }[]; radius: number } {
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
    return [{ source, target }];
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

export function Neighbourhood({ iri }: { iri: string }) {
  const [data, setData] = useState<NeighbourhoodResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    neighbourhood(iri)
      .then((body) => {
        if (!cancelled) setData(body);
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(exc instanceof ApiError ? exc.message : String(exc));
      });
    return () => {
      cancelled = true;
    };
  }, [iri]);

  if (error !== null) {
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  }
  if (data === null) {
    return <p className="status">Loading the neighbourhood…</p>;
  }
  if (data.nodes.length <= 1) {
    return <p className="empty">No connected entities recorded.</p>;
  }

  const { placed, paths, radius } = layout(data.nodes, data.edges);
  const size = 2 * (radius + 90);
  const half = size / 2;

  return (
    <figure className="graph">
      <svg
        viewBox={`${-half} ${-half} ${size} ${size}`}
        role="group"
        aria-label={`Neighbourhood of ${placed[0]?.label ?? "this entity"}: ${placed.length - 1} connected entities`}
      >
        <g className="edges">
          {paths.map((path, index) => (
            <line
              key={index}
              x1={path.source.x}
              y1={path.source.y}
              x2={path.target.x}
              y2={path.target.y}
              markerEnd="url(#arrow)"
            />
          ))}
        </g>
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" />
          </marker>
        </defs>
        {placed.map((node, index) => {
          const anchor = index === 0 ? "middle" : node.point.x >= 0 ? "start" : "end";
          const dx = index === 0 ? 0 : node.point.x >= 0 ? 10 : -10;
          const label = shorten(node.label, node.id);
          return (
            <a
              key={node.id}
              href={`#/entity?iri=${encodeURIComponent(node.id)}`}
              tabIndex={0}
              aria-label={`${label}${node.type ? ` (${node.type})` : ""}`}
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
      {data.truncated && <figcaption>Showing the first 100 neighbours.</figcaption>}
    </figure>
  );
}
