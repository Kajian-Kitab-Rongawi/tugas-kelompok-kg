import { displayName, type Employment } from "../api";

function dates(row: Employment): string {
  const start = row.startDate ?? "unknown start";
  return row.endDate ? `${start} – ${row.endDate}` : `${start} – present`;
}

export function Timeline({ employments }: { employments: Employment[] }) {
  if (employments.length === 0) {
    return <p className="empty">No employment recorded.</p>;
  }

  return (
    <ol className="timeline">
      {employments.map((row) => {
        const ongoing = row.endDate === null;
        return (
          <li key={row.iri} className="timeline-item">
            <span
              className={`timeline-dot${ongoing ? " timeline-dot-active" : ""}`}
              aria-hidden="true"
            />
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
              <span className="timeline-role">
                {row.jobTitle ?? "no title recorded"}
              </span>
            </div>
            <div className="timeline-meta">
              <span>{dates(row)}</span>
              {ongoing && <span className="tag tag-ok">Ongoing</span>}
              {row.isManagerial && <span className="tag tag-accent">Managerial</span>}
              {row.position && (
                <span className="tag">
                  {displayName(row.position)}
                </span>
              )}
              {row.position?.isKeyPosition && (
                <span className="tag tag-warn">Key position</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
