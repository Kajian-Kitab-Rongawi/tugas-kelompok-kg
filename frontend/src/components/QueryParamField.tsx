import { useEffect, useState } from "react";
import { displayName, search, type ParamInfo, type SearchResult } from "../api";

function inputType(param: ParamInfo): string {
  if (param.type === "int") return "number";
  if (param.type === "date") return "date";
  return "text";
}

export function QueryParamField({
  idPrefix,
  param,
  value,
  onChange,
  error = null,
}: {
  idPrefix: string;
  param: ParamInfo;
  value: string;
  onChange: (next: string) => void;
  error?: string | null;
}) {
  const inputId = `${idPrefix}-param-${param.name}`;
  const lookupId = `${idPrefix}-lookup-${param.name}`;
  const errorId = `${inputId}-error`;
  const [lookup, setLookup] = useState("");
  const [matches, setMatches] = useState<SearchResult[]>([]);

  useEffect(() => {
    if (param.type !== "iri") return;
    const text = lookup.trim();
    if (!text) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      search(text, 6)
        .then((result) => {
          if (!cancelled) setMatches(result.results);
        })
        .catch(() => {
          if (!cancelled) setMatches([]);
        });
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lookup, param.type]);

  return (
    <div className="iri-param-field">
      <label htmlFor={inputId}>
        {param.label}
        {param.required ? " (required)" : " (optional)"}
      </label>
      <input
        id={inputId}
        type={inputType(param)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={param.type === "iri" ? "https://example.org/hr#…" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <p id={errorId} className="cq-field-error" role="alert">
          {error}
        </p>
      )}
      {param.type === "iri" && (
        <>
          <div className="iri-lookup-row">
            <label htmlFor={lookupId} className="sr-only">
              Search entity by name for {param.label}
            </label>
            <input
              id={lookupId}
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
        </>
      )}
    </div>
  );
}
