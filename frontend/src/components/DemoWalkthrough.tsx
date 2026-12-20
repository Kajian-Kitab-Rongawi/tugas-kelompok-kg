import { useEffect, useState } from "react";

type DemoStep = {
  id: string;
  title: string;
  summary: string;
  href: string;
  actionLabel: string;
};

const STEPS: DemoStep[] = [
  {
    id: "directory",
    title: "1. Explore Directory & Live Graph Overview",
    summary:
      "Show the interactive HR Ontology Diagram, live entity counts, Graph Composition bar, Top Skills, and Browse Directory.",
    href: "#/",
    actionLabel: "Open Directory",
  },
  {
    id: "org",
    title: "2. Browse Organisation Reporting Tree",
    summary:
      "Expand the hr:reportsTo hierarchy from top-level managers downward and filter by employee or unit.",
    href: "#/org",
    actionLabel: "Open Org Chart",
  },
  {
    id: "compare",
    title: "3. Compare Entities & Position Skill-Gap",
    summary:
      "Pick two employees to see shared skills/projects/employers, or compare an Employee against a Position for Skill-Gap analysis.",
    href: "#/compare",
    actionLabel: "Open Compare",
  },
  {
    id: "console",
    title: "4. Run Competency Queries (CQ1–CQ5) & SPARQL",
    summary:
      "Run saved CQ1–CQ5 queries or test the read-only SPARQL editor with snippets, CSV/JSON export, and shareable links.",
    href: "#/console",
    actionLabel: "Open Console",
  },
  {
    id: "quality",
    title: "5. Audit SHACL Data Quality",
    summary:
      "Review the SHACL conformance gauge, then toggle “Include demo violations” to demonstrate constraint reporting by shape.",
    href: "#/quality",
    actionLabel: "Open Data Quality",
  },
];

export function DemoWalkthrough({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [done, setDone] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function markAndGo(step: DemoStep) {
    setDone((prev) => new Set(prev).add(step.id));
    onClose();
    window.location.hash = step.href;
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-dialog demo-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Presentation demo walkthrough"
      >
        <div className="modal-head">
          <div>
            <strong className="shortcuts-title">Demo Walkthrough</strong>
            <span className="muted tabular" style={{ marginLeft: "0.6rem", fontSize: "0.78rem" }}>
              {done.size}/{STEPS.length} visited
            </span>
          </div>
          <button type="button" className="btn-sm" onClick={onClose}>
            Esc
          </button>
        </div>
        <div className="modal-body">
          <ol className="demo-step-list stagger-list">
            {STEPS.map((step) => {
              const visited = done.has(step.id);
              return (
                <li key={step.id} className={`demo-step-row${visited ? " demo-step-done" : ""}`}>
                  <div className="demo-step-copy">
                    <span className="demo-step-title">
                      {visited ? "✓ " : ""}
                      {step.title}
                    </span>
                    <p className="demo-step-summary">{step.summary}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => markAndGo(step)}
                  >
                    {step.actionLabel} →
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
