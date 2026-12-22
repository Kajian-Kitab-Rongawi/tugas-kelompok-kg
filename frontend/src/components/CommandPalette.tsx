import { useEffect, useRef, useState } from "react";
import { ApiError, displayName, search, type SearchResult } from "../api";
import { readPinnedEntities, readRecentEntities, type RecentEntity } from "../storage";
import { ErrorState } from "./ErrorState";
import { useModalFocus } from "./useModalFocus";

function typeClass(type: string): string {
  return `type-badge type-${type.toLowerCase()}`;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [pinned, setPinned] = useState<RecentEntity[]>([]);
  const [recent, setRecent] = useState<RecentEntity[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useModalFocus(open, onClose, dialogRef, inputRef);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setError(null);
    setSelectedIndex(0);
    setPinned(readPinnedEntities());
    setRecent(readRecentEntities());
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const text = query.trim();
    if (!text) {
      setResults([]);
      setLoading(false);
      setError(null);
      setSelectedIndex(0);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const body = await search(text, 12);
        if (cancelled) return;
        setResults(body.results);
        setSelectedIndex(0);
        setError(null);
      } catch (exc) {
        if (cancelled) return;
        setResults([]);
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const isEmptyQuery = query.trim() === "";
  const combinedSaved = [
    ...pinned,
    ...recent.filter((r) => !pinned.some((p) => p.iri === r.iri)),
  ];
  const items: { iri: string; label: string | null; type: string }[] = isEmptyQuery
    ? combinedSaved
    : results;

  function navigateTo(iri: string) {
    onClose();
    window.location.hash = `#/entity?iri=${encodeURIComponent(iri)}`;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      const target = items[selectedIndex];
      if (target) {
        event.preventDefault();
        navigateTo(target.iri);
      }
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Quick entity jump"
        tabIndex={-1}
      >
        <div className="modal-head">
          <label htmlFor="quick-jump-input" className="sr-only">
            Jump to an entity
          </label>
          <input
            ref={inputRef}
            id="quick-jump-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Jump to any employee, skill, company, or project…"
            autoComplete="off"
          />
          <button type="button" className="btn-sm" onClick={onClose}>
            Esc
          </button>
        </div>

        <div className="modal-body">
          {error !== null && (
            <div style={{ padding: "0.35rem" }}>
              <ErrorState status={error.status} message={error.message} compact />
            </div>
          )}
          {loading && <p className="modal-hint">Searching…</p>}
          {!loading && !error && items.length === 0 && (
            <p className="modal-hint">
              {isEmptyQuery
                ? "Type to search entities, or open one to populate recent items."
                : `No matches for “${query.trim()}”.`}
            </p>
          )}
          {items.length > 0 && (
            <>
              <p className="modal-section-label">
                {isEmptyQuery
                  ? pinned.length > 0
                    ? "Pinned & recently viewed"
                    : "Recently viewed"
                  : "Matching entities"}
              </p>
              <ul className="modal-list">
                {items.map((item, index) => (
                  <li key={item.iri}>
                    <button
                      type="button"
                      className={`modal-item${index === selectedIndex ? " modal-item-active" : ""}`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => navigateTo(item.iri)}
                    >
                      <span className="modal-item-label">{displayName(item)}</span>
                      <span className={typeClass(item.type)}>{item.type}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
