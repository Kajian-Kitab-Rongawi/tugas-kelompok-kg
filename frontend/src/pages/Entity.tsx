import { useEffect, useState } from "react";
import { ApiError, displayName, entity, type EntityResponse } from "../api";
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
  }, [iri]);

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
          : "Could not load this entity";
    return (
      <article>
        <p className="entity-breadcrumb">
          <a href="#/">← Back to Search</a>
        </p>
        <div className="card">
          <h2 className="page-title">{heading}</h2>
          <p className="error" role="alert">
            {error.message}
          </p>
        </div>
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

  return (
    <article>
      <p className="entity-breadcrumb">
        <a href="#/">← Back to Search</a>
      </p>

      <header className="card entity-hero">
        <div className="entity-hero-id">
          <EntityAvatar
            label={data.label ?? data.iri}
            type={data.types[0] ?? "Entity"}
            size="lg"
          />
          <div>
            <h2 className="entity-hero-title">{data.label ?? data.iri}</h2>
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
              <span className="mono muted" style={{ fontSize: "0.78rem" }} title={data.iri}>
                {data.iri.split("#").pop() ?? data.iri}
              </span>
            </div>
          </div>
        </div>

        <div className="entity-hero-actions">
          {data.wikidataId !== null && (
            <a
              className="wikidata-pill"
              href={`https://www.wikidata.org/wiki/${data.wikidataId}`}
              target="_blank"
              rel="noreferrer"
            >
              <span>Wikidata {data.wikidataId}</span>
              <span aria-hidden="true">↗</span>
            </a>
          )}
          <button
            type="button"
            className={`btn-sm${copied ? " btn-copied" : ""}`}
            onClick={copyIri}
          >
            {copied ? "Copied IRI" : "Copy IRI"}
          </button>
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
            <h3 className="card-title">Reporting</h3>
            <dl className="reporting-dl">
              <div className="reporting-row">
                <dt>Manager</dt>
                <dd>
                  {data.manager === null ? (
                    <span className="empty">No manager recorded.</span>
                  ) : (
                    <Link {...data.manager} />
                  )}
                </dd>
              </div>
              <div className="reporting-row">
                <dt>Reporting chain</dt>
                <dd>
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
                </dd>
              </div>
              <div className="reporting-row">
                <dt>Direct reports</dt>
                <dd>
                  {data.reports.length === 0 ? (
                    <span className="empty">No direct reports recorded.</span>
                  ) : (
                    data.reports.map((person, index) => (
                      <span key={person.iri}>
                        {index > 0 && ", "}
                        <Link {...person} />
                      </span>
                    ))
                  )}
                </dd>
              </div>
            </dl>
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
