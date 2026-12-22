import { useEffect, useState } from "react";
import {
  fetchGraphOverview,
  fetchTopCompanies,
  fetchTopSkills,
  toApiError,
  type EntityClass,
  type GraphOverview,
  type SkillStat,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import {
  BriefcaseIcon,
  BuildingIcon,
  DatabaseIcon,
  FolderIcon,
  LayersIcon,
  TagIcon,
  UsersIcon,
} from "../components/Icons";
import { OntologyDiagram } from "../components/OntologyDiagram";

const ENTITY_CLASSES: EntityClass[] = [
  "Employee",
  "Company",
  "Skill",
  "Project",
  "OrgUnit",
  "Position",
];

type OverviewState = {
  graph: GraphOverview;
  skills: SkillStat[];
  companies: SkillStat[];
};

export function Overview() {
  const [data, setData] = useState<OverviewState | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchGraphOverview(), fetchTopSkills(), fetchTopCompanies()])
      .then(([graph, skills, companies]) => {
        if (cancelled) return;
        setData({ graph, skills, companies });
        setError(null);
      })
      .catch((exc: unknown) => {
        if (!cancelled) {
          setError(toApiError(exc));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const graph = data?.graph ?? null;
  const totalEntities = graph
    ? Object.values(graph.counts).reduce((sum, count) => sum + count, 0)
    : 0;
  const maxSkillCount = Math.max(1, ...(data?.skills.map((skill) => skill.count) ?? []));
  const maxCompanyCount = Math.max(1, ...(data?.companies.map((company) => company.count) ?? []));
  const statCards = graph
    ? [
        { label: "Employees", value: graph.counts.Employee, icon: UsersIcon, type: "Employee" as const, accent: "employee" },
        { label: "Companies", value: graph.counts.Company, icon: BuildingIcon, type: "Company" as const, accent: "company" },
        { label: "Skills", value: graph.counts.Skill, icon: TagIcon, type: "Skill" as const, accent: "skill" },
        { label: "Projects", value: graph.counts.Project, icon: FolderIcon, type: "Project" as const, accent: "project" },
        { label: "Org Units", value: graph.counts.OrgUnit, icon: LayersIcon, type: "OrgUnit" as const, accent: "orgunit" },
        { label: "Positions", value: graph.counts.Position, icon: BriefcaseIcon, type: "Position" as const, accent: "position" },
      ]
    : [];

  return (
    <section className="portal-view">
      <header className="page-heading">
        <h2>Graph overview</h2>
        <p>Explore the composition and most common entities in the knowledge graph.</p>
      </header>

      {error && (
        <ErrorState
          status={error.status}
          title="Could not load graph overview"
          message={error.message}
          onRetry={() => setReloadTick((tick) => tick + 1)}
        />
      )}

      {!data && !error ? (
        <div className="skeleton-stack" role="status" aria-busy="true" aria-label="Loading graph overview">
          <div className="skeleton-bar skeleton-bar-lg" />
          <div className="skeleton-bar skeleton-bar-lg" />
        </div>
      ) : data ? (
        <>
          <section aria-label="Knowledge graph statistics">
            <div className="stat-strip stagger-list">
              {statCards.map((stat) => {
                const Icon = stat.icon;
                return (
                  <a
                    key={stat.label}
                    href={`#/directory?type=${stat.type}`}
                    className={`stat-card stat-card-btn stat-accent-${stat.accent}`}
                    aria-label={`Browse ${stat.label}: ${stat.value.toLocaleString()} entities`}
                  >
                    <div className="stat-card-top">
                      <span className="stat-label">{stat.label}</span>
                      <Icon className="stat-icon" />
                    </div>
                    <span className="stat-value tabular">{stat.value.toLocaleString()}</span>
                  </a>
                );
              })}
              <div className="stat-card stat-accent-neutral">
                <div className="stat-card-top">
                  <span className="stat-label">RDF Triples</span>
                  <DatabaseIcon className="stat-icon" />
                </div>
                <span className="stat-value tabular">
                  {data.graph.totalTriples.toLocaleString()}
                </span>
              </div>
            </div>
          </section>

          <div className="portal-grid">
            <div className="portal-col-main">
              <details open className="card overview-disclosure">
                <summary className="overview-disclosure-summary">
                  <h3 className="card-title">Graph composition</h3>
                  <span className="muted tabular" style={{ fontSize: "0.78rem" }}>
                    {totalEntities.toLocaleString()} entities
                  </span>
                </summary>
                {totalEntities > 0 ? (
                  <>
                    <div className="composition-bar" role="img" aria-label="Entity type proportions">
                      {ENTITY_CLASSES.map((type) => {
                        const count = data.graph.counts[type];
                        if (count === 0) return null;
                        const percent = (count / totalEntities) * 100;
                        return (
                          <div
                            key={type}
                            className={`composition-seg comp-${type.toLowerCase()}`}
                            style={{ width: `${percent}%` }}
                            title={`${type}: ${count.toLocaleString()} (${percent.toFixed(1)}%)`}
                          />
                        );
                      })}
                    </div>
                    <ul className="composition-legend">
                      {ENTITY_CLASSES.map((type) => {
                        const percent = Math.round((data.graph.counts[type] / totalEntities) * 100);
                        return (
                          <li key={type} className="composition-legend-item">
                            <span
                              className={`comp-swatch comp-${type.toLowerCase()}`}
                              aria-hidden="true"
                            />
                            <a href={`#/directory?type=${type}`}>{type}</a>
                            <span className="muted tabular">{percent}%</span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="empty">No entities are available in the graph.</p>
                )}
              </details>

              <section className="card">
                <div className="section-bar">
                  <h3 className="card-title" style={{ margin: 0 }}>
                    HR ontology
                  </h3>
                  <a href="#/directory">Browse entities</a>
                </div>
                <OntologyDiagram
                  overview={data.graph}
                  activeClass="Employee"
                  onSelectClass={(type) => {
                    window.location.hash = `#/directory?type=${type}`;
                  }}
                />
              </section>
            </div>

            <aside className="portal-col-side">
              <details open className="card overview-disclosure">
                <summary className="overview-disclosure-summary">
                  <h3 className="card-title">Top skills in organisation</h3>
                  <span className="muted tabular" style={{ fontSize: "0.78rem" }}>
                    {data.skills.length} skills
                  </span>
                </summary>
                {data.skills.length === 0 ? (
                  <p className="empty">No skill distribution recorded yet.</p>
                ) : (
                  <ul className="bar-chart">
                    {data.skills.map((skill) => {
                      const percent = Math.max(8, Math.round((skill.count / maxSkillCount) * 100));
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
                            <div className="bar-fill" style={{ width: `${percent}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </details>

              <details open className="card overview-disclosure">
                <summary className="overview-disclosure-summary">
                  <h3 className="card-title">Top employers in graph</h3>
                  <span className="muted tabular" style={{ fontSize: "0.78rem" }}>
                    {data.companies.length} employers
                  </span>
                </summary>
                {data.companies.length === 0 ? (
                  <p className="empty">No employer distribution recorded yet.</p>
                ) : (
                  <ul className="bar-chart">
                    {data.companies.map((company) => {
                      const percent = Math.max(8, Math.round((company.count / maxCompanyCount) * 100));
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
                            <div className="bar-fill bar-fill-company" style={{ width: `${percent}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </details>
            </aside>
          </div>
        </>
      ) : null}
    </section>
  );
}
