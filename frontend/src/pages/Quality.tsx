import { useEffect, useMemo, useState } from "react";
import { ApiError, quality, type QualityReport, type QualityResult } from "../api";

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

export function Quality() {
  const [demo, setDemo] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("All");
  const [textFilter, setTextFilter] = useState("");
  const [report, setReport] = useState<QualityReport | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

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
  }, [demo]);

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
      <div className="page-header">
        <h2 className="page-title">Data Quality</h2>
        <p className="page-subtitle">
          SHACL validation report for the default graph loaded in local Oxigraph.
        </p>
      </div>

      <div className="card quality-controls">
        <label className="toggle">
          <input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />
          <span>Include demo violations</span>
        </label>

        {report !== null && report.results.length > 0 && (
          <div className="topbar-right">
            <label htmlFor="quality-filter" style={{ margin: 0, fontWeight: 500, fontSize: "0.8rem" }}>
              Filter
            </label>
            <input
              id="quality-filter"
              type="search"
              className="quality-filter-input"
              value={textFilter}
              onChange={(event) => setTextFilter(event.target.value)}
              placeholder="Shape, node, message…"
            />
            <div className="filter-bar" style={{ margin: 0 }} role="group" aria-label="Filter by severity">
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
        <p className="error" role="alert">
          {error.status > 0 ? `HTTP ${error.status}: ${error.message}` : error.message}
        </p>
      )}

      {report !== null && !loading && (
        <div key={`report-${String(demo)}`} className="panel-enter">
          <div className="kpi-grid">
            <div className="kpi-card">
              <p className="kpi-label">Conformance</p>
              <p className={`kpi-value ${report.conforms ? "kpi-ok" : "kpi-danger"}`}>
                {report.conforms ? "Conforms" : "Non-conforming"}
              </p>
            </div>
            <div className="kpi-card">
              <p className="kpi-label">Violations</p>
              <p className={`kpi-value ${report.violationCount > 0 ? "kpi-danger" : ""}`}>
                {report.violationCount}
              </p>
            </div>
            <div className="kpi-card">
              <p className="kpi-label">Warnings</p>
              <p className={`kpi-value ${report.warningCount > 0 ? "kpi-warn" : ""}`}>
                {report.warningCount}
              </p>
            </div>
          </div>

          <section className="card">
            <h3 className="card-title">Validation results</h3>
            {report.results.length === 0 ? (
              <p className="empty">No data-quality problems found.</p>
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
