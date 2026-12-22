import { useEffect, useMemo, useRef, useState } from "react";
import {
  displayName,
  queries,
  search,
  toApiError,
  type QueryInfo,
  type SearchResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import { EntityAvatar, SearchIcon } from "../components/Icons";

const EXAMPLES = ["ana", "Python", "Engineering", "Project"];

function typeClass(type: string): string {
  return `type-badge type-${type.toLowerCase()}`;
}

function localId(iri: string): string {
  return iri.split("#").pop() ?? iri;
}

export function Search() {
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState("All");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [searchError, setSearchError] = useState<{ status: number; message: string } | null>(null);
  const [status, setStatus] = useState("");
  const [catalogue, setCatalogue] = useState<QueryInfo[] | null>(null);
  const [catalogueError, setCatalogueError] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [catalogueReload, setCatalogueReload] = useState(0);
  const [searchReload, setSearchReload] = useState(0);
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
    let cancelled = false;
    setCatalogue(null);
    setCatalogueError(null);
    queries()
      .then((response) => {
        if (!cancelled) setCatalogue(response.queries);
      })
      .catch((exc: unknown) => {
        if (!cancelled) setCatalogueError(toApiError(exc));
      });
    return () => {
      cancelled = true;
    };
  }, [catalogueReload]);

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      setActiveType("All");
      setSelectedIndex(-1);
      setTruncated(false);
      setSearchError(null);
      setStatus("");
      return;
    }

    let cancelled = false;
    setSearchError(null);
    setStatus("Searching…");
    const timer = window.setTimeout(async () => {
      try {
        const response = await search(text);
        if (cancelled) return;
        setResults(response.results);
        setActiveType("All");
        setSelectedIndex(-1);
        setTruncated(response.truncated);
        setSearchError(null);
        setStatus(
          response.results.length === 0
            ? `No matches for “${text}”.`
            : `${response.results.length} match${response.results.length === 1 ? "" : "es"} found.`,
        );
      } catch (exc) {
        if (cancelled) return;
        setResults([]);
        setSelectedIndex(-1);
        setTruncated(false);
        setSearchError(toApiError(exc));
        setStatus("");
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, searchReload]);

  const groups = useMemo(() => {
    const byType = new Map<string, SearchResult[]>();
    for (const result of results ?? []) {
      byType.set(result.type, [...(byType.get(result.type) ?? []), result]);
    }
    return [...byType.entries()];
  }, [results]);

  const visibleGroups = useMemo(
    () => (activeType === "All" ? groups : groups.filter(([type]) => type === activeType)),
    [groups, activeType],
  );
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
      setSelectedIndex((index) => (index + 1) % flatVisible.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((index) => (index <= 0 ? flatVisible.length - 1 : index - 1));
    } else if (event.key === "Enter" && selectedIri) {
      event.preventDefault();
      window.location.hash = `#/entity?iri=${encodeURIComponent(selectedIri)}`;
    } else if (event.key === "Escape") {
      setSelectedIndex(-1);
    }
  }

  return (
    <section className="portal-view">
      <header className="portal-hero">
        <div className="portal-hero-copy">
          <h2 className="portal-hero-title">Search the HR graph</h2>
          <p className="portal-hero-sub">
            Find people, companies, skills, projects, and other workforce entities.
          </p>
        </div>

        <div className="portal-search-box">
          <label htmlFor="search" className="sr-only">
            Find a person, company, project, skill, or unit
          </label>
          <div className="portal-search-input-wrap">
            <SearchIcon className="portal-search-icon" />
            <input
              ref={inputRef}
              id="search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder="Search by name, skill, company, or unit…"
              autoComplete="off"
            />
          </div>
          <div className="portal-quick-row">
            <span className="portal-quick-label">Try:</span>
            {EXAMPLES.map((term) => (
              <button
                key={term}
                type="button"
                className="portal-chip"
                onClick={() => setQuery(term)}
              >
                {term}
              </button>
            ))}
            {query.trim() !== "" && (
              <button
                type="button"
                className="portal-chip portal-chip-clear"
                onClick={() => setQuery("")}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="cq-suggestions" aria-labelledby="cq-suggestions-title">
        <div className="section-bar">
          <h2 id="cq-suggestions-title" className="card-title" style={{ margin: 0 }}>
            Competency question templates
          </h2>
          <a href="#/console">Open console</a>
        </div>
        <p className="muted">
          Choose a question to prepare it in the console. It will not run until you select Run.
        </p>
        {catalogueError && (
          <ErrorState
            status={catalogueError.status}
            title="Query templates are unavailable"
            message={catalogueError.message}
            onRetry={() => setCatalogueReload((tick) => tick + 1)}
          />
        )}
        {catalogue === null && !catalogueError ? (
          <p className="status" role="status" aria-live="polite">
            Loading competency question templates…
          </p>
        ) : catalogueError ? null : catalogue?.length === 0 ? (
          <p className="empty" role="status">
            No competency question templates are currently available.
          </p>
        ) : (
          <ul className="cq-shortcut-list">
            {catalogue?.map((item) => (
              <li key={item.name}>
                <a
                  className="cq-shortcut-item"
                  href={`#/console?cq=${encodeURIComponent(item.name)}`}
                  aria-label={`Open ${item.label}, query ${item.name}, in SPARQL Console`}
                >
                  <span className="cq-suggestion-copy">
                    <span className="cq-shortcut-label">{item.label}</span>
                    <span className="cq-suggestion-query mono">{item.name}</span>
                  </span>
                  <span className="cq-shortcut-arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {status && (
        <p className="status tabular" role="status" aria-live="polite">
          {status}
        </p>
      )}
      {searchError && (
        <ErrorState
          status={searchError.status}
          message={searchError.message}
          onRetry={() => setSearchReload((tick) => tick + 1)}
        />
      )}
      {truncated && (
        <p className="status">Showing the first 20 matches. Type more to narrow them.</p>
      )}

      {results !== null && !searchError && (
        <div key={`results-${activeType}`} className="panel-enter">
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
                All ({results.length})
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
                      className={`result-card result-card-row${
                        row.iri === selectedIri ? " result-card-selected" : ""
                      }`}
                      href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                    >
                      <EntityAvatar label={displayName(row)} type={row.type} />
                      <div className="result-card-body">
                        <span className="result-card-title">{displayName(row)}</span>
                        <span className="result-card-meta">
                          <span className={typeClass(row.type)}>{row.type}</span>
                          <span className="result-card-id" title={row.iri}>
                            {localId(row.iri)}
                          </span>
                        </span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
