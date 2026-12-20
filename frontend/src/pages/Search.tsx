import { useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  displayName,
  fetchDirectory,
  fetchGraphOverview,
  fetchTopCompanies,
  fetchTopSkills,
  queries,
  search,
  type EntityClass,
  type GraphOverview,
  type QueryInfo,
  type SearchResult,
  type SkillStat,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import {
  BriefcaseIcon,
  BuildingIcon,
  DatabaseIcon,
  EntityAvatar,
  FolderIcon,
  LayersIcon,
  SearchIcon,
  TagIcon,
  UsersIcon,
} from "../components/Icons";
import { OntologyDiagram } from "../components/OntologyDiagram";
import { notify } from "../components/Toast";
import {
  clearPinnedEntities,
  clearRecentEntities,
  readPinnedEntities,
  readRecentEntities,
  type RecentEntity,
} from "../storage";

const EXAMPLES = ["ana", "Python", "Engineering", "Project"];
const DIRECTORY_TABS: EntityClass[] = [
  "Employee",
  "Company",
  "Skill",
  "Project",
  "OrgUnit",
  "Position",
];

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
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [status, setStatus] = useState("");
  const [recent, setRecent] = useState<RecentEntity[]>(() => readRecentEntities());
  const [pinned, setPinned] = useState<RecentEntity[]>(() => readPinnedEntities());

  // Portal overview state
  const [overview, setOverview] = useState<GraphOverview | null>(null);
  const [topSkills, setTopSkills] = useState<SkillStat[]>([]);
  const [topCompanies, setTopCompanies] = useState<SkillStat[]>([]);
  const [cqList, setCqList] = useState<QueryInfo[]>([]);
  const [overviewError, setOverviewError] = useState<{ status: number; message: string } | null>(
    null,
  );
  const [reloadTick, setReloadTick] = useState(0);

  // Directory browser state
  const [dirTab, setDirTab] = useState<EntityClass>("Employee");
  const [dirItems, setDirItems] = useState<SearchResult[]>([]);
  const [dirLoading, setDirLoading] = useState(false);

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
    Promise.all([fetchGraphOverview(), fetchTopSkills(), fetchTopCompanies(), queries()])
      .then(([ov, skills, companies, qRes]) => {
        if (cancelled) return;
        setOverview(ov);
        setTopSkills(skills);
        setTopCompanies(companies);
        setCqList(qRes.queries);
        setOverviewError(null);
      })
      .catch((exc: unknown) => {
        if (!cancelled) {
          setOverviewError(
            exc instanceof ApiError
              ? { status: exc.status, message: exc.message }
              : { status: 0, message: String(exc) },
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    let cancelled = false;
    setDirLoading(true);
    fetchDirectory(dirTab, 12)
      .then((rows) => {
        if (!cancelled) setDirItems(rows);
      })
      .catch(() => {
        if (!cancelled) setDirItems([]);
      })
      .finally(() => {
        if (!cancelled) setDirLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dirTab]);

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      setActiveType("All");
      setSelectedIndex(-1);
      setTruncated(false);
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
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
        setStatus("");
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, reloadTick]);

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
    notify("Cleared recently viewed entities");
  }

  function handleClearPinned() {
    clearPinnedEntities();
    setPinned([]);
    notify("Cleared pinned entities");
  }

  const maxSkillCount = topSkills.length > 0 ? Math.max(...topSkills.map((s) => s.count), 1) : 1;
  const maxCompanyCount =
    topCompanies.length > 0 ? Math.max(...topCompanies.map((c) => c.count), 1) : 1;

  const totalEntities = overview
    ? Object.values(overview.counts).reduce((sum, n) => sum + n, 0)
    : 0;

  const statCards = overview
    ? [
        { label: "Employees", value: overview.counts.Employee, icon: UsersIcon, tab: "Employee" as EntityClass, accent: "employee" },
        { label: "Companies", value: overview.counts.Company, icon: BuildingIcon, tab: "Company" as EntityClass, accent: "company" },
        { label: "Skills", value: overview.counts.Skill, icon: TagIcon, tab: "Skill" as EntityClass, accent: "skill" },
        { label: "Projects", value: overview.counts.Project, icon: FolderIcon, tab: "Project" as EntityClass, accent: "project" },
        { label: "Org Units", value: overview.counts.OrgUnit, icon: LayersIcon, tab: "OrgUnit" as EntityClass, accent: "orgunit" },
        { label: "Positions", value: overview.counts.Position, icon: BriefcaseIcon, tab: "Position" as EntityClass, accent: "position" },
        { label: "RDF Triples", value: overview.totalTriples, icon: DatabaseIcon, tab: null, accent: "neutral" },
      ]
    : [];

  return (
    <section className="portal-view">
      {/* Asymmetric 2-Column Institutional Hero */}
      <div className="portal-hero portal-hero-split">
        <div className="portal-hero-left">
          <div className="portal-hero-copy">
            <h2 className="portal-hero-title">Search employees, skills, organisations, and projects</h2>
            <p className="portal-hero-sub">
              Explore verified RDF workforce records, reporting chains, Wikidata-linked skills, and
              competency queries from the local Oxigraph store.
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
                placeholder="Search by name, skill, company, or unit (press / to focus)…"
                autoComplete="off"
              />
            </div>
            <div className="portal-quick-row">
              <span className="portal-quick-label">Quick search:</span>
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
                  Clear search
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="portal-hero-right">
          <OntologyDiagram
            overview={overview}
            activeClass={dirTab}
            onSelectClass={(cls) => {
              setQuery("");
              setDirTab(cls);
            }}
          />
        </div>
      </div>

      {/* Live Search Status & Errors */}
      {status && (
        <p className="status tabular" role="status" aria-live="polite">
          {status}
        </p>
      )}

      {error !== null && (
        <ErrorState
          status={error.status}
          message={error.message}
          onRetry={() => setReloadTick((n) => n + 1)}
        />
      )}

      {truncated && (
        <p className="status">Showing the first 20 matches. Type more to narrow them.</p>
      )}

      {/* Active Search Results Mode */}
      {results !== null ? (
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
      ) : (
        /* Portal Overview Mode (when search is empty) */
        <div className="portal-content">
          {overviewError && (
            <ErrorState
              status={overviewError.status}
              message={overviewError.message}
              onRetry={() => setReloadTick((n) => n + 1)}
            />
          )}

          {/* Live Graph Statistics Strip */}
          {statCards.length > 0 && (
            <section aria-label="Knowledge graph statistics">
              <div className="stat-strip stagger-list">
                {statCards.map((stat) => {
                  const IconComp = stat.icon;
                  const interactive = stat.tab !== null;
                  if (interactive) {
                    return (
                      <button
                        key={stat.label}
                        type="button"
                        className={`stat-card stat-card-btn stat-accent-${stat.accent}${
                          dirTab === stat.tab ? " stat-card-active" : ""
                        }`}
                        onClick={() => setDirTab(stat.tab)}
                      >
                        <div className="stat-card-top">
                          <span className="stat-label">{stat.label}</span>
                          <IconComp className="stat-icon" />
                        </div>
                        <span className="stat-value tabular">{stat.value.toLocaleString()}</span>
                      </button>
                    );
                  }
                  return (
                    <div key={stat.label} className={`stat-card stat-accent-${stat.accent}`}>
                      <div className="stat-card-top">
                        <span className="stat-label">{stat.label}</span>
                        <IconComp className="stat-icon" />
                      </div>
                      <span className="stat-value tabular">{stat.value.toLocaleString()}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2-Column Enterprise Portal Grid */}
          <div className="portal-grid">
            <div className="portal-col-main">
              {/* Browse Directory Card */}
              <section className="card">
                <div className="section-bar">
                  <h3 className="card-title" style={{ margin: 0 }}>
                    Browse Directory
                  </h3>
                  <span className="muted" style={{ fontSize: "0.78rem" }}>
                    Showing first 12 {dirTab.toLowerCase()} records
                  </span>
                </div>

                <div className="filter-bar" style={{ marginTop: 0 }} role="tablist" aria-label="Directory categories">
                  {DIRECTORY_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      className="filter-pill"
                      aria-selected={dirTab === tab}
                      aria-pressed={dirTab === tab}
                      onClick={() => setDirTab(tab)}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {dirLoading ? (
                  <div className="skeleton-stack" aria-hidden="true">
                    <div className="skeleton-bar skeleton-bar-lg" />
                    <div className="skeleton-bar skeleton-bar-lg" />
                  </div>
                ) : dirItems.length === 0 ? (
                  <p className="empty">No {dirTab.toLowerCase()} entities available in the store.</p>
                ) : (
                  <ul key={dirTab} className="result-grid directory-grid panel-enter stagger-list">
                    {dirItems.map((row) => (
                      <li key={row.iri}>
                        <a
                          className="result-card result-card-row"
                          href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                        >
                          <EntityAvatar label={displayName(row)} type={row.type} />
                          <div className="result-card-body">
                            <span className="result-card-title">{displayName(row)}</span>
                            <span className="result-card-id" title={row.iri}>
                              {localId(row.iri)}
                            </span>
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Pinned Entities */}
              {pinned.length > 0 && (
                <section className="card">
                  <div className="section-bar">
                    <h3 className="card-title" style={{ margin: 0 }}>
                      ★ Pinned entities
                    </h3>
                    <button type="button" className="btn-sm" onClick={handleClearPinned}>
                      Clear
                    </button>
                  </div>
                  <ul className="result-grid directory-grid stagger-list">
                    {pinned.map((row) => (
                      <li key={row.iri}>
                        <a
                          className="result-card result-card-row"
                          href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                        >
                          <EntityAvatar label={displayName(row)} type={row.type} />
                          <div className="result-card-body">
                            <span className="result-card-title">{displayName(row)}</span>
                            <span className="result-card-meta">
                              <span className={typeClass(row.type)}>{row.type}</span>
                            </span>
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Recently Viewed */}
              {recent.length > 0 && (
                <section className="card">
                  <div className="section-bar">
                    <h3 className="card-title" style={{ margin: 0 }}>
                      Recently viewed
                    </h3>
                    <button type="button" className="btn-sm" onClick={handleClearRecent}>
                      Clear
                    </button>
                  </div>
                  <ul className="result-grid directory-grid">
                    {recent.map((row) => (
                      <li key={row.iri}>
                        <a
                          className="result-card result-card-row"
                          href={`#/entity?iri=${encodeURIComponent(row.iri)}`}
                        >
                          <EntityAvatar label={displayName(row)} type={row.type} />
                          <div className="result-card-body">
                            <span className="result-card-title">{displayName(row)}</span>
                            <span className="result-card-meta">
                              <span className={typeClass(row.type)}>{row.type}</span>
                            </span>
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="portal-col-side">
              {/* Entity Composition Segmented Bar */}
              {overview && totalEntities > 0 && (
                <section className="card">
                  <div className="section-bar">
                    <h3 className="card-title" style={{ margin: 0 }}>
                      Graph Composition
                    </h3>
                    <span className="muted tabular" style={{ fontSize: "0.78rem" }}>
                      {totalEntities.toLocaleString()} entities
                    </span>
                  </div>
                  <div className="composition-bar" role="img" aria-label="Entity type proportions">
                    {DIRECTORY_TABS.map((cls) => {
                      const count = overview.counts[cls];
                      if (count === 0) return null;
                      const pct = (count / totalEntities) * 100;
                      return (
                        <div
                          key={cls}
                          className={`composition-seg comp-${cls.toLowerCase()}`}
                          style={{ width: `${pct}%` }}
                          title={`${cls}: ${count.toLocaleString()} (${pct.toFixed(1)}%)`}
                        />
                      );
                    })}
                  </div>
                  <ul className="composition-legend">
                    {DIRECTORY_TABS.map((cls) => {
                      const count = overview.counts[cls];
                      const pct = totalEntities > 0 ? Math.round((count / totalEntities) * 100) : 0;
                      return (
                        <li key={cls} className="composition-legend-item">
                          <span className={`comp-swatch comp-${cls.toLowerCase()}`} aria-hidden="true" />
                          <span>{cls}</span>
                          <span className="muted tabular">{pct}%</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Top Skills Distribution Bar Chart */}
              <section className="card">
                <h3 className="card-title">Top Skills in Organisation</h3>
                {topSkills.length === 0 ? (
                  <p className="empty">No skill distribution recorded yet.</p>
                ) : (
                  <ul className="bar-chart">
                    {topSkills.map((skill) => {
                      const pct = Math.max(8, Math.round((skill.count / maxSkillCount) * 100));
                      return (
                        <li key={skill.iri} className="bar-row">
                          <div className="bar-head">
                            <a
                              href={`#/entity?iri=${encodeURIComponent(skill.iri)}`}
                              className="bar-label"
                            >
                              {skill.label}
                            </a>
                            <span className="bar-count tabular">{skill.count}</span>
                          </div>
                          <div className="bar-track" aria-hidden="true">
                            <div className="bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Top Companies Bar Chart */}
              {topCompanies.length > 0 && (
                <section className="card">
                  <h3 className="card-title">Top Employers in Graph</h3>
                  <ul className="bar-chart">
                    {topCompanies.map((company) => {
                      const pct = Math.max(8, Math.round((company.count / maxCompanyCount) * 100));
                      return (
                        <li key={company.iri} className="bar-row">
                          <div className="bar-head">
                            <a
                              href={`#/entity?iri=${encodeURIComponent(company.iri)}`}
                              className="bar-label"
                            >
                              {company.label}
                            </a>
                            <span className="bar-count tabular">{company.count}</span>
                          </div>
                          <div className="bar-track" aria-hidden="true">
                            <div
                              className="bar-fill bar-fill-company"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Saved Competency Questions Quick Access */}
              <section className="card">
                <div className="section-bar">
                  <h3 className="card-title" style={{ margin: 0 }}>
                    Competency Queries
                  </h3>
                  <a href="#/console" style={{ fontSize: "0.78rem", fontWeight: 550 }}>
                    Open Console →
                  </a>
                </div>
                {cqList.length === 0 ? (
                  <p className="empty">Saved queries unavailable while store is offline.</p>
                ) : (
                  <ul className="cq-shortcut-list">
                    {cqList.map((cq) => (
                      <li key={cq.name}>
                        <a
                          className="cq-shortcut-item"
                          href={`#/console?cq=${encodeURIComponent(cq.name)}`}
                        >
                          <span className="cq-shortcut-label">{cq.label}</span>
                          <span className="cq-shortcut-arrow" aria-hidden="true">
                            →
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </div>
      )}
    </section>
  );
}
