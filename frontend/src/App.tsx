import { useEffect, useState } from "react";
import { health } from "./api";
import { CommandPalette } from "./components/CommandPalette";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SearchIcon, ShieldIcon, TerminalIcon } from "./components/Icons";
import { notify, ToastHost } from "./components/Toast";
import { Console } from "./pages/Console";
import { Entity } from "./pages/Entity";
import { Quality } from "./pages/Quality";
import { Search } from "./pages/Search";
import { applyTheme, readTheme, writeTheme, type ThemeMode } from "./storage";

type Route =
  | { page: "search" }
  | { page: "entity"; iri: string }
  | { page: "console"; cq: string | null }
  | { page: "quality" };

type StoreStatus = "checking" | "ok" | "unreachable";

function parseHash(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query ?? "");
  if (path === "/entity") {
    return { page: "entity", iri: params.get("iri") ?? "" };
  }
  if (path === "/console") {
    return { page: "console", cq: params.get("cq") };
  }
  if (path === "/quality") {
    return { page: "quality" };
  }
  return { page: "search" };
}

const NAV = [
  { href: "#/", label: "Directory & Search", page: "search" as const, icon: SearchIcon },
  { href: "#/console", label: "SPARQL Console", page: "console" as const, icon: TerminalIcon },
  { href: "#/quality", label: "Data Quality", page: "quality" as const, icon: ShieldIcon },
];

const THEME_ORDER: ThemeMode[] = ["system", "light", "dark"];
const THEME_LABEL: Record<ThemeMode, string> = {
  system: "Theme: Auto",
  light: "Theme: Light",
  dark: "Theme: Dark",
};

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const [storeStatus, setStoreStatus] = useState<StoreStatus>("checking");
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showTopBtn, setShowTopBtn] = useState(false);

  const routeKey =
    route.page === "entity"
      ? `entity:${route.iri}`
      : route.page === "console"
        ? `console:${route.cq ?? ""}`
        : route.page;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowTopBtn(window.scrollY > 280);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    applyTheme(theme);
    writeTheme(theme);
  }, [theme]);

  useEffect(() => {
    const update = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    health()
      .then((res) => {
        if (!cancelled) setStoreStatus(res.store === "ok" ? "ok" : "unreachable");
      })
      .catch(() => {
        if (!cancelled) setStoreStatus("unreachable");
      });
    return () => {
      cancelled = true;
    };
  }, [route.page]);

  function cycleTheme() {
    setTheme((current) => {
      const idx = THEME_ORDER.indexOf(current);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      notify(`Switched to ${THEME_LABEL[next]}`);
      return next;
    });
  }

  const statusLabel =
    storeStatus === "ok"
      ? "Oxigraph connected"
      : storeStatus === "unreachable"
        ? "Oxigraph offline"
        : "Checking store…";

  const breadcrumbLeaf =
    route.page === "search"
      ? "Directory & Search"
      : route.page === "console"
        ? route.cq
          ? `SPARQL Console / ${route.cq}`
          : "SPARQL Console"
        : route.page === "quality"
          ? "Data Quality & SHACL"
          : `Entity / hr:${route.iri.split("#").pop() || "unknown"}`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <a className="brand" href="#/">
              <span className="brand-mark" aria-hidden="true" />
              <h1>Enterprise HR Knowledge Graph</h1>
            </a>
            <nav aria-label="Main" className="main-nav">
              {NAV.map((item) => {
                const IconComp = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className="nav-link"
                    aria-current={route.page === item.page ? "page" : undefined}
                  >
                    <IconComp width={14} height={14} />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="btn-sm theme-btn"
              onClick={() => setPaletteOpen(true)}
              title="Quick entity jump (Ctrl+K)"
            >
              Jump (Ctrl+K)
            </button>
            <button
              type="button"
              className="btn-sm theme-btn"
              onClick={cycleTheme}
              title="Switch colour theme (Auto, Light, Dark)"
            >
              {THEME_LABEL[theme]}
            </button>
            <span
              key={storeStatus}
              className={`store-pill store-pill-${storeStatus}`}
              title="Local Oxigraph triple store status"
            >
              <span className="store-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>
        {/* Event-driven route activity progress line */}
        <div key={routeKey} className="route-progress" aria-hidden="true" />
      </header>

      {/* Global Context Breadcrumb Strip */}
      <div className="context-strip">
        <div className="context-strip-inner">
          <span className="context-crumb">
            <a href="#/" className="context-root">
              HR Graph
            </a>
            <span className="context-sep" aria-hidden="true">
              /
            </span>
            <span className="context-leaf mono">{breadcrumbLeaf}</span>
          </span>
          <span className="context-shortcuts">
            <kbd>/</kbd> search · <kbd>Ctrl+K</kbd> jump
          </span>
        </div>
      </div>

      <main className="page-shell">
        <div key={routeKey} className="route-enter">
          <ErrorBoundary>
            {route.page === "entity" && <Entity iri={route.iri} />}
            {route.page === "console" && <Console initialQuery={route.cq} />}
            {route.page === "quality" && <Quality />}
            {route.page === "search" && <Search />}
          </ErrorBoundary>
        </div>
      </main>

      <footer className="portal-footer">
        <div className="portal-footer-inner">
          <div className="portal-footer-meta">
            <strong>Enterprise HR Knowledge Graph</strong>
            <span className="mono">https://example.org/hr#</span>
          </div>
          <div className="portal-footer-links">
            <a href="#/">Directory</a>
            <a href="#/console">SPARQL Console</a>
            <a href="#/quality">SHACL Report</a>
            <a href="/api/docs" target="_blank" rel="noreferrer">
              OpenAPI Docs ↗
            </a>
          </div>
        </div>
      </footer>

      {showTopBtn && (
        <button
          type="button"
          className="back-to-top panel-enter"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
        >
          ↑ Top
        </button>
      )}

      <ToastHost />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
