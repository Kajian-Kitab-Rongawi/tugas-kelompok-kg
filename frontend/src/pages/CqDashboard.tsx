import { useEffect, useState } from "react";
import {
  queries,
  savedQuery,
  toApiError,
  type QueryInfo,
  type QueryResult,
} from "../api";
import { ErrorState } from "../components/ErrorState";
import { QueryParamField } from "../components/QueryParamField";
import { QueryResultTable } from "../components/QueryResultTable";

type ApiErrorShape = { status: number; message: string };

type RunState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; error: ApiErrorShape }
  | { status: "success"; result: QueryResult };

type SectionConfig =
  | {
      kind: "single";
      id: string;
      label: string;
      queryId: string;
      emptyMessage: string;
      caveat?: string;
    }
  | { kind: "cq3"; id: string; label: string };

const SECTION_CONFIG: SectionConfig[] = [
  {
    kind: "single",
    id: "cq1",
    label: "CQ1",
    queryId: "cq1_reports_to",
    emptyMessage: "No employees report to this manager.",
  },
  {
    kind: "single",
    id: "cq2",
    label: "CQ2",
    queryId: "cq2_company_experience",
    emptyMessage: "No employees match these company experience filters.",
  },
  { kind: "cq3", id: "cq3", label: "CQ3" },
  {
    kind: "single",
    id: "cq4",
    label: "CQ4",
    queryId: "cq4_overlapping_employment",
    emptyMessage: "No overlapping employment periods found for these employees.",
  },
  {
    kind: "single",
    id: "cq5",
    label: "CQ5",
    queryId: "cq5_succession_candidates",
    emptyMessage: "No succession candidates found for this position.",
    caveat:
      "CQ5 rows are candidate-discovery support only — they are not an automated succession, hiring, or promotion decision.",
  },
];

function initialValues(info: QueryInfo): Record<string, string> {
  return Object.fromEntries(info.params.map((param) => [param.name, param.example]));
}

function collectParams(info: QueryInfo, values: Record<string, string>): Record<string, string> {
  const params: Record<string, string> = {};
  for (const param of info.params) {
    const value = (values[param.name] ?? "").trim();
    if (value !== "") params[param.name] = value;
  }
  return params;
}

function missingRequired(info: QueryInfo, values: Record<string, string>): string[] {
  return info.params
    .filter((param) => param.required && (values[param.name] ?? "").trim() === "")
    .map((param) => param.name);
}

function UnavailableSection({
  sectionId,
  label,
  missing,
}: {
  sectionId: string;
  label: string;
  missing: string[];
}) {
  const headingId = `${sectionId}-heading`;
  return (
    <section className="card cq-section" aria-labelledby={headingId}>
      <div className="cq-section-head">
        <h3 id={headingId} className="cq-section-title">
          {label}
        </h3>
      </div>
      <p className="empty">
        This section is unavailable because the saved-query catalogue does not include{" "}
        {missing.map((name, index) => (
          <span key={name}>
            {index > 0 ? ", " : ""}
            <span className="mono">{name}</span>
          </span>
        ))}
        .
      </p>
    </section>
  );
}

function ResultBlock({
  state,
  onRetry,
  emptyMessage,
  heading,
}: {
  state: RunState;
  onRetry: () => void;
  emptyMessage: string;
  heading?: { id: string; title: string; meta: string };
}) {
  return (
    <div className="cq-result-block" aria-labelledby={heading?.id} aria-busy={state.status === "loading"}>
      {heading && (
        <div className="cq-result-head">
          <h4 id={heading.id} className="cq-result-title">
            {heading.title}
          </h4>
          <span className="cq-result-meta mono">{heading.meta}</span>
        </div>
      )}
      {state.status === "idle" && (
        <p className="status">Not run yet. Activate Run to execute this saved query.</p>
      )}
      {state.status === "loading" && (
        <p className="status" role="status">
          Running saved query…
        </p>
      )}
      {state.status === "error" && (
        <ErrorState
          status={state.error.status}
          message={state.error.message}
          onRetry={onRetry}
        />
      )}
      {state.status === "success" &&
        (state.result.kind === "bindings" ? (
          <QueryResultTable result={state.result} emptyMessage={emptyMessage} />
        ) : (
          <p className="empty" role="status">
            This saved query returned an unsupported result type ({state.result.kind}); this
            dashboard displays bindings only.
          </p>
        ))}
    </div>
  );
}

function SingleQuerySection({
  sectionId,
  cqLabel,
  info,
  emptyMessage,
  caveat,
}: {
  sectionId: string;
  cqLabel: string;
  info: QueryInfo;
  emptyMessage: string;
  caveat?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(info));
  const [missing, setMissing] = useState<string[]>([]);
  const [runState, setRunState] = useState<RunState>({ status: "idle" });
  const headingId = `${sectionId}-heading`;

  function updateValue(name: string, next: string) {
    setValues((current) => ({ ...current, [name]: next }));
    setMissing((current) => current.filter((item) => item !== name));
  }

  function run() {
    if (runState.status === "loading") return;
    const missingFields = missingRequired(info, values);
    setMissing(missingFields);
    if (missingFields.length > 0) return;
    setRunState({ status: "loading" });
    savedQuery(info.name, collectParams(info, values))
      .then((result) => setRunState({ status: "success", result }))
      .catch((exc: unknown) => setRunState({ status: "error", error: toApiError(exc) }));
  }

  return (
    <section className="card cq-section" aria-labelledby={headingId}>
      <div className="cq-section-head">
        <h3 id={headingId} className="cq-section-title">
          {info.label}
        </h3>
        <span className="cq-section-hint mono">{info.name}</span>
      </div>
      <form
        className="cq-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        {info.params.length > 0 && (
          <div className="params cq-params">
            {info.params.map((param) => (
              <QueryParamField
                key={param.name}
                idPrefix={sectionId}
                param={param}
                value={values[param.name] ?? ""}
                onChange={(next) => updateValue(param.name, next)}
                error={missing.includes(param.name) ? "This field is required." : null}
              />
            ))}
          </div>
        )}
        <div className="action-row">
          <button
            type="submit"
            className="btn-primary"
            disabled={runState.status === "loading"}
          >
            {runState.status === "loading" ? "Running…" : `Run ${cqLabel}`}
          </button>
        </div>
      </form>
      {caveat && <p className="cq-caveat">{caveat}</p>}
      <ResultBlock state={runState} onRetry={run} emptyMessage={emptyMessage} />
    </section>
  );
}

function Cq3Section({
  pathInfo,
  projectsInfo,
  overlapInfo,
}: {
  pathInfo: QueryInfo;
  projectsInfo: QueryInfo;
  overlapInfo: QueryInfo;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(pathInfo));
  const [missing, setMissing] = useState<string[]>([]);
  const [states, setStates] = useState<Record<"path" | "projects" | "overlap", RunState>>({
    path: { status: "idle" },
    projects: { status: "idle" },
    overlap: { status: "idle" },
  });

  const busy =
    states.path.status === "loading" ||
    states.projects.status === "loading" ||
    states.overlap.status === "loading";

  function updateValue(name: string, next: string) {
    setValues((current) => ({ ...current, [name]: next }));
    setMissing((current) => current.filter((item) => item !== name));
  }

  function executeBlock(
    key: "path" | "projects" | "overlap",
    queryName: string,
    params: Record<string, string>,
  ) {
    setStates((current) => ({ ...current, [key]: { status: "loading" } }));
    savedQuery(queryName, params)
      .then((result) =>
        setStates((current) => ({ ...current, [key]: { status: "success", result } })),
      )
      .catch((exc: unknown) =>
        setStates((current) => ({
          ...current,
          [key]: { status: "error", error: toApiError(exc) },
        })),
      );
  }

  function run() {
    if (busy) return;
    const missingFields = missingRequired(pathInfo, values);
    setMissing(missingFields);
    if (missingFields.length > 0) return;
    const x = (values.employeeX ?? "").trim();
    const y = (values.employeeY ?? "").trim();
    executeBlock("path", pathInfo.name, collectParams(pathInfo, values));
    executeBlock("projects", projectsInfo.name, collectParams(projectsInfo, values));
    executeBlock("overlap", overlapInfo.name, { employee: x, other: y });
  }

  return (
    <section className="card cq-section" aria-labelledby="cq3-heading">
      <div className="cq-section-head">
        <h3 id="cq3-heading" className="cq-section-title">
          CQ3 — reporting path, shared projects, and overlapping employment
        </h3>
        <span className="cq-section-hint mono">
          {pathInfo.name} · {projectsInfo.name} · {overlapInfo.name}
        </span>
      </div>
      <form
        className="cq-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        {pathInfo.params.length > 0 && (
          <div className="params cq-params">
            {pathInfo.params.map((param) => (
              <QueryParamField
                key={param.name}
                idPrefix="cq3"
                param={param}
                value={values[param.name] ?? ""}
                onChange={(next) => updateValue(param.name, next)}
                error={missing.includes(param.name) ? "This field is required." : null}
              />
            ))}
          </div>
        )}
        <div className="action-row">
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Running…" : "Run CQ3"}
          </button>
        </div>
      </form>
      <div className="cq-result-stack">
        <ResultBlock
          state={states.path}
          onRetry={run}
          emptyMessage="No reporting path found for these employees."
          heading={{
            id: "cq3-path-title",
            title: pathInfo.label,
            meta: pathInfo.name,
          }}
        />
        <ResultBlock
          state={states.projects}
          onRetry={run}
          emptyMessage="No shared projects found for these employees."
          heading={{
            id: "cq3-projects-title",
            title: projectsInfo.label,
            meta: projectsInfo.name,
          }}
        />
        <ResultBlock
          state={states.overlap}
          onRetry={run}
          emptyMessage="No overlapping employment found for these employees."
          heading={{
            id: "cq3-overlap-title",
            title: overlapInfo.label,
            meta: `${overlapInfo.name} (CQ3 X/Y pair)`,
          }}
        />
      </div>
    </section>
  );
}

export function CqDashboard() {
  const [catalogue, setCatalogue] = useState<QueryInfo[] | null>(null);
  const [loadError, setLoadError] = useState<ApiErrorShape | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setCatalogue(null);
    setLoadError(null);
    queries()
      .then((body) => {
        if (!cancelled) setCatalogue(body.queries);
      })
      .catch((exc: unknown) => {
        if (!cancelled) setLoadError(toApiError(exc));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  return (
    <section className="portal-view cq-dashboard" aria-labelledby="cq-dashboard-title">
      <header className="page-heading">
        <h2 id="cq-dashboard-title">CQ Dashboard</h2>
        <p>
          The saved CQ1–CQ5 competency queries in one read-only view. Enter parameters and run each
          question explicitly; the SPARQL Console remains available for ad hoc queries and exports.
        </p>
      </header>

      <aside className="cq-notice" aria-label="About this dashboard">
        <p>
          <strong>Read-only course/research demo.</strong> This page runs the same saved CQ queries
          as the SPARQL Console over the local graph and is not an HRIS or HR decision system.
          Reporting, project, and skill relations may be synthetic demonstrations, not facts about
          real named people. CQ5 results are candidate-discovery support only.
        </p>
      </aside>

      {loadError !== null && catalogue === null && (
        <ErrorState
          status={loadError.status}
          title="Could not load the saved queries"
          message={loadError.message}
          onRetry={() => setReloadTick((tick) => tick + 1)}
        />
      )}

      {catalogue === null && loadError === null && (
        <p className="status" role="status">
          Loading saved queries…
        </p>
      )}

      {catalogue !== null && (
        <div className="cq-sections">
          {SECTION_CONFIG.map((section) => {
            if (section.kind === "cq3") {
              const pathInfo = catalogue.find((query) => query.name === "cq3_reporting_path");
              const projectsInfo = catalogue.find((query) => query.name === "cq3_shared_projects");
              const overlapInfo = catalogue.find((query) => query.name === "cq4_overlapping_employment");
              if (!pathInfo || !projectsInfo || !overlapInfo) {
                const missing = [
                  !pathInfo ? "cq3_reporting_path" : null,
                  !projectsInfo ? "cq3_shared_projects" : null,
                  !overlapInfo ? "cq4_overlapping_employment" : null,
                ].filter((name): name is string => name !== null);
                return (
                  <UnavailableSection
                    key={section.id}
                    sectionId={section.id}
                    label={section.label}
                    missing={missing}
                  />
                );
              }
              return (
                <Cq3Section
                  key={section.id}
                  pathInfo={pathInfo}
                  projectsInfo={projectsInfo}
                  overlapInfo={overlapInfo}
                />
              );
            }

            const info = catalogue.find((query) => query.name === section.queryId);
            if (!info) {
              return (
                <UnavailableSection
                  key={section.id}
                  sectionId={section.id}
                  label={section.label}
                  missing={[section.queryId]}
                />
              );
            }
            return (
              <SingleQuerySection
                key={section.id}
                sectionId={section.id}
                cqLabel={section.label}
                info={info}
                emptyMessage={section.emptyMessage}
                caveat={section.caveat}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
