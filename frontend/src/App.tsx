import { useCallback, useEffect, useRef, useState } from "react";
import { health } from "./api";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SearchIcon, TerminalIcon } from "./components/Icons";
import { notify, ToastHost } from "./components/Toast";
import { Compare } from "./pages/Compare";
import { Console } from "./pages/Console";
import { Entity } from "./pages/Entity";
import { OrgChart } from "./pages/OrgChart";
import { Quality } from "./pages/Quality";
import { Search } from "./pages/Search";
import { applyTheme, readTheme, writeTheme, type ThemeMode } from "./storage";

type Route =
  | { page: "search" }
  | { page: "console"; cq: string | null; q: string | null }
  | { page: "entity"; iri: string }
  | { page: "compare"; a: string; b: string }
  | { page: "org"; iri: string | null }
  | { page: "quality" };

type StoreStatus = "checking" | "ok" | "unreachable";
type HeroMode = "search" | "sparql";

function parseHash(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query ?? "");
  if (path === "/entity") {
    return { page: "entity", iri: params.get("iri") ?? "" };
  }
  if (path === "/compare") {
    return { page: "compare", a: params.get("a") ?? "", b: params.get("b") ?? "" };
  }
  if (path === "/org") {
    return { page: "org", iri: params.get("iri") || null };
  }
  if (path === "/console") {
    return { page: "console", cq: params.get("cq"), q: params.get("q") };
  }
  if (path === "/quality") {
    return { page: "quality" };
  }
  return { page: "search" };
}

function normalizeHash(raw: string): string {
  if (!raw) {
    window.history.replaceState(null, "", "#/");
    return "#/";
  }
  if (parseHash(raw).page === "search" && raw !== "#/") {
    window.history.replaceState(null, "", "#/");
    return "#/";
  }
  return raw;
}

function routeLabel(route: Route): string {
  switch (route.page) {
    case "search":
      return "Search";
    case "console":
      return "SPARQL console";
    case "entity":
      return "Entity";
    case "compare":
      return "Compare";
    case "org":
      return "Org chart";
    case "quality":
      return "Data quality";
  }
}

function routeKey(route: Route): string {
  if (route.page === "entity") return `entity:${route.iri}`;
  if (route.page === "compare") return `compare:${route.a}:${route.b}`;
  if (route.page === "org") return `org:${route.iri ?? ""}`;
  return route.page;
}

const THEME_ORDER: ThemeMode[] = ["system", "light", "dark"];
const THEME_LABEL: Record<ThemeMode, string> = {
  system: "Theme: Auto",
  light: "Theme: Light",
  dark: "Theme: Dark",
};

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(normalizeHash(window.location.hash)));
  const [storeStatus, setStoreStatus] = useState<StoreStatus>("checking");
  const [refreshingStore, setRefreshingStore] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());
  const [consoleActivated, setConsoleActivated] = useState(
    () => parseHash(window.location.hash).page === "console",
  );
  const [consoleSeed, setConsoleSeed] = useState<{ cq: string | null; q: string | null }>(() => {
    const initial = parseHash(window.location.hash);
    return initial.page === "console" ? { cq: initial.cq, q: initial.q } : { cq: null, q: null };
  });
  const [heroFocus, setHeroFocus] = useState<HeroMode | null>(null);
  const clearHeroFocus = useCallback(() => setHeroFocus(null), []);
  const currentHashRef = useRef(normalizeHash(window.location.hash));
  const previousHashRef = useRef<string | null>(null);

  const cycleTheme = useCallback(() => {
    const root = document.documentElement;
    root.classList.add("theme-transitioning");
    window.setTimeout(() => root.classList.remove("theme-transitioning"), 280);
    setTheme((current) => {
      const idx = THEME_ORDER.indexOf(current);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      notify(`Switched to ${THEME_LABEL[next]}`);
      return next;
    });
  }, []);

  const checkHealth = useCallback((announce = false) => {
    setRefreshingStore(true);
    health()
      .then((res) => {
        const next: StoreStatus = res.store === "ok" ? "ok" : "unreachable";
        setStoreStatus(next);
        if (announce) {
          notify(
            next === "ok"
              ? "Oxigraph store is connected"
              : "Oxigraph store is unreachable",
          );
        }
      })
      .catch(() => {
        setStoreStatus("unreachable");
        if (announce) notify("Backend API is unreachable");
      })
      .finally(() => {
        window.setTimeout(() => setRefreshingStore(false), 320);
      });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      if (event.key.toLowerCase() === "t") {
        event.preventDefault();
        cycleTheme();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cycleTheme]);

  useEffect(() => {
    applyTheme(theme);
    writeTheme(theme);
  }, [theme]);

  useEffect(() => {
    const update = () => {
      const nextHash = normalizeHash(window.location.hash);
      const currentHash = currentHashRef.current;
      if (nextHash === currentHash) return;
      const currentRoute = parseHash(currentHash);
      const nextRoute = parseHash(nextHash);
      if (nextRoute.page !== currentRoute.page) {
        previousHashRef.current = currentHash;
      }
      currentHashRef.current = nextHash;
      if (nextRoute.page === "console") {
        setConsoleActivated(true);
        setConsoleSeed({ cq: nextRoute.cq, q: nextRoute.q });
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    checkHealth(false);
  }, [route.page, checkHealth]);

  useEffect(() => {
    if (heroFocus === "search" && route.page === "search") {
      document.getElementById("search")?.focus();
      setHeroFocus(null);
    }
  }, [heroFocus, route.page]);

  function switchHero(mode: HeroMode) {
    setHeroFocus(mode);
    if (mode === "sparql") setConsoleActivated(true);
    const target = mode === "search" ? "#/" : "#/console";
    if (window.location.hash !== target) {
      window.location.hash = target;
    }
  }

  const statusLabel =
    storeStatus === "ok"
      ? "Oxigraph connected"
      : storeStatus === "unreachable"
        ? "Oxigraph offline"
        : "Checking store…";

  const isHero = route.page === "search" || route.page === "console";
  const previousRoute = previousHashRef.current
    ? parseHash(previousHashRef.current)
    : null;
  const backHref = previousHashRef.current ?? "#/";
  const backLabel = previousRoute ? routeLabel(previousRoute) : "Search";

  return (
    <div className="app-shell">
      <header className="utilities-bar">
        <div className="utilities-inner">
          <a className="brand" href="#/">
            <span className="brand-mark" aria-hidden="true" />
            <h1>Enterprise HR Knowledge Graph</h1>
          </a>
          <div className="utilities-right">
            <button
              type="button"
              className="btn-sm theme-btn"
              onClick={cycleTheme}
              title="Switch colour theme (Auto, Light, Dark) — shortcut: t"
            >
              <span className="control-label-full">{THEME_LABEL[theme]}</span>
              <span className="control-label-short">
                Theme: {theme === "system" ? "Auto" : theme}
              </span>
            </button>
            <button
              type="button"
              key={storeStatus}
              className={`store-pill store-pill-btn store-pill-${storeStatus}`}
              onClick={() => checkHealth(true)}
              title="Click to re-check local Oxigraph triple store connection"
            >
              <span
                className={`store-dot${refreshingStore ? " store-dot-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{statusLabel}</span>
            </button>
            <a className="utility-link" href="#/quality">
              Data quality
            </a>
          </div>
        </div>
      </header>

      <main className="page-shell">
        <ErrorBoundary>
          <div className="hero-workspace" hidden={!isHero}>
            {isHero && (
              <div className="hero-toggle" role="group" aria-label="Canvas mode">
                <button
                  type="button"
                  className={`hero-toggle-btn${route.page === "search" ? " hero-toggle-active" : ""}`}
                  aria-pressed={route.page === "search"}
                  onClick={() => switchHero("search")}
                >
                  <SearchIcon width={14} height={14} />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  className={`hero-toggle-btn${route.page === "console" ? " hero-toggle-active" : ""}`}
                  aria-pressed={route.page === "console"}
                  onClick={() => switchHero("sparql")}
                >
                  <TerminalIcon width={14} height={14} />
                  <span>SPARQL</span>
                </button>
              </div>
            )}

            <div className="hero-pane" hidden={route.page !== "search"}>
              <Search active={route.page === "search"} />
            </div>
            {consoleActivated && (
              <div className="hero-pane" hidden={route.page !== "console"}>
                <Console
                  initialQuery={consoleSeed.cq}
                  initialSparql={consoleSeed.q}
                  focusEditor={route.page === "console" && heroFocus === "sparql"}
                  onEditorFocused={clearHeroFocus}
                />
              </div>
            )}
          </div>

          {!isHero && (
            <div key={routeKey(route)} className="route-enter">
              <div className="canvas-back-row">
                <a className="canvas-back-link" href={backHref}>
                  ← Back to {backLabel}
                </a>
              </div>
              {route.page === "entity" && <Entity iri={route.iri} />}
              {route.page === "compare" && <Compare iriA={route.a} iriB={route.b} />}
              {route.page === "org" && <OrgChart focusIri={route.iri} />}
              {route.page === "quality" && <Quality />}
            </div>
          )}
        </ErrorBoundary>
      </main>

      <ToastHost />
    </div>
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
