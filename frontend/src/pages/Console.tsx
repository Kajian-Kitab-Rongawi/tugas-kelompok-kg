import { useEffect, useMemo, useRef, useState } from "react";
import {
  adHocQuery,
  isHrIri,
  queries,
  toApiError,
  type QueryInfo,
  type QueryResult,
} from "../api";
import { ConsoleHistory } from "../components/ConsoleHistory";
import { ErrorState } from "../components/ErrorState";
import { CopyIcon, LinkIcon, ResetIcon } from "../components/Icons";
import { notify } from "../components/Toast";
import { clearQueryHistory, pushQueryHistory, readQueryHistory } from "../storage";

const PREFIXES = `PREFIX hr:   <https://example.org/hr#>
PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX owl:  <http://www.w3.org/2002/07/owl#>
`;

const ROW_LIMIT = 500;
const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform);
const RUN_SHORTCUT_KEY = IS_MAC ? "⌘⏎" : "Ctrl ⏎";
const RUN_SHORTCUT_LABEL = IS_MAC ? "⌘+Enter" : "Ctrl+Enter";
const SCROLL_START_SPEED = 220;
const SCROLL_MAX_SPEED = 1100;
const SCROLL_ACCELERATION = 2800;
const SCROLL_DECELERATION = 2400;

type SortState = { col: number; dir: "asc" | "desc" } | null;

function escapeCsv(value: string | null): string {
  const text = value ?? "";
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function shortLabel(val: string | null): string {
  if (!val) return "—";
  if (val.includes("#")) return val.split("#").pop() ?? val;
  if (val.startsWith("http://") || val.startsWith("https://")) {
    return val.split("/").pop() ?? val;
  }
  return val;
}

function Cell({ value }: { value: string | null }) {
  if (value === null) return <td className="muted">—</td>;
  if (isHrIri(value)) {
    const local = value.split("#").pop() ?? value;
    return (
      <td className="mono">
        <a href={`#/entity?iri=${encodeURIComponent(value)}`} title={value}>
          hr:{local}
        </a>
      </td>
    );
  }
  return <td>{value}</td>;
}

function Bindings({ result }: { result: Extract<QueryResult, { kind: "bindings" }> }) {
  const [sort, setSort] = useState<SortState>(null);
  const [rowFilter, setRowFilter] = useState("");
  const [copiedTsv, setCopiedTsv] = useState(false);

  useEffect(() => {
    setSort(null);
    setRowFilter("");
  }, [result]);

  const filteredRows = useMemo(() => {
    const needle = rowFilter.trim().toLowerCase();
    if (!needle) return result.rows;
    return result.rows.filter((row) =>
      row.some((cell) => (cell ?? "").toLowerCase().includes(needle)),
    );
  }, [result.rows, rowFilter]);

  const sortedRows = useMemo(() => {
    if (!sort) return filteredRows;
    const { col, dir } = sort;
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const av = a[col] ?? "";
      const bv = b[col] ?? "";
      const cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
      return dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filteredRows, sort]);

  // Detect a clean numeric column for a quick visual bar preview (when 2–15 rows)
  const numericPreview = useMemo(() => {
    if (result.columns.length < 2 || sortedRows.length < 2 || sortedRows.length > 15) {
      return null;
    }
    const numCol = result.columns.findIndex((_, idx) => {
      if (idx === 0) return false;
      return sortedRows.every((row) => row[idx] !== null && /^\d+(\.\d+)?$/.test(row[idx] ?? ""));
    });
    if (numCol === -1) return null;
    const items = sortedRows.map((row) => ({
      label: shortLabel(row[0]),
      iri: row[0] && isHrIri(row[0]) ? row[0] : null,
      value: Number(row[numCol] ?? 0),
    }));
    const maxVal = Math.max(...items.map((i) => i.value), 1);
    return { colName: result.columns[numCol], items, maxVal };
  }, [result.columns, sortedRows]);

  const rows = sortedRows.slice(0, ROW_LIMIT);
  const withheld = sortedRows.length - rows.length;

  function toggleSort(colIndex: number) {
    setSort((prev) => {
      if (!prev || prev.col !== colIndex) return { col: colIndex, dir: "asc" };
      if (prev.dir === "asc") return { col: colIndex, dir: "desc" };
      return null;
    });
  }

  function exportCsv() {
    const lines = [
      result.columns.map(escapeCsv).join(","),
      ...sortedRows.map((row) => result.columns.map((_, idx) => escapeCsv(row[idx] ?? null)).join(",")),
    ];
    downloadFile("sparql-results.csv", lines.join("\n"), "text/csv;charset=utf-8");
    notify(`Downloaded ${sortedRows.length} rows as CSV`);
  }

  function exportJson() {
    const payload = sortedRows.map((row) =>
      Object.fromEntries(result.columns.map((col, idx) => [col, row[idx] ?? null])),
    );
    downloadFile("sparql-results.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    notify(`Downloaded ${sortedRows.length} rows as JSON`);
  }

  function copyTsv() {
    const lines = [
      result.columns.join("\t"),
      ...sortedRows.map((row) =>
        result.columns.map((_, idx) => (row[idx] ?? "").replace(/\t|\r|\n/g, " ")).join("\t"),
      ),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).then(() => {
      setCopiedTsv(true);
      notify("Copied query results as TSV");
      setTimeout(() => setCopiedTsv(false), 1500);
    });
  }

  if (result.columns.length === 0) {
    return <p className="status">The query returned no columns.</p>;
  }

  return (
    <>
      {numericPreview && (
        <div className="inline-chart-box">
          <div className="section-bar" style={{ marginBottom: "0.5rem" }}>
            <span className="muted" style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
              Visual summary ({numericPreview.colName})
            </span>
          </div>
          <ul className="bar-chart">
            {numericPreview.items.map((item, idx) => {
              const pct = Math.max(6, Math.round((item.value / numericPreview.maxVal) * 100));
              return (
                <li key={`${item.label}-${idx}`} className="bar-row">
                  <div className="bar-head">
                    {item.iri ? (
                      <a href={`#/entity?iri=${encodeURIComponent(item.iri)}`} className="bar-label">
                        {item.label}
                      </a>
                    ) : (
                      <span className="bar-label">{item.label}</span>
                    )}
                    <span className="bar-count tabular">{item.value.toLocaleString()}</span>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div className="bar-fill bar-fill-accent" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="result-toolbar">
        <div className="action-row" style={{ marginTop: 0 }}>
          <button type="button" className="btn-sm" onClick={exportCsv} disabled={sortedRows.length === 0}>
            Download CSV
          </button>
          <button type="button" className="btn-sm" onClick={exportJson} disabled={sortedRows.length === 0}>
            Download JSON
          </button>
          <button
            type="button"
            className={`btn-sm${copiedTsv ? " btn-copied" : ""}`}
            onClick={copyTsv}
            disabled={sortedRows.length === 0}
          >
            {copiedTsv ? "Copied TSV" : "Copy TSV"}
          </button>
        </div>
        <div className="inline-controls">
          <label htmlFor="result-row-filter" className="sr-only">
            Filter result rows
          </label>
          <input
            id="result-row-filter"
            type="search"
            className="quality-filter-input"
            value={rowFilter}
            onChange={(event) => setRowFilter(event.target.value)}
            placeholder="Filter rows…"
          />
        </div>
      </div>
      <div className="results-table">
        <table>
          <thead>
            <tr>
              {result.columns.map((column, colIndex) => {
                const active = sort?.col === colIndex;
                const ariaSort = !active ? "none" : sort.dir === "asc" ? "ascending" : "descending";
                return (
                  <th key={column} scope="col" aria-sort={ariaSort}>
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort(colIndex)}
                    >
                      <span>{column}</span>
                      <span aria-hidden="true">
                        {!active ? "⇅" : sort.dir === "asc" ? "↑" : "↓"}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {result.columns.map((column, position) => (
                  <Cell key={column} value={row[position]} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="status tabular" role="status">
        {rows.length === 0 && (rowFilter.trim() ? "No rows match the filter." : "No rows.")}
        {rows.length > 0 &&
          `Showing ${rows.length} of ${sortedRows.length}${
            sortedRows.length !== result.rows.length ? ` filtered (${result.rows.length} total)` : ""
          } rows${withheld > 0 ? `; ${withheld} withheld.` : "."}`}
      </p>
    </>
  );
}

function Result({ result }: { result: QueryResult }) {
  if (result.kind === "bindings") return <Bindings result={result} />;
  if (result.kind === "boolean") {
    return (
      <p className="status">
        The store answered <strong>{String(result.value)}</strong>.
      </p>
    );
  }
  return (
    <>
      <div className="action-row" style={{ marginTop: 0, marginBottom: "0.65rem" }}>
        <button
          type="button"
          className="btn-sm"
          onClick={() => {
            downloadFile("sparql-graph.ttl", result.data, "text/turtle;charset=utf-8");
            notify("Downloaded graph as Turtle (.ttl)");
          }}
        >
          Download .ttl
        </button>
      </div>
      <pre className="turtle" aria-label="Turtle result">
        {result.data}
      </pre>
    </>
  );
}

export function Console({
  initialQuery = null,
  initialSparql = null,
  focusEditor = false,
  onEditorFocused,
}: {
  initialQuery?: string | null;
  initialSparql?: string | null;
  focusEditor?: boolean;
  onEditorFocused?: () => void;
}) {
  const [catalogue, setCatalogue] = useState<QueryInfo[] | null>(null);
  const [selected, setSelected] = useState("");
  const [sparql, setSparql] = useState(() => initialSparql || PREFIXES);
  const [history, setHistory] = useState<string[]>(() => readQueryHistory());
  const [result, setResult] = useState<QueryResult | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef(false);
  const cancelScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (initialSparql) {
      setSparql(initialSparql);
    }
  }, [initialSparql]);

  useEffect(() => {
    if (!pendingScrollRef.current || (result === null && error === null)) return;
    pendingScrollRef.current = false;
    const target = result !== null ? resultRef.current : errorRef.current;
    if (!target) return;

    cancelScrollRef.current?.();

    const header = document.querySelector<HTMLElement>(".utilities-bar");
    const offset = (header?.getBoundingClientRect().height ?? 0) + 16;
    const desired = target.getBoundingClientRect().top + window.scrollY - offset;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const destination = Math.max(0, Math.min(maxScroll, desired));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo(0, destination);
      return;
    }

    let current = window.scrollY;
    if (Math.abs(destination - current) < 1) return;
    const direction = destination > current ? 1 : -1;
    let speed = SCROLL_START_SPEED;
    let lastTime = performance.now();
    let frameId = 0;

    const cancel = () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("touchstart", cancel);
      if (cancelScrollRef.current === cancel) cancelScrollRef.current = null;
    };

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const remaining = Math.abs(destination - current);
      if (remaining <= 0.5) {
        window.scrollTo(0, destination);
        cancel();
        return;
      }
      const stoppingDistance = (speed * speed) / (2 * SCROLL_DECELERATION);
      const nextSpeed =
        remaining <= stoppingDistance
          ? Math.max(0, speed - SCROLL_DECELERATION * dt)
          : Math.min(SCROLL_MAX_SPEED, speed + SCROLL_ACCELERATION * dt);
      const stepDistance = Math.min(remaining, ((speed + nextSpeed) / 2) * dt);
      speed = nextSpeed;
      if (stepDistance >= remaining - 0.5) {
        window.scrollTo(0, destination);
        cancel();
        return;
      }
      current += direction * stepDistance;
      window.scrollTo(0, current);
      frameId = requestAnimationFrame(step);
    };

    cancelScrollRef.current = cancel;
    window.addEventListener("wheel", cancel, { passive: true });
    window.addEventListener("touchstart", cancel, { passive: true });
    frameId = requestAnimationFrame(step);
  }, [result, error]);

  useEffect(() => () => cancelScrollRef.current?.(), []);

  useEffect(() => {
    if (!focusEditor || catalogue === null) return;
    textareaRef.current?.focus();
    onEditorFocused?.();
  }, [focusEditor, catalogue, onEditorFocused]);

  useEffect(() => {
    let cancelled = false;
    queries()
      .then((body) => {
        if (cancelled) return;
        setCatalogue(body.queries);
        setError(null);
      })
      .catch((exc: unknown) => {
        if (!cancelled) setError(toApiError(exc));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    if (!initialQuery || catalogue === null) return;
    const target = catalogue.find((query) => query.name === initialQuery);
    if (!target) return;
    setSelected(target.name);
    if (!initialSparql) setSparql(target.sparql);
  }, [initialQuery, initialSparql, catalogue]);

  if (error !== null && catalogue === null) {
    return (
      <article className="console-panel">
        <ErrorState
          status={error.status}
          title="Could not load the saved queries"
          message={error.message}
          onRetry={() => setReloadTick((n) => n + 1)}
        />
      </article>
    );
  }

  if (catalogue === null) {
    return <p className="status">Loading saved queries…</p>;
  }

  const options: QueryInfo[] = catalogue;

  function choose(name: string) {
    const next = options.find((query) => query.name === name);
    setSelected(name);
    setError(null);
    setResult(null);
    setElapsedMs(null);
    setSparql(next ? next.sparql : PREFIXES);
  }

  async function run(runner: () => Promise<QueryResult>) {
    setLoading(true);
    setResult(null);
    setElapsedMs(null);
    setError(null);
    const t0 = performance.now();
    try {
      const body = await runner();
      setResult(body);
      setElapsedMs(Math.max(1, Math.round(performance.now() - t0)));
    } catch (exc) {
      setError(toApiError(exc));
    } finally {
      setLoading(false);
    }
  }

  function runAdHoc() {
    pendingScrollRef.current = true;
    if (!sparql.trim()) {
      setError({ status: 400, message: "The query is empty." });
      setResult(null);
      return;
    }
    setHistory(pushQueryHistory(sparql));
    void run(() => adHocQuery(sparql));
  }

  function copySparql() {
    navigator.clipboard?.writeText(sparql).then(() => {
      setCopied(true);
      notify("Copied SPARQL query to clipboard");
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function shareSparqlLink() {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/console?q=${encodeURIComponent(sparql)}`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      notify("Copied shareable SPARQL link");
    });
  }

  function handleClearHistory() {
    clearQueryHistory();
    setHistory([]);
    notify("Cleared SPARQL query history");
  }

  const lineCount = Math.max(11, sparql.split("\n").length);

  return (
    <article className="console-panel">
      <section className="card panel-enter console-query-panel">
        <div className="console-query-picker">
          <label htmlFor="cq" className="console-query-label">
            Start from a saved query
          </label>
          <select
            id="cq"
            className="console-query-select"
            value={selected}
            onChange={(event) => choose(event.target.value)}
          >
            <option value="">Choose a saved query…</option>
            {options.map((query) => (
              <option key={query.name} value={query.name}>
                {query.label}
              </option>
            ))}
          </select>
          <p className="shortcut-hint">
            Loads the raw CQ template into the editor; edit its VALUES line to change parameters.
          </p>
        </div>
        <ConsoleHistory
          history={history}
          onPick={(query) => setSparql(query)}
          onClear={handleClearHistory}
        />
          <label htmlFor="sparql" className="sr-only">
            SPARQL query
          </label>
          <div className="sparql-editor">
            <div className="sparql-editor-bar">
              <div className="sparql-editor-meta">
                <span className="mono muted tabular" style={{ fontSize: "var(--text-2xs)" }}>
                  {sparql.split("\n").length} lines · {sparql.length} chars
                </span>
              </div>
              <div className="sparql-editor-tools">
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => setSparql(PREFIXES)}
                  title="Reset editor to default prefixes"
                  aria-label="Reset prefixes"
                >
                  <ResetIcon width={14} height={14} />
                  <span className="sparql-editor-tool-label">Reset prefixes</span>
                </button>
                <button
                  type="button"
                  className={`btn-sm${copied ? " btn-copied" : ""}`}
                  onClick={copySparql}
                  aria-label="Copy query"
                >
                  <CopyIcon width={14} height={14} />
                  <span className="sparql-editor-tool-label">
                    {copied ? "Copied" : "Copy query"}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={shareSparqlLink}
                  title="Copy a link that opens this query in Console"
                  aria-label="Share link"
                >
                  <LinkIcon width={14} height={14} />
                  <span className="sparql-editor-tool-label">Share link</span>
                </button>
              </div>
            </div>

            <div className="sparql-editor-body">
              <div ref={gutterRef} className="sparql-gutter mono tabular" aria-hidden="true">
                {Array.from({ length: lineCount }, (_, idx) => (
                  <span key={idx}>{idx + 1}</span>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                id="sparql"
                className="sparql-textarea"
                value={sparql}
                rows={11}
                spellCheck={false}
                onScroll={(event) => {
                  if (gutterRef.current) {
                    gutterRef.current.scrollTop = event.currentTarget.scrollTop;
                  }
                }}
                onChange={(event) => setSparql(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !loading) {
                    event.preventDefault();
                    runAdHoc();
                  }
                }}
              />
            </div>
          </div>
          <div className="action-row">
            <button
              type="button"
              className="btn-primary"
              onClick={runAdHoc}
              disabled={loading}
              title={`Run query (${RUN_SHORTCUT_LABEL})`}
            >
              <span>{loading ? "Running…" : "Run query"}</span>
              <kbd className="btn-kbd" aria-hidden="true">
                {RUN_SHORTCUT_KEY}
              </kbd>
            </button>
          </div>
      </section>

      {loading && (
        <p className="status" role="status">
          Running query against Oxigraph…
        </p>
      )}

      {error !== null && (
        <div ref={errorRef} style={{ marginTop: "1rem" }}>
          <ErrorState status={error.status} message={error.message} />
        </div>
      )}

      {result !== null && (
        <section ref={resultRef} className="card result-card-panel panel-enter console-results">
          <div className="result-header">
            <h3 className="card-title" style={{ margin: 0 }}>
              Result
            </h3>
            <div className="inline-controls">
              {elapsedMs !== null && <span className="tag tabular">{elapsedMs} ms</span>}
              {result.kind === "bindings" && (
                <span className="tag tabular">
                  {result.rows.length} row{result.rows.length === 1 ? "" : "s"} ·{" "}
                  {result.columns.length} col{result.columns.length === 1 ? "" : "s"}
                </span>
              )}
              <span className="tag tag-accent">{result.kind}</span>
            </div>
          </div>
          <Result result={result} />
        </section>
      )}

      {(result !== null || error !== null) && (
        <div className="console-scroll-tail" aria-hidden="true" />
      )}
    </article>
  );
}
