import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  displayName,
  entity,
  search,
  type EntityRef,
  type EntityResponse,
  type SearchResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import { EntityAvatar } from "../components/Icons";
import { readPinnedEntities, readRecentEntities } from "../storage";

function updateCompareHash(a: string, b: string) {
  const params = new URLSearchParams();
  if (a) params.set("a", a);
  if (b) params.set("b", b);
  const qs = params.toString();
  window.location.hash = qs ? `#/compare?${qs}` : "#/compare";
}

function EntityPicker({
  id,
  label,
  selected,
  onSelect,
}: {
  id: string;
  label: string;
  selected: EntityResponse | null;
  onSelect: (iri: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SearchResult[]>([]);
  const saved = useMemo(() => {
    const pinned = readPinnedEntities();
    const recent = readRecentEntities();
    return [...pinned, ...recent.filter((r) => !pinned.some((p) => p.iri === r.iri))].slice(0, 6);
  }, []);

  useEffect(() => {
    const text = query.trim();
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
  }, [query]);

  return (
    <div className="compare-picker">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search to pick an entity…"
        autoComplete="off"
      />
      {selected && (
        <div className="compare-selected-row">
          <EntityAvatar
            label={selected.label ?? selected.iri}
            type={selected.types[0] ?? "Entity"}
          />
          <div className="result-card-body">
            <a
              className="result-card-title"
              href={`#/entity?iri=${encodeURIComponent(selected.iri)}`}
            >
              {selected.label ?? selected.iri}
            </a>
            <span className="muted" style={{ fontSize: "0.76rem" }}>
              {selected.types.join(", ") || "Entity"}
            </span>
          </div>
        </div>
      )}
      {matches.length > 0 && (
        <ul className="compare-dropdown">
          {matches.map((row) => (
            <li key={row.iri}>
              <button
                type="button"
                className="modal-item"
                onClick={() => {
                  onSelect(row.iri);
                  setQuery("");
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
      {!selected && matches.length === 0 && saved.length > 0 && (
        <div className="quick-chips" style={{ marginTop: "0.45rem" }}>
          <span>Saved:</span>
          {saved.map((item) => (
            <button
              key={item.iri}
              type="button"
              className="chip-btn"
              onClick={() => onSelect(item.iri)}
            >
              {displayName(item)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function uniqueCompanies(e: EntityResponse): EntityRef[] {
  const seen = new Map<string, EntityRef>();
  for (const emp of e.employments) {
    if (emp.company && !seen.has(emp.company.iri)) {
      seen.set(emp.company.iri, emp.company);
    }
  }
  return [...seen.values()];
}

export function Compare({ iriA, iriB }: { iriA: string; iriB: string }) {
  const [dataA, setDataA] = useState<EntityResponse | null>(null);
  const [dataB, setDataB] = useState<EntityResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (!iriA && !iriB) {
      setDataA(null);
      setDataB(null);
      return;
    }
    setLoading(true);
    Promise.all([
      iriA ? entity(iriA) : Promise.resolve(null),
      iriB ? entity(iriB) : Promise.resolve(null),
    ])
      .then(([a, b]) => {
        if (cancelled) return;
        setDataA(a);
        setDataB(b);
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [iriA, iriB]);

  const comparison = useMemo(() => {
    if (!dataA || !dataB) return null;
    const skillsB = new Set(dataB.skills.map((s) => s.iri));
    const sharedSkills = dataA.skills.filter((s) => skillsB.has(s.iri));
    const sharedSkillIds = new Set(sharedSkills.map((s) => s.iri));

    const projectsB = new Set(dataB.projects.map((p) => p.iri));
    const sharedProjects = dataA.projects.filter((p) => projectsB.has(p.iri));

    const compA = uniqueCompanies(dataA);
    const compB = uniqueCompanies(dataB);
    const compBIds = new Set(compB.map((c) => c.iri));
    const sharedCompanies = compA.filter((c) => compBIds.has(c.iri));

    const sameOrg =
      dataA.belongsTo !== null &&
      dataB.belongsTo !== null &&
      dataA.belongsTo.iri === dataB.belongsTo.iri;

    return {
      sharedSkills,
      onlySkillsA: dataA.skills.filter((s) => !sharedSkillIds.has(s.iri)),
      onlySkillsB: dataB.skills.filter((s) => !sharedSkillIds.has(s.iri)),
      sharedProjects,
      sharedCompanies,
      compA,
      compB,
      sameOrg,
    };
  }, [dataA, dataB]);

  return (
    <article>
      <div className="section-banner">
        <div className="section-banner-copy">
          <h2 className="section-banner-title">Compare Two Entities</h2>
          <p className="section-banner-sub">
            Inspect shared skills, project overlap, common employers, and organisational context
            side by side.
          </p>
        </div>
        <div className="section-banner-visual">
          <div className="topbar-right" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="entity-banner-btn"
              disabled={!iriA && !iriB}
              onClick={() => updateCompareHash(iriB, iriA)}
            >
              ⇄ Swap A &amp; B
            </button>
            <a className="entity-banner-btn" href="#/">
              Back to Directory
            </a>
          </div>
        </div>
      </div>

      <section className="compare-pickers-grid">
        <EntityPicker
          id="compare-a"
          label="Entity A"
          selected={dataA}
          onSelect={(nextA) => updateCompareHash(nextA, iriB)}
        />
        <EntityPicker
          id="compare-b"
          label="Entity B"
          selected={dataB}
          onSelect={(nextB) => updateCompareHash(iriA, nextB)}
        />
      </section>

      {loading && (
        <p className="status" role="status">
          Loading entities for comparison…
        </p>
      )}

      {error !== null && <ErrorState status={error.status} message={error.message} showHomeLink />}

      {!loading && !error && (!dataA || !dataB) && (
        <p className="status">Select both Entity A and Entity B above to view their overlap.</p>
      )}

      {!loading && comparison && dataA && dataB && (
        <div className="panel-enter">
          <div className="stat-strip stagger-list" style={{ marginBottom: "1.5rem" }}>
            <div className="stat-card">
              <span className="stat-label">Shared Skills</span>
              <span className="stat-value tabular">{comparison.sharedSkills.length}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Shared Projects</span>
              <span className="stat-value tabular">{comparison.sharedProjects.length}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Shared Employers</span>
              <span className="stat-value tabular">{comparison.sharedCompanies.length}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Same Org Unit</span>
              <span className={`stat-value ${comparison.sameOrg ? "kpi-ok" : ""}`}>
                {comparison.sameOrg ? "Yes" : "No"}
              </span>
            </div>
          </div>

          <div className="entity-grid">
            <div className="entity-col">
              <section className="card">
                <h3 className="card-title">Shared Skills ({comparison.sharedSkills.length})</h3>
                {comparison.sharedSkills.length === 0 ? (
                  <p className="empty">No overlapping skills recorded.</p>
                ) : (
                  <ul className="chips">
                    {comparison.sharedSkills.map((skill) => (
                      <li key={skill.iri}>
                        <a href={`#/entity?iri=${encodeURIComponent(skill.iri)}`}>
                          {displayName(skill)}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card">
                <h3 className="card-title">
                  Unique to {dataA.label ?? "Entity A"} ({comparison.onlySkillsA.length})
                </h3>
                {comparison.onlySkillsA.length === 0 ? (
                  <p className="empty">No unique skills.</p>
                ) : (
                  <ul className="chips">
                    {comparison.onlySkillsA.map((skill) => (
                      <li key={skill.iri}>
                        <a href={`#/entity?iri=${encodeURIComponent(skill.iri)}`}>
                          {displayName(skill)}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card">
                <h3 className="card-title">
                  Unique to {dataB.label ?? "Entity B"} ({comparison.onlySkillsB.length})
                </h3>
                {comparison.onlySkillsB.length === 0 ? (
                  <p className="empty">No unique skills.</p>
                ) : (
                  <ul className="chips">
                    {comparison.onlySkillsB.map((skill) => (
                      <li key={skill.iri}>
                        <a href={`#/entity?iri=${encodeURIComponent(skill.iri)}`}>
                          {displayName(skill)}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="entity-col">
              <section className="card">
                <h3 className="card-title">Shared Projects ({comparison.sharedProjects.length})</h3>
                {comparison.sharedProjects.length === 0 ? (
                  <p className="empty">No shared projects recorded.</p>
                ) : (
                  <ul className="project-list">
                    {comparison.sharedProjects.map((project) => (
                      <li key={project.iri}>
                        <a
                          className="project-card-link"
                          href={`#/entity?iri=${encodeURIComponent(project.iri)}`}
                        >
                          <EntityAvatar label={displayName(project)} type="Project" />
                          <span className="project-card-name">{displayName(project)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card">
                <h3 className="card-title">
                  Shared Employers ({comparison.sharedCompanies.length})
                </h3>
                {comparison.sharedCompanies.length === 0 ? (
                  <p className="empty">No shared employers recorded.</p>
                ) : (
                  <ul className="project-list">
                    {comparison.sharedCompanies.map((company) => (
                      <li key={company.iri}>
                        <a
                          className="project-card-link"
                          href={`#/entity?iri=${encodeURIComponent(company.iri)}`}
                        >
                          <EntityAvatar label={displayName(company)} type="Company" />
                          <span className="project-card-name">{displayName(company)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card">
                <h3 className="card-title">Organisational Context</h3>
                <dl className="reporting-dl">
                  <div className="reporting-row">
                    <dt>{dataA.label ?? "Entity A"}</dt>
                    <dd>
                      Unit:{" "}
                      {dataA.belongsTo ? (
                        <a href={`#/entity?iri=${encodeURIComponent(dataA.belongsTo.iri)}`}>
                          {displayName(dataA.belongsTo)}
                        </a>
                      ) : (
                        <span className="muted">None</span>
                      )}
                      {" · "}
                      Manager:{" "}
                      {dataA.manager ? (
                        <a href={`#/entity?iri=${encodeURIComponent(dataA.manager.iri)}`}>
                          {displayName(dataA.manager)}
                        </a>
                      ) : (
                        <span className="muted">None</span>
                      )}
                    </dd>
                  </div>
                  <div className="reporting-row">
                    <dt>{dataB.label ?? "Entity B"}</dt>
                    <dd>
                      Unit:{" "}
                      {dataB.belongsTo ? (
                        <a href={`#/entity?iri=${encodeURIComponent(dataB.belongsTo.iri)}`}>
                          {displayName(dataB.belongsTo)}
                        </a>
                      ) : (
                        <span className="muted">None</span>
                      )}
                      {" · "}
                      Manager:{" "}
                      {dataB.manager ? (
                        <a href={`#/entity?iri=${encodeURIComponent(dataB.manager.iri)}`}>
                          {displayName(dataB.manager)}
                        </a>
                      ) : (
                        <span className="muted">None</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
