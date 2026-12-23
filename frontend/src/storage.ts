export type ThemeMode = "system" | "light" | "dark";

const THEME_KEY = "hrkg-theme";
const HISTORY_KEY = "hrkg-sparql-history";
const MAX_HISTORY = 8;

export function readTheme(): ThemeMode {
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    if (val === "light" || val === "dark" || val === "system") return val;
  } catch {
    // Ignore storage failures.
  }
  return "system";
}

export function writeTheme(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Ignore storage failures.
  }
}

export function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  if (mode === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", mode);
  }
}

export function readQueryHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  } catch {
    return [];
  }
}

export function pushQueryHistory(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return readQueryHistory();
  const next = [trimmed, ...readQueryHistory().filter((item) => item !== trimmed)].slice(0, MAX_HISTORY);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  return next;
}

export function clearQueryHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage failures.
  }
}
