import { displayName, type Employment } from "../api";
import { BriefcaseIcon } from "./Icons";

function dates(row: Employment): string {
  const start = row.startDate ?? "unknown start";
  return row.endDate ? `${start} – ${row.endDate}` : `${start} – present`;
}

function durationLabel(row: Employment): string | null {
  if (!row.startDate || !row.endDate) return null;
  const start = Date.parse(row.startDate);
  const end = Date.parse(row.endDate);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const totalMonths = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 30.44)));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years > 0 && months > 0) return `${years}y ${months}m`;
  if (years > 0) return `${years}y`;
  return `${months}m`;
}

function CareerSpanChart({ employments }: { employments: Employment[] }) {
  const nowMs = Date.now();
  const parsed = employments
    .map((row) => {
      const startMs = row.startDate ? Date.parse(row.startDate) : NaN;
      const endMs = row.endDate ? Date.parse(row.endDate) : nowMs;
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null;
      return {
        iri: row.iri,
        label: row.company ? displayName(row.company) : "Unknown company",
        startMs,
        endMs,
        ongoing: row.endDate === null,
        managerial: Boolean(row.isManagerial),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (parsed.length === 0) return null;

  const minMs = Math.min(...parsed.map((p) => p.startMs));
  const maxMs = Math.max(...parsed.map((p) => p.endMs));
  const span = Math.max(maxMs - minMs, 1000 * 60 * 60 * 24 * 30);
  const minYear = new Date(minMs).getUTCFullYear();
  const maxYear = new Date(maxMs).getUTCFullYear();

  return (
    <div className="career-gantt" aria-label={`Career timeline span from ${minYear} to ${maxYear}`}>
      <div className="career-gantt-axis">
        <span className="tabular">{minYear}</span>
        <span>Career span</span>
        <span className="tabular">{maxYear}</span>
      </div>
      <div className="career-gantt-rows">
        {parsed.map((item) => {
          const leftPct = ((item.startMs - minMs) / span) * 100;
          const widthPct = Math.max(6, ((item.endMs - item.startMs) / span) * 100);
          const clampedWidth = Math.min(widthPct, 100 - leftPct);
          return (
            <div key={item.iri} className="career-gantt-row">
              <span className="career-gantt-label" title={item.label}>
                {item.label}
              </span>
              <div className="career-gantt-track">
                <div
                  className={`career-gantt-bar${
                    item.ongoing
                      ? " career-gantt-bar-ongoing"
                      : item.managerial
                        ? " career-gantt-bar-managerial"
                        : ""
                  }`}
                  style={{ left: `${leftPct}%`, width: `${clampedWidth}%` }}
                  title={`${item.label} (${new Date(item.startMs).getUTCFullYear()}–${
                    item.ongoing ? "present" : new Date(item.endMs).getUTCFullYear()
                  })`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Timeline({ employments }: { employments: Employment[] }) {
  if (employments.length === 0) {
    return (
      <div className="empty-well">
        <BriefcaseIcon width={18} height={18} className="empty-well-icon" />
        <p className="empty">No employment recorded.</p>
      </div>
    );
  }

  return (
    <div className="career-stack">
      <CareerSpanChart employments={employments} />
      <ol className="timeline">
        {employments.map((row) => {
          const ongoing = row.endDate === null;
          return (
            <li key={row.iri} className="timeline-item">
              <span
                className={`timeline-dot${ongoing ? " timeline-dot-active" : ""}`}
                aria-hidden="true"
              />
              <div className="timeline-card">
                <div className="timeline-head">
                  <span className="timeline-company">
                    {row.company === null ? (
                      "Unknown company"
                    ) : (
                      <a href={`#/entity?iri=${encodeURIComponent(row.company.iri)}`}>
                        {displayName(row.company)}
                      </a>
                    )}
                  </span>
                  <span className="timeline-role">{row.jobTitle ?? "no title recorded"}</span>
                </div>
                <div className="timeline-meta">
                  <span>{dates(row)}</span>
                  {durationLabel(row) && <span className="tag tabular">{durationLabel(row)}</span>}
                  {ongoing && <span className="tag tag-ok">Ongoing</span>}
                  {row.isManagerial && <span className="tag tag-accent">Managerial</span>}
                  {row.position && <span className="tag">{displayName(row.position)}</span>}
                  {row.position?.isKeyPosition && (
                    <span className="tag tag-warn">Key position</span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
