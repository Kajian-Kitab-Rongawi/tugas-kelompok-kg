import { useEffect, useState } from "react";
import {
  displayName,
  fetchDirectory,
  toApiError,
  type EntityClass,
  type SearchResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import { EntityAvatar } from "../components/Icons";

const DIRECTORY_TABS: EntityClass[] = [
  "Employee",
  "Company",
  "Skill",
  "Project",
  "OrgUnit",
  "Position",
];

function initialEntityClass(value: string | null | undefined): EntityClass {
  return DIRECTORY_TABS.find((type) => type === value) ?? "Employee";
}

function localId(iri: string): string {
  return iri.split("#").pop() ?? iri;
}

export function Directory({ initialType = null }: { initialType?: string | null }) {
  const [activeType, setActiveType] = useState<EntityClass>(() =>
    initialEntityClass(initialType),
  );
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchDirectory(activeType, 12)
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setError(null);
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(toApiError(exc));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeType, reloadTick]);

  return (
    <section className="portal-view">
      <header className="page-heading">
        <h2>Directory</h2>
        <p>Browse people and other entities in the knowledge graph.</p>
      </header>

      <div className="filter-bar" role="group" aria-label="Browse entity category">
        {DIRECTORY_TABS.map((type) => (
          <button
            key={type}
            type="button"
            className="filter-pill"
            aria-pressed={activeType === type}
            onClick={() => setActiveType(type)}
          >
            {type}
          </button>
        ))}
      </div>

      <p className="muted">Showing the first 12 {activeType.toLowerCase()} records.</p>

      {error && (
        <ErrorState
          status={error.status}
          title={`Could not load ${activeType.toLowerCase()} records`}
          message={error.message}
          onRetry={() => setReloadTick((tick) => tick + 1)}
        />
      )}

      {loading ? (
        <div className="skeleton-stack" role="status" aria-busy="true" aria-label="Loading directory">
          <div className="skeleton-bar skeleton-bar-lg" />
          <div className="skeleton-bar skeleton-bar-lg" />
        </div>
      ) : error ? null : items.length === 0 ? (
        <p className="empty" role="status">
          No {activeType.toLowerCase()} entities are available in the store.
        </p>
      ) : (
        <ul className="result-grid directory-grid panel-enter">
          {items.map((item) => (
            <li key={item.iri}>
              <a
                className="result-card result-card-row"
                href={`#/entity?iri=${encodeURIComponent(item.iri)}`}
              >
                <EntityAvatar label={displayName(item)} type={item.type} />
                <div className="result-card-body">
                  <span className="result-card-title">{displayName(item)}</span>
                  <span className="result-card-id" title={item.iri}>
                    {localId(item.iri)}
                  </span>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
