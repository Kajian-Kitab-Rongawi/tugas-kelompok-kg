import { useEffect, useState } from "react";
import {
  ApiError,
  displayName,
  entity,
  isHrIri,
  savedQuery,
  type EntityResponse,
  type QueryResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import {
  BriefcaseIcon,
  EntityAvatar,
  FolderIcon,
  LayersIcon,
  NetworkIcon,
  TagIcon,
  TerminalIcon,
  UsersIcon,
} from "../components/Icons";
import { Neighbourhood } from "../components/Neighbourhood";
import { Timeline } from "../components/Timeline";
import { notify } from "../components/Toast";
import { isPinnedEntity, pushRecentEntity, togglePinnedEntity } from "../storage";

function Link({ iri, label }: { iri: string; label: string | null }) {
  return <a href={`#/entity?iri=${encodeURIComponent(iri)}`}>{displayName({ iri, label })}</a>;
}

function typeClass(type: string): string {
  return `type-badge type-${type.toLowerCase()}`;
}

function openEntitySection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  if (target instanceof HTMLDetailsElement) target.open = true;
  requestAnimationFrame(() => {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    const focusTarget =
      target.querySelector<HTMLElement>("summary") ??
      target.querySelector<HTMLElement>("h3") ??
      target;
    focusTarget?.focus({ preventScroll: true });
  });
}

function ContextualCqSection({ data }: { data: EntityResponse }) {
  const isPosition = data.types.includes("Position");
  const isCompany = data.types.includes("Company");
  const isEmployee = data.types.includes("Employee");

  const [minYears, setMinYears] = useState("1");
  const [result, setResult] = useState<Extract<QueryResult, { kind: "bindings" }> | null>(null);
  const [loading, setLoading] = useState(false);

  const cqMeta = isPosition
    ? {
        name: "cq5_succession_candidates",
        title: "Succession Candidates (CQ5)",
        emptyText: "No succession candidates found for this position.",
      }
    : isCompany
      ? {
          name: "cq2_company_experience",
          title: "Experienced Employees at This Company (CQ2)",
          emptyText: "No employees match the minimum years threshold.",
        }
      : isEmployee
        ? {
            name: "cq4_overlapping_employment",
            title: "Overlapping Employment Colleagues (CQ4)",
            emptyText: "No overlapping employment periods recorded with other employees.",
          }
        : null;

  useEffect(() => {
    if (!cqMeta) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const params: Record<string, string> = isPosition
      ? { position: data.iri }
      : isCompany
        ? { company: data.iri, minYears }
        : { employee: data.iri };

    savedQuery(cqMeta.name, params)
      .then((res) => {
        if (!cancelled) {
          setResult(res.kind === "bindings" ? res : null);
        }
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [data.iri, isPosition, isCompany, isEmployee, minYears]);

  if (!cqMeta) return null;

  const rows = result?.rows.slice(0, 25) ?? [];

  return (
    <details id="entity-cq" className="entity-disclosure card">
      <summary className="entity-disclosure-summary card-head-row">
        <span className="card-head-title">
          <TerminalIcon className="card-head-icon" />
          <span className="card-title">{cqMeta.title}</span>
        </span>
        <span className="entity-disclosure-count">CQ insights</span>
      </summary>
      <div className="entity-disclosure-body">
        <div className="entity-cq-actions">
          {isCompany && (
            <>
              <label htmlFor="cq2-min-years" style={{ margin: 0, fontSize: "0.78rem" }}>
                Min years
              </label>
              <select
                id="cq2-min-years"
                value={minYears}
                onChange={(event) => setMinYears(event.target.value)}
                style={{ width: "auto", padding: "0.2rem 0.45rem", fontSize: "0.8rem" }}
              >
                <option value="0">0+</option>
                <option value="1">1+</option>
                <option value="3">3+</option>
                <option value="5">5+</option>
              </select>
            </>
          )}
          <a
            href={`#/console?cq=${encodeURIComponent(cqMeta.name)}`}
            style={{ fontSize: "0.8rem", fontWeight: 550 }}
          >
            Open in Console →
          </a>
        </div>
        {loading ? (
          <p className="status">Running {cqMeta.name}…</p>
        ) : rows.length === 0 ? (
          <p className="empty">{cqMeta.emptyText}</p>
        ) : (
          <div className="results-table">
            <table>
              <thead>
                <tr>
                  {result?.columns.map((col) => (
                    <th key={col} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => {
                      if (cell === null) return <td key={cIdx} className="muted">—</td>;
                      if (isHrIri(cell)) {
                        const local = cell.split("#").pop() ?? cell;
                        return (
                          <td key={cIdx} className="mono">
                            <a href={`#/entity?iri=${encodeURIComponent(cell)}`} title={cell}>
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
      </div>
    </details>
  );
}

export function Entity({ iri }: { iri: string }) {
  const [data, setData] = useState<EntityResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    setCopied(false);
    setPinned(isPinnedEntity(iri));

    if (!iri) {
      setError({ status: 400, message: "No entity IRI in the address." });
      return;
    }

    entity(iri)
      .then((body) => {
        if (!cancelled) {
          setData(body);
          pushRecentEntity({
            iri: body.iri,
            label: body.label,
            type: body.types[0] ?? "Entity",
          });
        }
      })
      .catch((exc: unknown) => {
        if (cancelled) return;
        setError(
          exc instanceof ApiError
            ? { status: exc.status, message: exc.message }
            : { status: 0, message: String(exc) },
        );
      });

    return () => {
      cancelled = true;
    };
  }, [iri, reloadTick]);

  function handleTogglePin() {
    if (!data) return;
    const nowPinned = togglePinnedEntity({
      iri: data.iri,
      label: data.label,
      type: data.types[0] ?? "Entity",
    });
    setPinned(nowPinned);
    notify(nowPinned ? `Pinned ${data.label ?? "entity"}` : "Removed from pinned entities");
  }

  function copyIri() {
    if (!data) return;
    navigator.clipboard?.writeText(data.iri).then(() => {
      setCopied(true);
      notify("Copied entity IRI to clipboard");
      setTimeout(() => setCopied(false), 1600);
    });
  }

  if (error !== null) {
    const heading =
      error.status === 404
        ? "Entity not found"
        : error.status === 400
          ? "Invalid entity address"
          : undefined;
    return (
      <article>
        <ErrorState
          status={error.status}
          title={heading}
          message={error.message}
          onRetry={error.status !== 400 && error.status !== 404 ? () => setReloadTick((n) => n + 1) : undefined}
        />
      </article>
    );
  }

  if (data === null) {
    return (
      <article>
        <p className="status" role="status">
          Loading entity…
        </p>
      </article>
    );
  }

  const summaryStats = [
    { label: "Employments", value: data.employments.length },
    { label: "Skills", value: data.skills.length },
    { label: "Projects", value: data.projects.length },
    { label: "Direct reports", value: data.reports.length },
  ];

  const facets = [
    { label: "Org unit", present: data.belongsTo !== null, target: "entity-organization" },
    { label: "Career", present: data.employments.length > 0, target: "entity-career" },
    { label: "Skills", present: data.skills.length > 0, target: "entity-skills" },
    { label: "Reporting", present: data.manager !== null || data.reports.length > 0, target: "entity-organization" },
    { label: "Projects", present: data.projects.length > 0, target: "entity-projects" },
    { label: "Wikidata", present: data.wikidataId !== null, target: "entity-wikidata" },
  ];
  const populatedCount = facets.filter((f) => f.present).length;

  return (
    <article>
      <header className="section-banner entity-banner">
        <div className="entity-banner-left">
          <div className="entity-hero-id">
            <EntityAvatar
              label={data.label ?? data.iri}
              type={data.types[0] ?? "Entity"}
              size="lg"
            />
            <div>
              <h2 className="section-banner-title">{data.label ?? data.iri}</h2>
              <div className="entity-hero-meta">
                {data.types.length > 0 ? (
                  data.types.map((type) => (
                    <span key={type} className={typeClass(type)}>
                      {type}
                    </span>
                  ))
                ) : (
                  <span className="type-badge">Unknown type</span>
                )}
                <span className="mono entity-banner-iri" title={data.iri}>
                  hr:{data.iri.split("#").pop() ?? data.iri}
                </span>
              </div>
            </div>
          </div>

          <div className="entity-hero-actions">
            {data.wikidataId !== null && (
              <a
                id="entity-wikidata"
                className="entity-banner-btn"
                href={`https://www.wikidata.org/wiki/${data.wikidataId}`}
                target="_blank"
                rel="noreferrer"
              >
                <span className="mono">Wikidata {data.wikidataId}</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
            <button
              type="button"
              className={`entity-banner-btn${pinned ? " entity-banner-btn-pinned" : ""}`}
              aria-pressed={pinned}
              onClick={handleTogglePin}
            >
              {pinned ? "★ Pinned" : "☆ Pin"}
            </button>
            <a
              className="entity-banner-btn"
              href={`#/compare?a=${encodeURIComponent(data.iri)}`}
            >
              Compare…
            </a>
            <button
              type="button"
              className={`entity-banner-btn${copied ? " entity-banner-btn-copied" : ""}`}
              onClick={copyIri}
            >
              {copied ? "Copied IRI" : "Copy IRI"}
            </button>
          </div>
        </div>

        <div className="section-banner-visual entity-summary-panel">
          <div className="entity-stat-grid">
            {summaryStats.map((item) => (
              <div key={item.label} className="entity-mini-stat">
                <span className="entity-mini-stat-value tabular">{item.value}</span>
                <span className="entity-mini-stat-label">{item.label}</span>
              </div>
            ))}
          </div>
          <div className="entity-coverage">
            <div className="entity-coverage-head">
              <span>Profile facets populated</span>
              <span className="tabular">
                {populatedCount}/{facets.length}
              </span>
            </div>
            <div className="entity-facet-bars" aria-label={`${populatedCount} of ${facets.length} profile facets populated`}>
              {facets.map((facet) => {
                const className = `entity-facet-cell${facet.present ? " entity-facet-cell-on" : ""}`;
                const title = `${facet.label}: ${facet.present ? "recorded" : "not recorded"}`;
                if (facet.target === "entity-wikidata") {
                  if (!data.wikidataId) {
                    return (
                      <span key={facet.label} className={className} title={title}>
                        {facet.label}
                      </span>
                    );
                  }
                  return (
                    <a
                      key={facet.label}
                      className={className}
                      href={`https://www.wikidata.org/wiki/${data.wikidataId}`}
                      target="_blank"
                      rel="noreferrer"
                      title={title}
                      aria-label={`Open Wikidata ${data.wikidataId}`}
                    >
                      <span>{facet.label}</span>
                    </a>
                  );
                }
                return (
                  <a
                    key={facet.label}
                    className={className}
                    href={`#${facet.target}`}
                    title={title}
                    aria-label={`Open ${facet.label} section`}
                    onClick={(event) => {
                      event.preventDefault();
                      openEntitySection(facet.target);
                    }}
                  >
                    <span>{facet.label}</span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <div className="entity-grid">
        <div className="entity-col">
          <section id="entity-career" className="card">
            <div className="card-head-row">
              <div className="card-head-title">
                <BriefcaseIcon className="card-head-icon" />
                <h3 className="card-title" style={{ margin: 0 }} tabIndex={-1}>
                  Career
                </h3>
              </div>
              <span className="count-pill">{data.employments.length}</span>
            </div>
            <Timeline employments={data.employments} />
          </section>

          <section id="entity-skills" className="card">
            <div className="card-head-row">
              <div className="card-head-title">
                <TagIcon className="card-head-icon" />
                <h3 className="card-title" style={{ margin: 0 }} tabIndex={-1}>
                  Skills
                </h3>
              </div>
              <span className="count-pill">{data.skills.length}</span>
            </div>
            {data.skills.length === 0 ? (
              <div className="empty-well">
                <TagIcon width={18} height={18} className="empty-well-icon" />
                <p className="empty">No skills recorded.</p>
              </div>
            ) : (
              <ul className="chips">
                {data.skills.map((skill) => (
                  <li key={skill.iri}>
                    <a
                      className="skill-chip-link"
                      href={`#/entity?iri=${encodeURIComponent(skill.iri)}`}
                    >
                      <span className="skill-chip-dot" aria-hidden="true" />
                      <span>{displayName(skill)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <details id="entity-projects" className="entity-disclosure card">
            <summary className="entity-disclosure-summary card-head-row">
              <span className="card-head-title">
                <FolderIcon className="card-head-icon" />
                <span className="card-title">Projects</span>
              </span>
              <span className="count-pill">{data.projects.length}</span>
            </summary>
            <div className="entity-disclosure-body">
              {data.projects.length === 0 ? (
                <div className="empty-well">
                  <FolderIcon width={18} height={18} className="empty-well-icon" />
                  <p className="empty">No project collaboration recorded.</p>
                </div>
              ) : (
                <ul className="project-list">
                  {data.projects.map((project) => (
                    <li key={project.iri}>
                      <a
                        className="project-card-link"
                        href={`#/entity?iri=${encodeURIComponent(project.iri)}`}
                      >
                        <EntityAvatar label={displayName(project)} type="Project" />
                        <div className="project-card-body">
                          <span className="project-card-name">{displayName(project)}</span>
                          <span className="muted" style={{ fontSize: "0.76rem" }}>
                            {project.isLead ? "Project lead" : "Collaborator"}
                          </span>
                        </div>
                        {project.isLead && <span className="tag tag-accent">Lead</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        </div>

        <div className="entity-col">
          <details id="entity-organization" className="entity-disclosure card">
            <summary className="entity-disclosure-summary card-head-row">
              <span className="card-head-title">
                <LayersIcon className="card-head-icon" />
                <span className="card-title">Organization</span>
              </span>
              <span className="entity-disclosure-count">Unit + reporting</span>
            </summary>
            <div className="entity-disclosure-body">
              <section className="entity-subsection">
                <h4 className="entity-subsection-title">Organisational unit</h4>
                {data.belongsTo === null ? (
                  <div className="empty-well">
                    <LayersIcon width={18} height={18} className="empty-well-icon" />
                    <p className="empty">No organisational unit recorded.</p>
                  </div>
                ) : (
                  <a
                    className="unit-feature-card"
                    href={`#/entity?iri=${encodeURIComponent(data.belongsTo.iri)}`}
                  >
                    <EntityAvatar label={displayName(data.belongsTo)} type="OrgUnit" />
                    <div className="unit-feature-body">
                      <span className="unit-feature-name">{displayName(data.belongsTo)}</span>
                      <span className="mono muted" style={{ fontSize: "0.74rem" }}>
                        hr:{data.belongsTo.iri.split("#").pop() ?? data.belongsTo.iri}
                      </span>
                    </div>
                    <span className="cq-shortcut-arrow" aria-hidden="true">
                      →
                    </span>
                  </a>
                )}
              </section>

              <section className="entity-subsection">
                <div className="card-head-row">
                  <div className="card-head-title">
                    <UsersIcon className="card-head-icon" />
                    <h4 className="card-title" style={{ margin: 0 }}>Reporting Hierarchy</h4>
                  </div>
                  <span className="count-pill">{data.reports.length} reports</span>
                </div>
                <div className="org-tree">
                  {/* Manager level */}
                  <div className="org-level">
                    <span className="org-level-label">Direct manager</span>
                    {data.manager === null ? (
                      <div className="empty-well">
                        <UsersIcon width={16} height={16} className="empty-well-icon" />
                        <p className="empty">No manager recorded.</p>
                      </div>
                    ) : (
                      <a
                        className="org-node"
                        href={`#/entity?iri=${encodeURIComponent(data.manager.iri)}`}
                      >
                        <EntityAvatar label={displayName(data.manager)} type="Employee" />
                        <span className="org-node-name">{displayName(data.manager)}</span>
                        <span className="tag">Manager</span>
                      </a>
                    )}
                  </div>

                  {(data.manager !== null || data.reports.length > 0) && (
                    <div className="org-connector-arrow" aria-hidden="true">
                      <span className="org-connector-stem" />
                      <span className="org-connector-tip" />
                    </div>
                  )}

                  {/* Focused entity node */}
                  {(data.manager !== null || data.reports.length > 0) && (
                    <div className="org-node org-node-current">
                      <EntityAvatar
                        label={data.label ?? data.iri}
                        type={data.types[0] ?? "Employee"}
                      />
                      <span className="org-node-name">{data.label ?? data.iri}</span>
                      <span className="tag tag-accent">Current</span>
                    </div>
                  )}

                  {data.reports.length > 0 && (
                    <div className="org-connector-arrow" aria-hidden="true">
                      <span className="org-connector-stem" />
                      <span className="org-connector-tip" />
                    </div>
                  )}

                  {/* Direct reports level */}
                  <div className="org-level">
                    <span className="org-level-label">
                      Direct reports {data.reports.length > 0 ? `(${data.reports.length})` : ""}
                    </span>
                    {data.reports.length === 0 ? (
                      <div className="empty-well">
                        <UsersIcon width={16} height={16} className="empty-well-icon" />
                        <p className="empty">No direct reports recorded.</p>
                      </div>
                    ) : (
                      <ul className="org-reports-grid">
                        {data.reports.map((person) => (
                          <li key={person.iri}>
                            <a
                              className="org-node"
                              href={`#/entity?iri=${encodeURIComponent(person.iri)}`}
                            >
                              <EntityAvatar label={displayName(person)} type="Employee" />
                              <span className="org-node-name">{displayName(person)}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Full upward chain */}
                  <div className="org-chain-box">
                    <span className="org-level-label">Reporting chain</span>
                    <p className="org-chain-text">
                      {data.reportingChain.length === 0 ? (
                        <span className="empty">None recorded.</span>
                      ) : (
                        data.reportingChain.map((person, index) => (
                          <span key={person.iri}>
                            {index > 0 && <span className="chain-sep">→</span>}
                            <Link {...person} />
                          </span>
                        ))
                      )}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </details>

          <details id="entity-neighbourhood" className="entity-disclosure card">
            <summary className="entity-disclosure-summary card-head-row">
              <span className="card-head-title">
                <NetworkIcon className="card-head-icon" />
                <span className="card-title">Neighbourhood</span>
              </span>
            </summary>
            <div className="entity-disclosure-body">
              <Neighbourhood iri={data.iri} />
            </div>
          </details>
        </div>
      </div>

      <ContextualCqSection data={data} />
    </article>
  );
}
