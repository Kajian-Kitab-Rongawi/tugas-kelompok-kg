import { useEffect } from "react";

const SHORTCUTS: { keys: string[]; description: string }[] = [
  { keys: ["Ctrl", "K"], description: "Open quick-jump entity palette from any page" },
  { keys: ["/"], description: "Focus the main search input" },
  { keys: ["↑", "↓", "Enter"], description: "Move through search or quick-jump results and open" },
  { keys: ["Ctrl", "Enter"], description: "Execute free-form SPARQL query in Console" },
  { keys: ["g", "s"], description: "Go to Directory & Search" },
  { keys: ["g", "o"], description: "Go to Organisation Reporting Explorer" },
  { keys: ["g", "c"], description: "Go to SPARQL Console" },
  { keys: ["g", "q"], description: "Go to Data Quality & SHACL" },
  { keys: ["t"], description: "Cycle colour theme (Auto / Light / Dark)" },
  { keys: ["?"], description: "Open or close this shortcuts reference" },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-dialog shortcuts-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
      >
        <div className="modal-head">
          <strong className="shortcuts-title">Keyboard Shortcuts</strong>
          <button type="button" className="btn-sm" onClick={onClose}>
            Esc
          </button>
        </div>
        <div className="modal-body">
          <ul className="shortcuts-list stagger-list">
            {SHORTCUTS.map((item) => (
              <li key={item.description} className="shortcut-row">
                <span className="shortcut-desc">{item.description}</span>
                <span className="shortcut-keys">
                  {item.keys.map((key, idx) => (
                    <span key={`${key}-${idx}`} className="shortcut-key-wrap">
                      {idx > 0 && <span className="muted">+</span>}
                      <kbd>{key}</kbd>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
