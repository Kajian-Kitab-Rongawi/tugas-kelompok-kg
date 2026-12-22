import { useEffect, useState } from "react";

type ToastItem = {
  id: number;
  message: string;
};

const EVENT_NAME = "hrkg:toast";
let nextId = 1;

export function notify(message: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENT_NAME, { detail: message }));
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail) return;
      const id = nextId++;
      setItems((prev) => [...prev.slice(-2), { id, message: detail }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 2400);
    };
    window.addEventListener(EVENT_NAME, onToast);
    return () => window.removeEventListener(EVENT_NAME, onToast);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="toast-host" aria-live="polite" aria-atomic="true">
      {items.map((item) => (
        <div key={item.id} className="toast-item">
          <span className="toast-dot" aria-hidden="true" />
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
