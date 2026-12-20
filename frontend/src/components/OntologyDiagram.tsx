import type { EntityClass, GraphOverview } from "../api";

type NodeDef = {
  id: EntityClass;
  label: string;
  x: number;
  y: number;
  color: string;
};

const NODES: NodeDef[] = [
  { id: "Employee", label: "Employee", x: 185, y: 112, color: "#6696ff" },
  { id: "OrgUnit", label: "OrgUnit", x: 56, y: 34, color: "#8db3c7" },
  { id: "Company", label: "Company", x: 320, y: 34, color: "#34d399" },
  { id: "Position", label: "Position", x: 320, y: 190, color: "#f07b8a" },
  { id: "Skill", label: "Skill", x: 185, y: 204, color: "#b68df2" },
  { id: "Project", label: "Project", x: 56, y: 190, color: "#e59956" },
];

const EDGES: { x1: number; y1: number; x2: number; y2: number; label: string; lx: number; ly: number }[] = [
  { x1: 145, y1: 96, x2: 96, y2: 56, label: "belongsTo", lx: 112, ly: 66 },
  { x1: 225, y1: 96, x2: 278, y2: 56, label: "atCompany", lx: 256, ly: 66 },
  { x1: 225, y1: 128, x2: 278, y2: 170, label: "hasPosition", lx: 266, ly: 146 },
  { x1: 185, y1: 136, x2: 185, y2: 180, label: "hasSkill", lx: 185, ly: 162 },
  { x1: 145, y1: 128, x2: 96, y2: 170, label: "collaboratedOn", lx: 100, ly: 146 },
];

export function OntologyDiagram({
  overview,
  activeClass,
  onSelectClass,
}: {
  overview: GraphOverview | null;
  activeClass: EntityClass;
  onSelectClass: (cls: EntityClass) => void;
}) {
  return (
    <div className="ontology-panel">
      <div className="ontology-panel-head">
        <span className="ontology-panel-title">HR Ontology Graph Model</span>
        <span className="ontology-panel-hint">Click a class to browse</span>
      </div>
      <svg
        viewBox="0 0 376 236"
        className="ontology-svg"
        role="group"
        aria-label="Interactive HR ontology schema diagram"
      >
        {/* Self-loop for reportsTo on Employee */}
        <path
          d="M 168 88 C 154 50, 216 50, 202 88"
          fill="none"
          className="ontology-edge-line"
        />
        <text x="185" y="54" textAnchor="middle" className="ontology-edge-label">
          reportsTo
        </text>

        {/* Relation lines */}
        {EDGES.map((edge) => (
          <g key={edge.label}>
            <line
              x1={edge.x1}
              y1={edge.y1}
              x2={edge.x2}
              y2={edge.y2}
              className="ontology-edge-line"
            />
            <text x={edge.lx} y={edge.ly} textAnchor="middle" className="ontology-edge-label">
              {edge.label}
            </text>
          </g>
        ))}

        {/* Class nodes */}
        {NODES.map((node) => {
          const isActive = node.id === activeClass;
          const count = overview ? overview.counts[node.id] : null;
          const w = 92;
          const h = 42;
          return (
            <g
              key={node.id}
              className={`ontology-node${isActive ? " ontology-node-active" : ""}`}
              tabIndex={0}
              role="button"
              aria-label={`Browse ${node.label}${count !== null ? ` (${count})` : ""}`}
              onClick={() => onSelectClass(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectClass(node.id);
                }
              }}
            >
              <rect
                x={node.x - w / 2}
                y={node.y - h / 2}
                width={w}
                height={h}
                rx="4"
                className={`ontology-node-rect${isActive ? " ontology-node-rect-active" : ""}`}
                style={isActive ? { stroke: node.color } : undefined}
              />
              <circle
                cx={node.x - w / 2 + 12}
                cy={node.y - 6}
                r="3.5"
                fill={node.color}
              />
              <text
                x={node.x - w / 2 + 21}
                y={node.y - 2}
                textAnchor="start"
                className="ontology-node-label"
              >
                {node.label}
              </text>
              <text
                x={node.x - w / 2 + 21}
                y={node.y + 13}
                textAnchor="start"
                className="ontology-node-count"
              >
                {count !== null ? count.toLocaleString() : "—"}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
