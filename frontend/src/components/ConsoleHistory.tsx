import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HistoryIcon } from "./Icons";

function preview(query: string): string {
  const withoutPrefixes = query.replace(/^\s*PREFIX\s+\S+\s+<[^>]*>\s*/gim, "");
  return withoutPrefixes.replace(/\s+/g, " ").trim() || query.replace(/\s+/g, " ").trim();
}

function historyCount(history: string[]): string {
  return history.length === 1 ? "1 query" : `${history.length} queries`;
}

const CLOSE_ANIMATION_MS = 180;

export function ConsoleHistory({
  history,
  onPick,
  onClear,
}: {
  history: string[];
  onPick: (query: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && !closing && dialog.open) dialog.close();
  }, [open, closing]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  function requestOpen() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosing(false);
    setOpen(true);
  }

  function requestClose() {
    if (!open) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialogRef.current?.close();
      setOpen(false);
      setClosing(false);
      return;
    }
    setOpen(false);
    setClosing(true);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      dialogRef.current?.close();
      setClosing(false);
    }, CLOSE_ANIMATION_MS);
  }

  useEffect(() => {
    const update = () => {
      if (!window.location.hash.startsWith("#/console")) requestClose();
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [open]);

  return (
    <div className="section-bar console-history-heading">
      <h3 className="card-title">Free-form SPARQL</h3>
      <button
        type="button"
        className={`btn-sm console-history-btn${open ? " console-history-btn-active" : ""}`}
        aria-expanded={open}
        aria-controls="console-history-dialog"
        onClick={() => (open ? requestClose() : requestOpen())}
      >
        <HistoryIcon width={15} height={15} />
        History <span className="console-history-count tabular">{history.length}</span>
      </button>
      {createPortal(
        <dialog
          ref={dialogRef}
          id="console-history-dialog"
          className={`console-history-dialog${closing ? " console-history-dialog-closing" : ""}`}
          aria-label="Query history"
          onCancel={(event) => {
            event.preventDefault();
            requestClose();
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current) requestClose();
          }}
        >
          <div className="console-history-inner">
            <header className="console-history-head">
              <div>
                <h2 className="console-history-title">Query history</h2>
                <p className="console-history-sub muted">{historyCount(history)} in history</p>
              </div>
              <button
                type="button"
                className="btn-sm"
                onClick={requestClose}
                aria-label="Hide query history"
              >
                Close
              </button>
            </header>
            {history.length === 0 ? (
              <p className="console-history-empty">
                No queries yet. Run a query and it will show up here.
              </p>
            ) : (
              <ol className="console-history-list">
                {history.map((item, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      className="console-history-item"
                      title={item}
                      onClick={() => {
                        onPick(item);
                        requestClose();
                      }}
                    >
                      <span className="console-history-item-index mono tabular">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="console-history-item-text mono">{preview(item)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <footer className="console-history-foot">
              <p className="console-history-note">
                Selecting a query replaces the editor content.
              </p>
              <button
                type="button"
                className="btn-sm"
                onClick={onClear}
                disabled={history.length === 0}
              >
                Clear history
              </button>
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </div>
  );
}
