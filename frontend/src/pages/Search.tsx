import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, displayName, search, type SearchResult } from "../api";
import { clearRecentEntities, readRecentEntities, type RecentEntity } from "../storage";

const EXAMPLES = ["ana", "Python", "Engineering", "Project"];

function typeClass(type: string): string {
  return `type-badge type-${type.toLowerCase()}`;
}

function localId(iri: string): string {
  return iri.split("#").pop() ?? iri;
}

export function Search() {
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState<string>("All");
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [recent, setRecent] = useState<RecentEntity[]>(() => readRecentEntities());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      setActiveType("All");
      setSelectedIndex(-1);
      setTruncated(false);
      setError(null);
      setStatus("Enter a name, skill, company, project, or unit to search the graph.");
      return;
    }

    let cancelled = false;
    setStatus("Searching…");
    const timer = setTimeout(async () => {
      try {
        const body = await search(text);
        if (cancelled) return;
        setResults(body.results);
        setActiveType("All");
        setSelectedIndex(-1);
        setTruncated(body.truncated);
        setError(null);
        setStatus(
          body.results.length === 0
            ? `No matches for “${text}”.`
            : `${body.results.length} match${body.results.length === 1 ? "" : "es"} found.`,
        );
      } catch (exc) {
        if (cancelled) return;
        setResults([]);
        setSelectedIndex(-1);
        setTruncated(false);
        setError(exc instanceof ApiError ? exc.message : String(exc));
        setStatus("");
      }
    }, 180);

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

  const visibleGroups = useMemo(() => {
    if (activeType === "All") return groups;
    return groups.filter(([type]) => type === activeType);
  }, [groups, activeType]);

  const flatVisible = useMemo(
    () => visibleGroups.flatMap(([, rows]) => rows),
    [visibleGroups],
  );

  const selectedIri =
    selectedIndex >= 0 && selectedIndex < flatVisible.length
      ? flatVisible[selectedIndex].iri
      : null;

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (flatVisible.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatVisible.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev <= 0 ? flatVisible.length - 1 : prev - 1));
    } else if (event.key === "Enter" && selectedIri) {
      event.preventDefault();
      window.location.hash = `#/entity?iri=${encodeURIComponent(selectedIri)}`;
    } else if (event.key === "Escape") {
      setSelectedIndex(-1);
    }
  }

  function handleClearRecent() {
    clearRecentEntities();
    setRecent([]);
  }

  return (
    <section className="search-view">
      <div className="page-header">
        <h2 className="page-title">Entity Search</h2>
        <p className="page-subtitle">
          Locate employees, companies, projects, skills, positions, and organisational units.
        </p>
      </div>

      <div className="card search-box-wrap">
        <label htmlFor="search">Search by label</label>
        <div className="search-input-row">
          <input
            ref={inputRef}
            id="search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Type a name or press / to focus (↑↓ + Enter to open)"
            autoComplete="off"
          />
        </div>
        <div className="quick-chips">
          <span>Try:</span>
          {EXAMPLES.map((term) => (
            <button
              key={term}
              type="button"
              className="chip-btn"
              onClick={() => setQuery(term)}
            >
              {term}
            </button>
          ))}
        </div>
      </div>

      <p className="status tabular" role="status" aria-live="polite">
        {status}
      </p>

      {error !== null && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {truncated && (
        <p className="status">Showing the first 20 matches. Type more to narrow them.</p>
      )}

      {results === null && recent.length > 0 && (
        <section className="search-group">
          <div className="section-bar">
            <h3 className="search-group-heading" style={{ margin: 0 }}>
              <span>Recently viewed</span>
              <span className="count-pill">{recent.length}</span>
            </h3>
            <button type="button" className="btn-sm" onClick={handleClearRecent}>
              Clear
            </button>
          </div>
          <ul className="result-grid">
            {recent.map((row) => (
              <li key={row.iri}>
                <a
                  className="result-card"
                  href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                >
                  <span className="result-card-title">{displayName(row)}</span>
                  <span className="result-card-meta">
                    <span className={typeClass(row.type)}>{row.type}</span>
                    <span className="result-card-id" title={row.iri}>
                      {localId(row.iri)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.length > 1 && (
        <div className="filter-bar" role="group" aria-label="Filter results by entity type">
          <button
            type="button"
            className="filter-pill"
            aria-pressed={activeType === "All"}
            onClick={() => {
              setActiveType("All");
              setSelectedIndex(-1);
            }}
          >
            All ({results?.length ?? 0})
          </button>
          {groups.map(([type, rows]) => (
            <button
              key={type}
              type="button"
              className="filter-pill"
              aria-pressed={activeType === type}
              onClick={() => {
                setActiveType(type);
                setSelectedIndex(-1);
              }}
            >
              {type} ({rows.length})
            </button>
          ))}
        </div>
      )}

      {visibleGroups.map(([type, rows]) => (
        <section key={type} className="search-group">
          <h3 className="search-group-heading">
            <span>{type}</span>
            <span className="count-pill">{rows.length}</span>
          </h3>
          <ul className="result-grid">
            {rows.map((row) => (
              <li key={row.iri}>
                <a
                  className={`result-card${row.iri === selectedIri ? " result-card-selected" : ""}`}
                  href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                >
                  <span className="result-card-title">{displayName(row)}</span>
                  <span className="result-card-meta">
                    <span className={typeClass(row.type)}>{row.type}</span>
                    <span className="result-card-id" title={row.iri}>
                      {localId(row.iri)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
