import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  displayName,
  entity,
  fetchPositionRequiredSkills,
  isHrIri,
  savedQuery,
  search,
  type EntityRef,
  type EntityResponse,
  type QueryResult,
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
  const [positionReqSkills, setPositionReqSkills] = useState<EntityRef[]>([]);
  const [reportingPath, setReportingPath] = useState<Extract<QueryResult, { kind: "bindings" }> | null>(null);
  const [overlapEmp, setOverlapEmp] = useState<Extract<QueryResult, { kind: "bindings" }> | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (!iriA && !iriB) {
      setDataA(null);
      setDataB(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      iriA ? entity(iriA) : Promise.resolve(null),
      iriB ? entity(iriB) : Promise.resolve(null),
    ])
      .then(async ([a, b]) => {
        if (cancelled) return;
        setDataA(a);
        setDataB(b);
        const pos =
          a?.types.includes("Position") ? a : b?.types.includes("Position") ? b : null;
        if (pos) {
          const reqs = await fetchPositionRequiredSkills(pos.iri).catch(() => []);
          if (!cancelled) setPositionReqSkills(reqs);
        } else {
          setPositionReqSkills([]);
        }
        if (a?.types.includes("Employee") && b?.types.includes("Employee")) {
          const [pathRes, overlapRes] = await Promise.all([
            savedQuery("cq3_reporting_path", { employeeX: a.iri, employeeY: b.iri }).catch(() => null),
            savedQuery("cq4_overlapping_employment", { employee: a.iri, other: b.iri }).catch(() => null),
          ]);
          if (!cancelled) {
            setReportingPath(pathRes && pathRes.kind === "bindings" ? pathRes : null);
            setOverlapEmp(overlapRes && overlapRes.kind === "bindings" ? overlapRes : null);
          }
        } else {
          setReportingPath(null);
          setOverlapEmp(null);
        }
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

    // Position Skill-Gap when one side is Employee and the other is Position
    let skillGap: {
      employee: EntityResponse;
      position: EntityResponse;
      matched: EntityRef[];
      missing: EntityRef[];
      pct: number;
    } | null = null;

    if (
      (dataA.types.includes("Employee") && dataB.types.includes("Position")) ||
      (dataB.types.includes("Employee") && dataA.types.includes("Position"))
    ) {
      const emp = dataA.types.includes("Employee") ? dataA : dataB;
      const pos = dataA.types.includes("Position") ? dataA : dataB;
      const empSkills = new Set(emp.skills.map((s) => s.iri));
      const matched = positionReqSkills.filter((s) => empSkills.has(s.iri));
      const missing = positionReqSkills.filter((s) => !empSkills.has(s.iri));
      const pct =
        positionReqSkills.length > 0
          ? Math.round((matched.length / positionReqSkills.length) * 100)
          : 100;
      skillGap = { employee: emp, position: pos, matched, missing, pct };
    }

    return {
      sharedSkills,
      onlySkillsA: dataA.skills.filter((s) => !sharedSkillIds.has(s.iri)),
      onlySkillsB: dataB.skills.filter((s) => !sharedSkillIds.has(s.iri)),
      sharedProjects,
      sharedCompanies,
      compA,
      compB,
      sameOrg,
      skillGap,
    };
  }, [dataA, dataB, positionReqSkills]);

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

      {error !== null && <ErrorState status={error.status} message={error.message} />}

      {!loading && !error && (!dataA || !dataB) && (
        <p className="status">Select both Entity A and Entity B above to view their overlap.</p>
      )}

      {!loading && comparison && dataA && dataB && (
        <div className="panel-enter">
          <section className="compare-summary" aria-labelledby="compare-summary-title">
            <h3 id="compare-summary-title" className="compare-details-title">
              Comparison summary
            </h3>
            <div className="stat-strip stagger-list">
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
          </section>

          <section className="compare-details" aria-labelledby="compare-details-title">
            <h3 id="compare-details-title" className="compare-details-title">
              Detailed comparison
            </h3>

            <section className="compare-topic" aria-labelledby="compare-skills-title">
              <h4 id="compare-skills-title" className="compare-topic-title">
                Skills
              </h4>
              <div className="compare-topic-grid">
                <section className="card">
                  <h5 className="card-title">Shared Skills ({comparison.sharedSkills.length})</h5>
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
                  <h5 className="card-title">
                    Unique to {dataA.label ?? "Entity A"} ({comparison.onlySkillsA.length})
                  </h5>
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
                  <h5 className="card-title">
                    Unique to {dataB.label ?? "Entity B"} ({comparison.onlySkillsB.length})
                  </h5>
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

                {comparison.skillGap && (
                  <section className="card compare-skill-gap">
                    <div className="section-bar">
                      <h5 className="card-title">
                        Position Skill-Gap Analysis (
                        {comparison.skillGap.employee.label ?? "Employee"} vs{" "}
                        {comparison.skillGap.position.label ?? "Position"})
                      </h5>
                      <span className="tag tag-accent tabular">
                        {comparison.skillGap.matched.length}/
                        {comparison.skillGap.matched.length + comparison.skillGap.missing.length}{" "}
                        matched ({comparison.skillGap.pct}%)
                      </span>
                    </div>
                    {comparison.skillGap.matched.length + comparison.skillGap.missing.length ===
                    0 ? (
                      <p className="empty">
                        No required skills (hr:requiresSkill) recorded for this position.
                      </p>
                    ) : (
                      <>
                        <div
                          className="bar-track"
                          style={{ marginBottom: "0.9rem" }}
                          aria-hidden="true"
                        >
                          <div
                            className="bar-fill bar-fill-company"
                            style={{ width: `${comparison.skillGap.pct}%` }}
                          />
                        </div>
                        <div className="entity-grid">
                          <div className="entity-col">
                            <p className="org-level-label">
                              Matched required skills ({comparison.skillGap.matched.length})
                            </p>
                            {comparison.skillGap.matched.length === 0 ? (
                              <p className="empty">None matched.</p>
                            ) : (
                              <ul className="chips">
                                {comparison.skillGap.matched.map((s) => (
                                  <li key={s.iri}>
                                    <a href={`#/entity?iri=${encodeURIComponent(s.iri)}`}>
                                      ✓ {displayName(s)}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="entity-col">
                            <p className="org-level-label">
                              Missing required skills ({comparison.skillGap.missing.length})
                            </p>
                            {comparison.skillGap.missing.length === 0 ? (
                              <p className="empty">All required skills satisfied.</p>
                            ) : (
                              <ul className="chips">
                                {comparison.skillGap.missing.map((s) => (
                                  <li key={s.iri}>
                                    <a href={`#/entity?iri=${encodeURIComponent(s.iri)}`}>
                                      ✕ {displayName(s)}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </section>
                )}
              </div>
            </section>

            <section className="compare-topic" aria-labelledby="compare-projects-title">
              <h4 id="compare-projects-title" className="compare-topic-title">
                Projects
              </h4>
              <div className="compare-topic-grid">
                <section className="card">
                  <h5 className="card-title">
                    Shared Projects ({comparison.sharedProjects.length})
                  </h5>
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
              </div>
            </section>

            <section className="compare-topic" aria-labelledby="compare-employers-title">
              <h4 id="compare-employers-title" className="compare-topic-title">
                Employers
              </h4>
              <div className="compare-topic-grid">
                <section className="card">
                  <h5 className="card-title">
                    Shared Employers ({comparison.sharedCompanies.length})
                  </h5>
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
              </div>
            </section>

            <section className="compare-topic" aria-labelledby="compare-context-title">
              <h4 id="compare-context-title" className="compare-topic-title">
                Organisational Context
              </h4>
              <div className="compare-topic-grid">
                <section className="card">
                  <h5 className="card-title">Units and Managers</h5>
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
            </section>

            {dataA.types.includes("Employee") && dataB.types.includes("Employee") && (
              <section className="compare-topic" aria-labelledby="compare-reporting-title">
                <h4 id="compare-reporting-title" className="compare-topic-title">
                  Reporting &amp; Employment
                </h4>
                <div className="compare-topic-grid">
                  <section className="card">
                    <h5 className="card-title">Reporting Path (CQ3)</h5>
                    {!reportingPath || reportingPath.rows.length === 0 ? (
                      <p className="empty">
                        No direct or indirect reporting path recorded between them.
                      </p>
                    ) : (
                      <div className="results-table">
                        <table>
                          <thead>
                            <tr>
                              {reportingPath.columns.map((col) => (
                                <th key={col} scope="col">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {reportingPath.rows.map((row, idx) => (
                              <tr key={idx}>
                                {row.map((cell, cIdx) => {
                                  if (cell === null)
                                    return (
                                      <td key={cIdx} className="muted">
                                        —
                                      </td>
                                    );
                                  if (isHrIri(cell)) {
                                    const local = cell.split("#").pop() ?? cell;
                                    return (
                                      <td key={cIdx} className="mono">
                                        <a
                                          href={`#/entity?iri=${encodeURIComponent(cell)}`}
                                          title={cell}
                                        >
                                          hr:{local}
                                        </a>
                                      </td>
                                    );
                                  }
                                  return <td key={cIdx}>{cell}</td>;
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="card">
                    <h5 className="card-title">Overlapping Employment (CQ4)</h5>
                    {!overlapEmp || overlapEmp.rows.length === 0 ? (
                      <p className="empty">No overlapping employment dates at the same company.</p>
                    ) : (
                      <div className="results-table">
                        <table>
                          <thead>
                            <tr>
                              {overlapEmp.columns.map((col) => (
                                <th key={col} scope="col">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {overlapEmp.rows.map((row, idx) => (
                              <tr key={idx}>
                                {row.map((cell, cIdx) => {
                                  if (cell === null)
                                    return (
                                      <td key={cIdx} className="muted">
                                        —
                                      </td>
                                    );
                                  if (isHrIri(cell)) {
                                    const local = cell.split("#").pop() ?? cell;
                                    return (
                                      <td key={cIdx} className="mono">
                                        <a
                                          href={`#/entity?iri=${encodeURIComponent(cell)}`}
                                          title={cell}
                                        >
                                          hr:{local}
                                        </a>
                                      </td>
                                    );
                                  }
                                  return <td key={cIdx}>{cell}</td>;
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              </section>
            )}
          </section>
        </div>
      )}
    </article>
  );
}
