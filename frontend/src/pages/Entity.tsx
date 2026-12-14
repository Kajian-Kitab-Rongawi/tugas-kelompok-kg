import { useEffect, useState } from "react";
import { ApiError, displayName, entity, type EntityResponse } from "../api";
import { Neighbourhood } from "../components/Neighbourhood";
import { Timeline } from "../components/Timeline";

function Link({ iri, label }: { iri: string; label: string | null }) {
  return <a href={`#/entity?iri=${encodeURIComponent(iri)}`}>{displayName({ iri, label })}</a>;
}

export function Entity({ iri }: { iri: string }) {
  const [data, setData] = useState<EntityResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    if (!iri) {
      setError({ status: 400, message: "No entity IRI in the address." });
      return;
    }

    entity(iri)
      .then((body) => {
        if (!cancelled) setData(body);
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

  if (error !== null) {
    const heading =
      error.status === 404
        ? "Entity not found"
        : error.status === 400
          ? "Invalid entity address"
          : "Could not load this entity";
    return (
      <article>
        <h2>{heading}</h2>
        <p className="error" role="alert">
          {error.message}
        </p>
      </article>
    );
  }

  if (data === null) {
    return <p className="status">Loading…</p>;
  }

  return (
    <article>
      <h2>{data.label ?? data.iri}</h2>
      <p className="muted">
        {data.types.join(", ") || "Unknown type"}
        {data.wikidataId !== null && (
          <>
            {" · "}
            <a
              href={`https://www.wikidata.org/wiki/${data.wikidataId}`}
              target="_blank"
              rel="noreferrer"
            >
              Wikidata {data.wikidataId}
            </a>
          </>
        )}
      </p>

      <section>
        <h3>Organisational unit</h3>
        {data.belongsTo === null ? (
          <p className="empty">No organisational unit recorded.</p>
        ) : (
          <Link {...data.belongsTo} />
        )}
      </section>

      <section>
        <h3>Career</h3>
        <Timeline employments={data.employments} />
      </section>

      <section>
        <h3>Skills</h3>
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

      <section>
        <h3>Reporting</h3>
        <dl>
          <dt>Manager</dt>
          <dd>{data.manager === null ? "No manager recorded." : <Link {...data.manager} />}</dd>
          <dt>Reporting chain</dt>
          <dd>
            {data.reportingChain.length === 0 ? (
              "None recorded."
            ) : (
              data.reportingChain.map((person, index) => (
                <span key={person.iri}>
                  {index > 0 && " → "}
                  <Link {...person} />
                </span>
              ))
            )}
          </dd>
          <dt>Direct reports</dt>
          <dd>
            {data.reports.length === 0 ? (
              "No direct reports recorded."
            ) : (
              data.reports.map((person, index) => (
                <span key={person.iri}>
                  {index > 0 && ", "}
                  <Link {...person} />
                </span>
              ))
            )}
          </dd>
        </dl>
      </section>

      <section>
        <h3>Projects</h3>
        {data.projects.length === 0 ? (
          <p className="empty">No project collaboration recorded.</p>
        ) : (
          <ul>
            {data.projects.map((project) => (
              <li key={project.iri}>
                <Link iri={project.iri} label={project.label} />
                {project.isLead ? " — lead" : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>Neighbourhood</h3>
        <Neighbourhood iri={data.iri} />
      </section>
    </article>
  );
}
