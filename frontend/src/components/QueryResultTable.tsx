import { isHrIri, type QueryResult } from "../api";

const ROW_LIMIT = 500;

function Cell({ value }: { value: string | null }) {
  if (value === null) return <td className="muted">—</td>;
  if (isHrIri(value)) {
    const local = value.split("#").pop() ?? value;
    return (
      <td className="mono">
        <a href={`#/entity?iri=${encodeURIComponent(value)}`} title={value}>
          hr:{local}
        </a>
      </td>
    );
  }
  return <td>{value}</td>;
}

export function QueryResultTable({
  result,
  emptyMessage,
}: {
  result: Extract<QueryResult, { kind: "bindings" }>;
  emptyMessage: string;
}) {
  if (result.columns.length === 0) {
    return <p className="status">The query returned no columns.</p>;
  }
  if (result.rows.length === 0) {
    return (
      <p className="empty" role="status">
        {emptyMessage}
      </p>
    );
  }
  const rows = result.rows.slice(0, ROW_LIMIT);
  const withheld = result.rows.length - rows.length;
  return (
    <>
      <div className="results-table">
        <table>
          <thead>
            <tr>
              {result.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {result.columns.map((column, columnIndex) => (
                  <Cell key={column} value={row[columnIndex] ?? null} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="status tabular" role="status">
        Showing {rows.length} of {result.rows.length} rows
        {withheld > 0 ? `; ${withheld} withheld.` : "."}
      </p>
    </>
  );
}
