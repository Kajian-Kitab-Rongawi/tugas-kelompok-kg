import { useEffect, useState } from "react";
import { ApiError, displayName, entity, type EntityResponse } from "../api";
import { ErrorState } from "../components/ErrorState";
import { EntityAvatar } from "../components/Icons";
import { Neighbourhood } from "../components/Neighbourhood";
import { Timeline } from "../components/Timeline";
import { pushRecentEntity } from "../storage";

function Link({ iri, label }: { iri: string; label: string | null }) {
  return <a href={`#/entity?iri=${encodeURIComponent(iri)}`}>{displayName({ iri, label })}</a>;
}

function typeClass(type: string): string {
  return `type-badge type-${type.toLowerCase()}`;
}

export function Entity({ iri }: { iri: string }) {
  const [data, setData] = useState<EntityResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    setCopied(false);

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

  function copyIri() {
    if (!data) return;
    navigator.clipboard?.writeText(data.iri).then(() => {
      setCopied(true);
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
        <p className="entity-breadcrumb">
          <a href="#/">← Back to Directory &amp; Search</a>
        </p>
        <ErrorState
          status={error.status}
          title={heading}
          message={error.message}
          onRetry={error.status !== 400 && error.status !== 404 ? () => setReloadTick((n) => n + 1) : undefined}
          showHomeLink
        />
      </article>
    );
  }

  if (data === null) {
    return (
      <article>
        <p className="entity-breadcrumb">
          <a href="#/">← Back to Search</a>
        </p>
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
    { label: "Org unit", present: data.belongsTo !== null },
    { label: "Career", present: data.employments.length > 0 },
    { label: "Skills", present: data.skills.length > 0 },
    { label: "Reporting", present: data.manager !== null || data.reports.length > 0 },
    { label: "Projects", present: data.projects.length > 0 },
    { label: "Wikidata", present: data.wikidataId !== null },
  ];
  const populatedCount = facets.filter((f) => f.present).length;

  return (
    <article>
      <p className="entity-breadcrumb">
        <a href="#/">← Back to Directory &amp; Search</a>
      </p>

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
              {facets.map((facet) => (
                <div
                  key={facet.label}
                  className={`entity-facet-cell${facet.present ? " entity-facet-cell-on" : ""}`}
                  title={`${facet.label}: ${facet.present ? "recorded" : "not recorded"}`}
                >
                  <span>{facet.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="entity-grid">
        <div className="entity-col">
          <section className="card">
            <h3 className="card-title">Career</h3>
            <Timeline employments={data.employments} />
          </section>

          <section className="card">
            <h3 className="card-title">Skills</h3>
            {data.skills.length === 0 ? (
              <p className="empty">No skills recorded.</p>
            ) : (
              <ul className="chips">
                {data.skills.map((skill) => (
                  <li key={skill.iri}>
                    <Link {...skill} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h3 className="card-title">Projects</h3>
            {data.projects.length === 0 ? (
              <p className="empty">No project collaboration recorded.</p>
            ) : (
              <ul className="project-list">
                {data.projects.map((project) => (
                  <li key={project.iri} className="project-item">
                    <Link iri={project.iri} label={project.label} />
                    {project.isLead && <span className="tag tag-accent">Lead</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="entity-col">
          <section className="card">
            <h3 className="card-title">Organisational unit</h3>
            {data.belongsTo === null ? (
              <p className="empty">No organisational unit recorded.</p>
            ) : (
              <p style={{ margin: 0, fontWeight: 550 }}>
                <Link {...data.belongsTo} />
              </p>
            )}
          </section>

          <section className="card">
            <h3 className="card-title">Reporting Hierarchy</h3>
            <div className="org-tree">
              {/* Manager level */}
              <div className="org-level">
                <span className="org-level-label">Direct manager</span>
                {data.manager === null ? (
                  <p className="empty">No manager recorded.</p>
                ) : (
                  <a
                    className="org-node"
                    href={`#/entity?iri=${encodeURIComponent(data.manager.iri)}`}
                  >
                    <EntityAvatar label={displayName(data.manager)} type="Employee" />
                    <span className="org-node-name">{displayName(data.manager)}</span>
                  </a>
                )}
              </div>

              {(data.manager !== null || data.reports.length > 0) && (
                <div className="org-connector" aria-hidden="true" />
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

              {data.reports.length > 0 && <div className="org-connector" aria-hidden="true" />}

              {/* Direct reports level */}
              <div className="org-level">
                <span className="org-level-label">
                  Direct reports {data.reports.length > 0 ? `(${data.reports.length})` : ""}
                </span>
                {data.reports.length === 0 ? (
                  <p className="empty">No direct reports recorded.</p>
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

          <section className="card">
            <h3 className="card-title">Neighbourhood</h3>
            <Neighbourhood iri={data.iri} />
          </section>
        </div>
      </div>
    </article>
  );
}
