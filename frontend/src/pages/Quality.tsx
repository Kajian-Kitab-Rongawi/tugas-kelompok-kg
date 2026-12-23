import { useEffect, useMemo, useState } from "react";
import { ApiError, quality, type QualityReport, type QualityResult } from "../api";
import { ErrorState } from "../components/ErrorState";
import { ShieldIcon } from "../components/Icons";

type SeverityFilter = "All" | "Violation" | "Warning" | "Info";

function localName(iri: string | null): string {
  if (iri === null) return "—";
  return iri.split(/[#/]/).pop() || iri;
}

function Node({ iri, label }: { iri: string | null; label: string | null }) {
  if (iri === null) return <span className="muted">—</span>;
  return (
    <a href={`#/entity?iri=${encodeURIComponent(iri)}`} title={iri}>
      {label ?? localName(iri)}
    </a>
  );
}

function Severity({ severity }: { severity: QualityResult["severity"] }) {
  return <span className={`severity severity-${severity.toLowerCase()}`}>{severity}</span>;
}

function ShaclFlowVisual({ active = false }: { active?: boolean }) {
  return (
    <svg
      viewBox="0 0 360 72"
      className={`mini-flow-svg${active ? " mini-flow-active" : ""}`}
      role="img"
      aria-label="SHACL validation pipeline: Oxigraph Default Graph to pySHACL Shapes to Validation Report"
    >
      <g className="flow-step" style={{ animationDelay: "0ms" }}>
        <rect x="4" y="14" width="98" height="44" rx="4" className="flow-box" />
        <text x="53" y="33" textAnchor="middle" className="flow-title">
          Oxigraph
        </text>
        <text x="53" y="48" textAnchor="middle" className="flow-sub">
          Default graph
        </text>
      </g>

      <line x1="102" y1="36" x2="128" y2="36" className="flow-line flow-line-draw" />
      <polygon points="128,32 135,36 128,40" className="flow-arrow" />

      <g className="flow-step" style={{ animationDelay: "70ms" }}>
        <rect x="135" y="14" width="98" height="44" rx="4" className="flow-box flow-box-accent" />
        <text x="184" y="33" textAnchor="middle" className="flow-title">
          pySHACL
        </text>
        <text x="184" y="48" textAnchor="middle" className="flow-sub">
          Local shapes
        </text>
      </g>

      <line x1="233" y1="36" x2="260" y2="36" className="flow-line flow-line-draw" />
      <polygon points="260,32 267,36 260,40" className="flow-arrow" />

      <g className="flow-step" style={{ animationDelay: "140ms" }}>
        <rect x="267" y="14" width="89" height="44" rx="4" className="flow-box" />
        <text x="311" y="33" textAnchor="middle" className="flow-title">
          Report
        </text>
        <text x="311" y="48" textAnchor="middle" className="flow-sub">
          60s TTL cache
        </text>
      </g>
    </svg>
  );
}

export function Quality() {
  const [demo, setDemo] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("All");
  const [textFilter, setTextFilter] = useState("");
  const [report, setReport] = useState<QualityReport | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSeverityFilter("All");
    setTextFilter("");

    quality(demo)
      .then((body) => {
        if (!cancelled) setReport(body);
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setReport(null);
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
  }, [demo, reloadTick]);

  const shapeBreakdown = useMemo(() => {
    if (!report || report.results.length === 0) return [];
    const counts = new Map<string, { count: number; hasViolation: boolean }>();
    for (const row of report.results) {
      const name = localName(row.shape);
      const prev = counts.get(name) ?? { count: 0, hasViolation: false };
      counts.set(name, {
        count: prev.count + 1,
        hasViolation: prev.hasViolation || row.severity === "Violation",
      });
    }
    return [...counts.entries()]
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [report]);

  const maxShapeCount =
    shapeBreakdown.length > 0 ? Math.max(...shapeBreakdown.map((s) => s.count), 1) : 1;

  const filteredResults = useMemo(() => {
    if (!report) return [];
    const needle = textFilter.trim().toLowerCase();
    return report.results.filter((row) => {
      if (severityFilter !== "All" && row.severity !== severityFilter) return false;
      if (!needle) return true;
      const haystack = [
        localName(row.shape),
        row.focusLabel ?? "",
        localName(row.focusNode),
        localName(row.path),
        row.value ?? "",
        row.message ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [report, severityFilter, textFilter]);

  return (
    <article>
      <div className="section-banner">
        <div className="section-banner-copy">
          <h2 className="section-banner-title">Data Quality &amp; SHACL Audit</h2>
          <p className="section-banner-sub">
            Verify structural integrity of the default graph in Oxigraph against offline SHACL
            shapes—toggle demo violations to inspect every constraint rule in action.
          </p>
        </div>
        <div className="section-banner-visual">
          <ShaclFlowVisual active={loading} />
        </div>
      </div>

      <div className="card quality-controls">
        <label className="toggle">
          <input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />
          <span>Include demo violations</span>
        </label>

      </div>

      {loading && (
        <div role="status" aria-live="polite">
          <p className="status">Validating default graph against SHACL shapes…</p>
          <div className="kpi-grid" aria-hidden="true">
            <div className="kpi-card">
              <div className="skeleton-bar skeleton-bar-lg" />
            </div>
            <div className="kpi-card">
              <div className="skeleton-bar skeleton-bar-lg" />
            </div>
            <div className="kpi-card">
              <div className="skeleton-bar skeleton-bar-lg" />
            </div>
          </div>
          <div className="card skeleton-stack" aria-hidden="true">
            <div className="skeleton-bar" />
            <div className="skeleton-bar" />
            <div className="skeleton-bar" />
          </div>
        </div>
      )}

      {error !== null && (
        <ErrorState
          status={error.status}
          message={error.message}
          onRetry={() => setReloadTick((n) => n + 1)}
        />
      )}

      {report !== null && !loading && (
        <div key={`report-${String(demo)}`} className="panel-enter">
          <div className="quality-overview-grid">
            <div className="kpi-card gauge-card">
              <svg
                viewBox="0 0 88 88"
                className="gauge-svg"
                role="img"
                aria-label={
                  report.conforms
                    ? "Graph conforms to all SHACL shapes"
                    : `Graph has ${report.violationCount} violations and ${report.warningCount} warnings`
                }
              >
                <circle cx="44" cy="44" r="36" fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke={
                    report.conforms
                      ? "var(--ok)"
                      : report.violationCount > 0
                        ? "var(--danger)"
                        : "var(--warn)"
                  }
                  strokeWidth="8"
                  strokeDasharray={2 * Math.PI * 36}
                  strokeDashoffset={
                    report.conforms
                      ? 0
                      : (2 * Math.PI * 36) *
                        Math.min(0.85, Math.max(0.25, report.violationCount / (report.results.length + 2)))
                  }
                  transform="rotate(-90 44 44)"
                />
                <text x="44" y="47" textAnchor="middle" className="gauge-text">
                  {report.conforms ? "PASS" : `${report.results.length}`}
                </text>
              </svg>
              <div>
                <p className="kpi-label">SHACL Status</p>
                <p className={`kpi-value ${report.conforms ? "kpi-ok" : "kpi-danger"}`}>
                  {report.conforms ? "Conforms" : "Non-conforming"}
                </p>
              </div>
            </div>

            <div className="kpi-card">
              <p className="kpi-label">Violations</p>
              <p className={`kpi-value ${report.violationCount > 0 ? "kpi-danger" : ""}`}>
                {report.violationCount}
              </p>
              <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "var(--text-xs)" }}>
                Blocking constraint failures
              </p>
            </div>

            <div className="kpi-card">
              <p className="kpi-label">Warnings</p>
              <p className={`kpi-value ${report.warningCount > 0 ? "kpi-warn" : ""}`}>
                {report.warningCount}
              </p>
              <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "var(--text-xs)" }}>
                Advisory data-quality notices
              </p>
            </div>
          </div>

          {shapeBreakdown.length > 0 && (
            <details className="card quality-shape-disclosure">
              <summary className="quality-shape-summary">
                <span className="card-title">Findings by SHACL Shape</span>
                <span className="muted">Click a shape to filter findings</span>
              </summary>
              <ul className="bar-chart">
                {shapeBreakdown.map((item) => {
                  const pct = Math.max(8, Math.round((item.count / maxShapeCount) * 100));
                  return (
                    <li key={item.name} className="bar-row">
                      <div className="bar-head">
                        <button
                          type="button"
                          className="bar-filter-btn mono"
                          onClick={() =>
                            setTextFilter((curr) => (curr === item.name ? "" : item.name))
                          }
                        >
                          {item.name}
                        </button>
                        <span className="bar-count tabular">{item.count}</span>
                      </div>
                      <div className="bar-track" aria-hidden="true">
                        <div
                          className={`bar-fill ${item.hasViolation ? "bar-fill-danger" : "bar-fill-warn"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}

          <section className="card">
            <div className="quality-results-header">
              <h3 className="card-title">Validation results</h3>
              {report.results.length > 0 && (
                <div className="quality-results-filters">
                  <label htmlFor="quality-filter">Filter findings</label>
                  <input
                    id="quality-filter"
                    type="search"
                    className="quality-filter-input"
                    value={textFilter}
                    onChange={(event) => setTextFilter(event.target.value)}
                    placeholder="Shape, node, message…"
                  />
                  <div className="filter-bar" role="group" aria-label="Filter by severity">
                    {(["All", "Violation", "Warning"] as SeverityFilter[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        className="filter-pill"
                        aria-pressed={severityFilter === level}
                        onClick={() => setSeverityFilter(level)}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {report.results.length === 0 ? (
              <div className="clean-state-box">
                <ShieldIcon width={28} height={28} className="clean-state-icon" />
                <div>
                  <p className="clean-state-title">No data-quality problems found.</p>
                  <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "var(--text-sm)" }}>
                    All entities, employment dates, skills, and relationships satisfy the local
                    SHACL shapes. Enable “Include demo violations” above to preview constraint
                    reporting.
                  </p>
                </div>
              </div>
            ) : filteredResults.length === 0 ? (
              <p className="empty">No results match the current filter.</p>
            ) : (
              <div className="results-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Shape</th>
                      <th scope="col">Severity</th>
                      <th scope="col">Focus node</th>
                      <th scope="col">Path</th>
                      <th scope="col">Value</th>
                      <th scope="col">Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((row, index) => (
                      <tr key={index}>
                        <td className="mono" title={row.shape}>
                          {localName(row.shape)}
                        </td>
                        <td>
                          <Severity severity={row.severity} />
                        </td>
                        <td>
                          <Node iri={row.focusNode} label={row.focusLabel} />
                        </td>
                        <td className="mono" title={row.path ?? ""}>
                          {row.path === null ? "—" : localName(row.path)}
                        </td>
                        <td>{row.value ?? "—"}</td>
                        <td className="wrap-cell">{row.message ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </article>
  );
}
