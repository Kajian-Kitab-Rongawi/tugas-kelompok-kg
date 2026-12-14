import { useEffect, useState } from "react";
import { ApiError, quality, type QualityReport, type QualityResult } from "../api";

function localName(iri: string | null): string {
  if (iri === null) return "—";
  return iri.split(/[#/]/).pop() || iri;
}

function Node({ iri, label }: { iri: string | null; label: string | null }) {
  if (iri === null) return <>—</>;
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
  const [report, setReport] = useState<QualityReport | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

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

  return (
    <article>
      <h2>Data quality</h2>
      <label className="toggle">
        <input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />
        Include demo violations
      </label>

      {loading && (
        <p className="status" role="status">
          Validating…
        </p>
      )}

      {error !== null && (
        <p className="error" role="alert">
          {error.status > 0 ? `HTTP ${error.status}: ${error.message}` : error.message}
        </p>
      )}

      {report !== null && !loading && (
        <>
          <dl className="summary">
            <dt>Conforms</dt>
            <dd>{report.conforms ? "Yes" : "No"}</dd>
            <dt>Violations</dt>
            <dd>{report.violationCount}</dd>
            <dt>Warnings</dt>
            <dd>{report.warningCount}</dd>
          </dl>

          {report.results.length === 0 ? (
            <p className="empty">No data-quality problems found.</p>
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
                  {report.results.map((row, index) => (
                    <tr key={index}>
                      <td title={row.shape}>{localName(row.shape)}</td>
                      <td>
                        <Severity severity={row.severity} />
                      </td>
                      <td>
                        <Node iri={row.focusNode} label={row.focusLabel} />
                      </td>
                      <td title={row.path ?? ""}>{row.path === null ? "—" : localName(row.path)}</td>
                      <td>{row.value ?? "—"}</td>
                      <td>{row.message ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </article>
  );
}
