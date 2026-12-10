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
      {employments.map((row) => (
        <li key={row.iri}>
          <strong>
            {row.company === null ? "Unknown company" : displayName(row.company)}
          </strong>
          {` — ${row.jobTitle ?? "no title recorded"}`}
          <div className="muted">
            {dates(row)}
            {row.isManagerial ? " · managerial" : ""}
            {row.position
              ? ` · ${row.position.label ?? row.position.iri}${
                  row.position.isKeyPosition ? " (key position)" : ""
                }`
              : ""}
          </div>
        </li>
      ))}
    </ol>
  );
}
