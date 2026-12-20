type ErrorStateProps = {
  status?: number;
  title?: string;
  message: string;
  compact?: boolean;
  onRetry?: () => void;
  showHomeLink?: boolean;
};

type ErrorVisualKind = "offline" | "timeout" | "notfound" | "warning";

function classify(status: number | undefined, message: string): {
  kind: ErrorVisualKind;
  defaultTitle: string;
  hint: string | null;
} {
  if (status === 503 || /not reachable|ECONNREFUSED|unreachable/i.test(message)) {
    return {
      kind: "offline",
      defaultTitle: "Oxigraph triple store is unreachable",
      hint: "Start the local triple store with `docker compose up -d` (or `pnpm dev`), then retry.",
    };
  }
  if (status === 504 || /timed out/i.test(message)) {
    return {
      kind: "timeout",
      defaultTitle: "Store request timed out",
      hint: "Try narrowing your SPARQL query with a LIMIT or more selective triple patterns.",
    };
  }
  if (status === 404) {
    return {
      kind: "notfound",
      defaultTitle: "Entity not found",
      hint: "This IRI does not exist in the currently loaded graph.",
    };
  }
  if (status === 400) {
    return {
      kind: "warning",
      defaultTitle: "Request rejected",
      hint: /read-only|update/i.test(message)
        ? "This console is strictly read-only. Only SELECT, ASK, CONSTRUCT, and DESCRIBE are permitted."
        : "Check the input parameters or IRI syntax and try again.",
    };
  }
  if (status === 502) {
    return {
      kind: "warning",
      defaultTitle: "Triple store returned an error",
      hint: "Review the verbatim store response below (often a SPARQL syntax issue).",
    };
  }
  if (status === 0) {
    return {
      kind: "offline",
      defaultTitle: "Could not reach the backend API",
      hint: "Make sure the FastAPI server is running (`pnpm dev` or `pnpm dev:backend`).",
    };
  }
  return {
    kind: "warning",
    defaultTitle: "Something went wrong",
    hint: null,
  };
}

function ErrorIcon({ kind, size }: { kind: ErrorVisualKind; size: number }) {
  if (kind === "offline") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v14c0 1.66 3.58 3 8 3 1.4 0 2.7-.16 3.85-.44" />
        <path d="M20 5v7" />
        <line x1="16" y1="16" x2="22" y2="22" />
        <line x1="22" y1="16" x2="16" y2="22" />
      </svg>
    );
  }
  if (kind === "timeout") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15.5 14" />
      </svg>
    );
  }
  if (kind === "notfound") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
        <line x1="8.5" y1="8.5" x2="13.5" y2="13.5" />
        <line x1="13.5" y1="8.5" x2="8.5" y2="13.5" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function ErrorState({
  status,
  title,
  message,
  compact = false,
  onRetry,
  showHomeLink = false,
}: ErrorStateProps) {
  const { kind, defaultTitle, hint } = classify(status, message);
  const heading = title ?? defaultTitle;
  const formattedMessage =
    status !== undefined && status > 0 && !message.startsWith(`HTTP ${status}`)
      ? `HTTP ${status}: ${message}`
      : message;

  return (
    <div
      className={`error-card error-card-${kind}${compact ? " error-card-compact" : ""} panel-enter`}
      role="alert"
    >
      <div className="error-card-icon">
        <ErrorIcon kind={kind} size={compact ? 18 : 24} />
      </div>
      <div className="error-card-body">
        <div className="error-card-head">
          <h3 className="error-card-title">{heading}</h3>
          {status !== undefined && status > 0 && (
            <span className="error-status-code mono tabular">HTTP {status}</span>
          )}
        </div>
        <p className="error-card-detail mono">{formattedMessage}</p>
        {!compact && hint && <p className="error-card-hint">{hint}</p>}
        {(onRetry || showHomeLink) && (
          <div className="error-card-actions">
            {onRetry && (
              <button type="button" className="btn-sm" onClick={onRetry}>
                Retry
              </button>
            )}
            {showHomeLink && (
              <a className="btn btn-sm" href="#/">
                Back to Directory &amp; Search
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
