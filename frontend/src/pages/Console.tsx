import { useEffect, useMemo, useRef, useState } from "react";
import {
  adHocQuery,
  ApiError,
  displayName,
  isHrIri,
  queries,
  savedQuery,
  search,
  type ParamInfo,
  type QueryInfo,
  type QueryResult,
  type SearchResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import { notify } from "../components/Toast";
import { clearQueryHistory, pushQueryHistory, readQueryHistory } from "../storage";

const PREFIXES = `PREFIX hr:   <https://example.org/hr#>
PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX owl:  <http://www.w3.org/2002/07/owl#>
`;

const SNIPPETS: { label: string; query: string }[] = [
  {
    label: "Count by class",
    query: `${PREFIXES}
SELECT ?type (COUNT(?s) AS ?count)
WHERE {
  ?s a ?type .
}
GROUP BY ?type
ORDER BY DESC(?count)`,
  },
  {
    label: "Skills with Wikidata",
    query: `${PREFIXES}
SELECT ?skill ?label ?wikidata
WHERE {
  ?skill a hr:Skill ;
         rdfs:label ?label ;
         owl:sameAs ?wikidata .
}
ORDER BY ?label`,
  },
  {
    label: "Managers & reports",
    query: `${PREFIXES}
SELECT ?employee ?employeeLabel ?manager ?managerLabel
WHERE {
  ?employee hr:reportsTo ?manager .
  OPTIONAL { ?employee rdfs:label ?employeeLabel }
  OPTIONAL { ?manager rdfs:label ?managerLabel }
}
LIMIT 50`,
  },
  {
    label: "Sample 20 triples",
    query: `${PREFIXES}
SELECT ?s ?p ?o
WHERE {
  ?s ?p ?o .
}
LIMIT 20`,
  },
];

const PREFIX_DEFS: { prefix: string; line: string }[] = [
  { prefix: "hr:", line: "PREFIX hr:   <https://example.org/hr#>" },
  { prefix: "rdf:", line: "PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>" },
  { prefix: "rdfs:", line: "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>" },
  { prefix: "owl:", line: "PREFIX owl:  <http://www.w3.org/2002/07/owl#>" },
];

type DetectedQueryKind = { label: string; tone: "accent" | "danger" | "muted" };

function detectQueryKind(text: string): DetectedQueryKind {
  const stripped = text.replace(/#[^\n]*/g, " ");
  if (/\b(INSERT|DELETE|LOAD|CLEAR|DROP|CREATE|MOVE|COPY|ADD)\b/i.test(stripped)) {
    return { label: "UPDATE (blocked)", tone: "danger" };
  }
  const match = stripped.match(/\b(SELECT|ASK|CONSTRUCT|DESCRIBE)\b/i);
  if (match) {
    return { label: match[1].toUpperCase(), tone: "accent" };
  }
  return { label: "Draft", tone: "muted" };
}

const ROW_LIMIT = 500;

type ConsoleMode = "saved" | "adhoc";
type SortState = { col: number; dir: "asc" | "desc" } | null;

function initialValues(info: QueryInfo): Record<string, string> {
  return Object.fromEntries(info.params.map((param) => [param.name, param.example]));
}

function inputType(param: ParamInfo): string {
  if (param.type === "int") return "number";
  if (param.type === "date") return "date";
  return "text";
}

function toApiError(exc: unknown): { status: number; message: string } {
  return exc instanceof ApiError
    ? { status: exc.status, message: exc.message }
    : { status: 0, message: String(exc) };
}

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

function IriParamField({
  param,
  value,
  onChange,
}: {
  param: ParamInfo;
  value: string;
  onChange: (next: string) => void;
}) {
  const [lookup, setLookup] = useState("");
  const [matches, setMatches] = useState<SearchResult[]>([]);

  useEffect(() => {
    const text = lookup.trim();
    if (!text) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      search(text, 6)
        .then((res) => {
          if (!cancelled) setMatches(res.results);
        })
        .catch(() => {
          if (!cancelled) setMatches([]);
        });
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lookup]);

  return (
    <div className="iri-param-field">
      <label htmlFor={`param-${param.name}`}>
        {param.label}
        {param.required ? "" : " (optional)"}
      </label>
      <input
        id={`param-${param.name}`}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="https://example.org/hr#…"
      />
      <div className="iri-lookup-row">
        <label htmlFor={`lookup-${param.name}`} className="sr-only">
          Search entity by name for {param.label}
        </label>
        <input
          id={`lookup-${param.name}`}
          type="search"
          className="iri-lookup-input"
          value={lookup}
          onChange={(event) => setLookup(event.target.value)}
          placeholder="Or search by name to fill IRI…"
          autoComplete="off"
        />
      </div>
      {matches.length > 0 && (
        <ul className="compare-dropdown">
          {matches.map((row) => (
            <li key={row.iri}>
              <button
                type="button"
                className="modal-item"
                onClick={() => {
                  onChange(row.iri);
                  setLookup("");
                  setMatches([]);
                }}
              >
                <span className="modal-item-label">{displayName(row)}</span>
                <span className={`type-badge type-${row.type.toLowerCase()}`}>{row.type}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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

function QueryPipelineVisual({ active = false }: { active?: boolean }) {
  return (
    <svg
      viewBox="0 0 360 72"
      className={`mini-flow-svg${active ? " mini-flow-active" : ""}`}
      role="img"
      aria-label="Read-only query flow: Browser to FastAPI read-only guard to Oxigraph /query"
    >
      <g className="flow-step" style={{ animationDelay: "0ms" }}>
        <rect x="4" y="14" width="96" height="44" rx="4" className="flow-box" />
        <text x="52" y="33" textAnchor="middle" className="flow-title">
          Browser
        </text>
        <text x="52" y="48" textAnchor="middle" className="flow-sub">
          SPARQL UI
        </text>
      </g>

      <line x1="100" y1="36" x2="128" y2="36" className="flow-line flow-line-draw" />
      <polygon points="128,32 135,36 128,40" className="flow-arrow" />

      <g className="flow-step" style={{ animationDelay: "70ms" }}>
        <rect x="135" y="14" width="102" height="44" rx="4" className="flow-box flow-box-accent" />
        <text x="186" y="33" textAnchor="middle" className="flow-title">
          FastAPI Guard
        </text>
        <text x="186" y="48" textAnchor="middle" className="flow-sub">
          Read-only check
        </text>
      </g>

      <line x1="237" y1="36" x2="262" y2="36" className="flow-line flow-line-draw" />
      <polygon points="262,32 269,36 262,40" className="flow-arrow" />

      <g className="flow-step" style={{ animationDelay: "140ms" }}>
        <rect x="269" y="14" width="87" height="44" rx="4" className="flow-box" />
        <text x="312" y="33" textAnchor="middle" className="flow-title">
          Oxigraph
        </text>
        <text x="312" y="48" textAnchor="middle" className="flow-sub">
          /query (30s)
        </text>
      </g>
    </svg>
  );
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
            <span className="muted" style={{ fontSize: "0.8rem", fontWeight: 600 }}>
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
        <div className="topbar-right">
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
}: {
  initialQuery?: string | null;
  initialSparql?: string | null;
}) {
  const [mode, setMode] = useState<ConsoleMode>(() => (initialSparql ? "adhoc" : "saved"));
  const [catalogue, setCatalogue] = useState<QueryInfo[] | null>(null);
  const [selected, setSelected] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sparql, setSparql] = useState(() => initialSparql || PREFIXES);
  const [history, setHistory] = useState<string[]>(() => readQueryHistory());
  const [result, setResult] = useState<QueryResult | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialSparql) {
      setMode("adhoc");
      setSparql(initialSparql);
    }
  }, [initialSparql]);

  useEffect(() => {
    let cancelled = false;
    queries()
      .then((body) => {
        if (cancelled) return;
        setCatalogue(body.queries);
        const target =
          (initialQuery && body.queries.find((q) => q.name === initialQuery)) || body.queries[0];
        setSelected(target?.name ?? "");
        if (target) setValues(initialValues(target));
      })
      .catch((exc: unknown) => {
        if (!cancelled) setError(toApiError(exc));
      });
    return () => {
      cancelled = true;
    };
  }, [initialQuery, reloadTick]);

  if (error !== null && catalogue === null) {
    return (
      <article className="console-panel">
        <div className="section-banner">
          <div className="section-banner-copy">
            <h2 className="section-banner-title">SPARQL Console</h2>
            <p className="section-banner-sub">
              Could not load the saved competency queries from the backend.
            </p>
          </div>
          <div className="section-banner-visual">
            <QueryPipelineVisual />
          </div>
        </div>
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
  const info = options.find((query) => query.name === selected);

  function choose(name: string) {
    const next = options.find((query) => query.name === name);
    setSelected(name);
    setValues(next ? initialValues(next) : {});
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

  function runSaved() {
    setError(null);
    const params = Object.fromEntries(
      Object.entries(values).filter(([, value]) => value.trim() !== ""),
    );
    void run(() => savedQuery(selected, params));
  }

  function runAdHoc() {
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

  function insertPrefix(line: string) {
    setSparql((current) => `${line}\n${current}`);
  }

  const lineCount = Math.max(11, sparql.split("\n").length);
  const detectedKind = detectQueryKind(sparql);

  return (
    <article className="console-panel">
      <div className="section-banner">
        <div className="section-banner-copy">
          <h2 className="section-banner-title">SPARQL Console</h2>
          <p className="section-banner-sub">
            Execute the six curated HR competency queries or run read-only SELECT, ASK, CONSTRUCT,
            and DESCRIBE queries directly against local Oxigraph.
          </p>
        </div>
        <div className="section-banner-visual">
          <QueryPipelineVisual active={loading} />
        </div>
      </div>

      <div className="console-tabs" role="tablist" aria-label="Query mode">
        <button
          type="button"
          role="tab"
          className="console-tab"
          aria-selected={mode === "saved"}
          onClick={() => setMode("saved")}
        >
          Saved queries (CQ1–CQ5)
        </button>
        <button
          type="button"
          role="tab"
          className="console-tab"
          aria-selected={mode === "adhoc"}
          onClick={() => setMode("adhoc")}
        >
          Free-form SPARQL
        </button>
      </div>

      {mode === "saved" ? (
        <section key="mode-saved" className="card panel-enter">
          <h3 className="card-title">Saved competency queries</h3>
          <div className="cq-picker-grid stagger-list" role="group" aria-label="Select a saved competency query">
            {options.map((query) => (
              <button
                key={query.name}
                type="button"
                className={`cq-picker-card${query.name === selected ? " cq-picker-card-active" : ""}`}
                onClick={() => choose(query.name)}
              >
                <span className="cq-picker-title">{query.label}</span>
                <span className="cq-picker-meta">
                  {query.params.length === 0
                    ? "No parameters"
                    : `${query.params.length} parameter${query.params.length === 1 ? "" : "s"}`}
                </span>
              </button>
            ))}
          </div>

          <label htmlFor="cq" style={{ marginTop: "0.9rem" }}>
            Selected query
          </label>
          <select id="cq" value={selected} onChange={(event) => choose(event.target.value)}>
            {options.map((query) => (
              <option key={query.name} value={query.name}>
                {query.label}
              </option>
            ))}
          </select>

          {info !== undefined && info.params.length > 0 && (
            <div className="params">
              {info.params.map((param) =>
                param.type === "iri" ? (
                  <IriParamField
                    key={param.name}
                    param={param}
                    value={values[param.name] ?? ""}
                    onChange={(next) =>
                      setValues((current) => ({ ...current, [param.name]: next }))
                    }
                  />
                ) : (
                  <div key={param.name}>
                    <label htmlFor={`param-${param.name}`}>
                      {param.label}
                      {param.required ? "" : " (optional)"}
                    </label>
                    <input
                      id={`param-${param.name}`}
                      type={inputType(param)}
                      value={values[param.name] ?? ""}
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [param.name]: event.target.value }))
                      }
                    />
                  </div>
                ),
              )}
            </div>
          )}

          <div className="action-row">
            <button
              type="button"
              className="btn-primary"
              onClick={runSaved}
              disabled={loading || !selected}
            >
              {loading ? "Running…" : "Run saved query"}
            </button>
          </div>
        </section>
      ) : (
        <section key="mode-adhoc" className="card panel-enter">
          <h3 className="card-title">Free-form SPARQL</h3>
          <div className="quick-chips" style={{ marginBottom: "0.75rem" }}>
            <span>Snippets:</span>
            {SNIPPETS.map((snippet) => (
              <button
                key={snippet.label}
                type="button"
                className="chip-btn"
                onClick={() => setSparql(snippet.query)}
              >
                {snippet.label}
              </button>
            ))}
          </div>
          <label htmlFor="sparql" className="sr-only">
            SPARQL query
          </label>
          <div className="sparql-editor">
            <div className="sparql-editor-bar">
              <div className="sparql-editor-meta">
                <span
                  className={`tag ${
                    detectedKind.tone === "accent"
                      ? "tag-accent"
                      : detectedKind.tone === "danger"
                        ? "severity-violation"
                        : ""
                  }`}
                >
                  {detectedKind.label}
                </span>
                <span className="mono muted" style={{ fontSize: "0.75rem" }}>
                  SPARQL 1.1 · Read-only
                </span>
              </div>
              <div className="sparql-editor-meta">
                <span className="mono muted tabular" style={{ fontSize: "0.75rem" }}>
                  {sparql.split("\n").length} lines · {sparql.length} chars
                </span>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => setSparql(PREFIXES)}
                  title="Reset editor to default prefixes"
                >
                  Reset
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

            <div className="sparql-editor-foot">
              <span className="muted" style={{ fontSize: "0.75rem" }}>
                Prefixes:
              </span>
              {PREFIX_DEFS.map((item) => {
                const present = new RegExp(`PREFIX\\s+${item.prefix}`, "i").test(sparql);
                return (
                  <button
                    key={item.prefix}
                    type="button"
                    className={`prefix-chip mono${present ? " prefix-chip-on" : ""}`}
                    disabled={present}
                    onClick={() => insertPrefix(item.line)}
                    title={present ? `${item.prefix} declared` : `Insert ${item.line}`}
                  >
                    {present ? `✓ ${item.prefix}` : `+ ${item.prefix}`}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="action-row">
            <button type="button" className="btn-primary" onClick={runAdHoc} disabled={loading}>
              {loading ? "Running…" : "Run query"}
            </button>
            <button
              type="button"
              className={`btn-sm${copied ? " btn-copied" : ""}`}
              onClick={copySparql}
            >
              {copied ? "Copied" : "Copy query"}
            </button>
            <button
              type="button"
              className="btn-sm"
              onClick={shareSparqlLink}
              title="Copy a link that opens this query in Console"
            >
              Share link
            </button>
            <span className="shortcut-hint">Press Ctrl+Enter to run</span>
          </div>

          {history.length > 0 && (
            <div style={{ marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--border-subtle)" }}>
              <div className="section-bar" style={{ marginBottom: "0.35rem" }}>
                <span className="card-title" style={{ margin: 0 }}>
                  Recent queries
                </span>
                <button type="button" className="btn-sm" onClick={handleClearHistory}>
                  Clear
                </button>
              </div>
              <ul className="history-list">
                {history.map((item, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      className="history-item"
                      onClick={() => setSparql(item)}
                      title={item}
                    >
                      {item.replace(/\s+/g, " ")}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {loading && (
        <p className="status" role="status">
          Running query against Oxigraph…
        </p>
      )}

      {error !== null && (
        <div style={{ marginTop: "1rem" }}>
          <ErrorState status={error.status} message={error.message} />
        </div>
      )}

      {result !== null && (
        <section className="card result-card-panel panel-enter">
          <div className="result-header">
            <h3 className="card-title" style={{ margin: 0 }}>
              Result
            </h3>
            <div className="topbar-right">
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
    </article>
  );
}
