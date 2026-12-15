import { useEffect, useMemo, useState } from "react";
import { ApiError, displayName, search, type SearchResult } from "../api";

export function Search() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      setError(null);
      setStatus("");
      return;
    }

    let cancelled = false;
    setStatus("Searching…");
    const timer = setTimeout(async () => {
      try {
        const body = await search(text);
        if (cancelled) return;
        setResults(body.results);
        setTruncated(body.truncated);
        setError(null);
        setStatus(body.results.length === 0 ? `No matches for “${text}”.` : "");
      } catch (exc) {
        if (cancelled) return;
        setResults([]);
        setTruncated(false);
        setError(exc instanceof ApiError ? exc.message : String(exc));
        setStatus("");
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const groups = useMemo(() => {
    const byType = new Map<string, SearchResult[]>();
    for (const row of results ?? []) {
      byType.set(row.type, [...(byType.get(row.type) ?? []), row]);
    }
    return [...byType.entries()];
  }, [results]);

  return (
    <section>
      <label htmlFor="search">Find a person, company, project, skill, or unit</label>
      <input
        id="search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="e.g. ana"
      />
      <p className="status" role="status" aria-live="polite">
        {status}
      </p>
      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {truncated && <p className="status">Showing the first 20 matches. Type more to narrow them.</p>}
      {groups.map(([type, rows]) => (
        <section key={type}>
          <h2>
            {type} <span className="count">{rows.length}</span>
          </h2>
          <ul className="results">
            {rows.map((row) => (
              <li key={row.iri}>
                <a href={`#/entity?iri=${encodeURIComponent(row.iri)}`}>{displayName(row)}</a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
