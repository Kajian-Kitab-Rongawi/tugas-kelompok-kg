import { useEffect, useState } from "react";
import {
  adHocQuery,
  ApiError,
  queries,
  savedQuery,
  type ParamInfo,
  type QueryInfo,
  type QueryResult,
} from "../api";

const PREFIXES = `PREFIX hr:   <https://example.org/hr#>
PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;

const ROW_LIMIT = 500;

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

function Cell({ value }: { value: string | null }) {
  return <td>{value ?? "—"}</td>;
}

function Bindings({ result }: { result: Extract<QueryResult, { kind: "bindings" }> }) {
  const rows = result.rows.slice(0, ROW_LIMIT);
  const withheld = result.rows.length - rows.length;

  if (result.columns.length === 0) {
    return <p className="status">The query returned no columns.</p>;
  }

  return (
    <>
      <div className="results-table">
        <table>
          <thead>
            <tr>
              {result.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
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
      <p className="status" role="status">
        {rows.length === 0 && "No rows."}
        {rows.length > 0 &&
          `Showing ${rows.length} of ${result.rows.length} rows${
            withheld > 0 ? `; ${withheld} withheld.` : "."
          }`}
      </p>
    </>
  );
}

function Result({ result }: { result: QueryResult }) {
  if (result.kind === "bindings") return <Bindings result={result} />;
  if (result.kind === "boolean") {
    return <p className="status">The store answered {String(result.value)}.</p>;
  }
  return (
    <pre className="turtle" aria-label="Turtle result">
      {result.data}
    </pre>
  );
}

export function Console() {
  const [catalogue, setCatalogue] = useState<QueryInfo[] | null>(null);
  const [selected, setSelected] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sparql, setSparql] = useState(PREFIXES);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queries()
      .then((body) => {
        if (cancelled) return;
        setCatalogue(body.queries);
        setSelected(body.queries[0]?.name ?? "");
        if (body.queries[0]) setValues(initialValues(body.queries[0]));
      })
      .catch((exc: unknown) => {
        if (!cancelled) setError(toApiError(exc));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error !== null && catalogue === null) {
    return (
      <article>
        <h2>Could not load the saved queries</h2>
        <p className="error" role="alert">
          {error.status > 0 ? `HTTP ${error.status}: ${error.message}` : error.message}
        </p>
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
    setError(null);
    try {
      setResult(await runner());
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
    void run(() => adHocQuery(sparql));
  }

  return (
    <article>
      <h2>SPARQL console</h2>
      <p className="muted">Read-only. Only SELECT, ASK, CONSTRUCT, and DESCRIBE are accepted.</p>

      <section>
        <h3>Saved query</h3>
        <label htmlFor="cq">Query</label>
        <select id="cq" value={selected} onChange={(event) => choose(event.target.value)}>
          {options.map((query) => (
            <option key={query.name} value={query.name}>
              {query.label}
            </option>
          ))}
        </select>

        {info !== undefined && info.params.length > 0 && (
          <div className="params">
            {info.params.map((param) => (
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
            ))}
          </div>
        )}

        <button type="button" onClick={runSaved} disabled={loading || !selected}>
          Run saved query
        </button>
      </section>

      <section>
        <h3>Free-form SPARQL</h3>
        <label htmlFor="sparql">SPARQL</label>
        <textarea
          id="sparql"
          value={sparql}
          rows={10}
          spellCheck={false}
          onChange={(event) => setSparql(event.target.value)}
        />
        <button type="button" onClick={runAdHoc} disabled={loading}>
          Run query
        </button>
      </section>

      {loading && (
        <p className="status" role="status">
          Running…
        </p>
      )}

      {error !== null && (
        <p className="error" role="alert">
          {error.status > 0 ? `HTTP ${error.status}: ${error.message}` : error.message}
        </p>
      )}

      {result !== null && (
        <section>
          <h3>Result</h3>
          <Result result={result} />
        </section>
      )}
    </article>
  );
}
