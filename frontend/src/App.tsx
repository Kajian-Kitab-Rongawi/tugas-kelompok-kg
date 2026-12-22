import { useCallback, useEffect, useRef, useState } from "react";
import { health } from "./api";
import { CommandPalette } from "./components/CommandPalette";
import { DemoWalkthrough } from "./components/DemoWalkthrough";
import { ErrorBoundary } from "./components/ErrorBoundary";
import {
  BuildingIcon,
  DatabaseIcon,
  SearchIcon,
  ShieldIcon,
  TerminalIcon,
  UsersIcon,
} from "./components/Icons";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { notify, ToastHost } from "./components/Toast";
import { Compare } from "./pages/Compare";
import { Console } from "./pages/Console";
import { Directory } from "./pages/Directory";
import { Entity } from "./pages/Entity";
import { OrgChart } from "./pages/OrgChart";
import { Overview } from "./pages/Overview";
import { Quality } from "./pages/Quality";
import { Search } from "./pages/Search";
import { applyTheme, readTheme, writeTheme, type ThemeMode } from "./storage";

type Route =
  | { page: "search" }
  | { page: "directory"; type: string | null }
  | { page: "overview" }
  | { page: "org" }
  | { page: "entity"; iri: string }
  | { page: "compare"; a: string; b: string }
  | { page: "console"; cq: string | null; q: string | null }
  | { page: "quality" };

type StoreStatus = "checking" | "ok" | "unreachable";

function parseHash(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query ?? "");
  if (path === "/directory") {
    return { page: "directory", type: params.get("type") };
  }
  if (path === "/overview") {
    return { page: "overview" };
  }
  if (path === "/entity") {
    return { page: "entity", iri: params.get("iri") ?? "" };
  }
  if (path === "/org") {
    return { page: "org" };
  }
  if (path === "/compare") {
    return { page: "compare", a: params.get("a") ?? "", b: params.get("b") ?? "" };
  }
  if (path === "/console") {
    return { page: "console", cq: params.get("cq"), q: params.get("q") };
  }
  if (path === "/quality") {
    return { page: "quality" };
  }
  return { page: "search" };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const NAV = [
  { href: "#/", label: "Search", page: "search" as const, icon: SearchIcon },
  { href: "#/directory", label: "Directory", page: "directory" as const, icon: BuildingIcon },
  { href: "#/overview", label: "Graph overview", page: "overview" as const, icon: DatabaseIcon },
  { href: "#/org", label: "Org Chart", page: "org" as const, icon: UsersIcon },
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
  const [refreshingStore, setRefreshingStore] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [showTopBtn, setShowTopBtn] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const gChordRef = useRef<number | null>(null);
  const currentHashRef = useRef(window.location.hash || "#/");
  const contextReturnHashRef = useRef<string | null>(null);
  const helpMenuRef = useRef<HTMLDetailsElement>(null);

  const routeKey =
    route.page === "entity"
      ? `entity:${route.iri}`
      : route.page === "compare"
        ? `compare:${route.a}:${route.b}`
        : route.page === "directory"
          ? `directory:${route.type ?? ""}`
        : route.page === "console"
          ? `console:${route.cq ?? ""}:${route.q ?? ""}`
          : route.page;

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
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShortcutsOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (isEditableTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        setPaletteOpen(false);
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (paletteOpen || shortcutsOpen || demoOpen) return;

      const lower = event.key.toLowerCase();
      if (gChordRef.current !== null) {
        window.clearTimeout(gChordRef.current);
        gChordRef.current = null;
        if (lower === "s") {
          event.preventDefault();
          window.location.hash = "#/";
          return;
        }
        if (lower === "o") {
          event.preventDefault();
          window.location.hash = "#/org";
          return;
        }
        if (lower === "c") {
          event.preventDefault();
          window.location.hash = "#/console";
          return;
        }
        if (lower === "q") {
          event.preventDefault();
          window.location.hash = "#/quality";
          return;
        }
      }

      if (lower === "g") {
        gChordRef.current = window.setTimeout(() => {
          gChordRef.current = null;
        }, 900);
        return;
      }

      if (lower === "t") {
        event.preventDefault();
        cycleTheme();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (gChordRef.current !== null) window.clearTimeout(gChordRef.current);
    };
  }, [cycleTheme, paletteOpen, shortcutsOpen, demoOpen]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setShowTopBtn(y > 280);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(maxScroll > 40 ? Math.min(1, Math.max(0, y / maxScroll)) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [routeKey]);

  useEffect(() => {
    applyTheme(theme);
    writeTheme(theme);
  }, [theme]);

  useEffect(() => {
    const update = () => {
      const nextHash = window.location.hash || "#/";
      const currentRoute = parseHash(currentHashRef.current);
      const nextRoute = parseHash(nextHash);

      if (nextRoute.page === "entity" || nextRoute.page === "compare") {
        if (nextRoute.page !== currentRoute.page) {
          contextReturnHashRef.current = currentHashRef.current;
        }
      } else {
        contextReturnHashRef.current = null;
      }

      currentHashRef.current = nextHash;
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    checkHealth(false);
  }, [route.page, checkHealth]);

  const statusLabel =
    storeStatus === "ok"
      ? "Oxigraph connected"
      : storeStatus === "unreachable"
        ? "Oxigraph offline"
        : "Checking store…";

  const isContextualRoute = route.page === "entity" || route.page === "compare";
  const contextReturnHref = contextReturnHashRef.current ?? "#/";
  const contextReturnRoute = parseHash(contextReturnHref);
  const contextReturnLabel =
    contextReturnRoute.page === "search"
      ? "Search"
      : contextReturnRoute.page === "directory"
        ? "Directory"
        : contextReturnRoute.page === "overview"
          ? "Graph overview"
          : contextReturnRoute.page === "org"
            ? "Org Chart"
            : contextReturnRoute.page === "entity"
              ? "Entity"
              : contextReturnRoute.page === "compare"
                ? "Compare Entities"
                : contextReturnRoute.page === "console"
                  ? "SPARQL Console"
                  : "Data Quality";

  const breadcrumbLeaf =
    route.page === "search"
      ? "Search"
      : route.page === "directory"
        ? "Directory"
        : route.page === "overview"
          ? "Graph overview"
          : route.page === "org"
            ? "Organisation Reporting Explorer"
            : route.page === "compare"
              ? "Compare Entities"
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
              <span className="control-label-full">Jump (Ctrl+K)</span>
              <span className="control-label-short">Jump</span>
            </button>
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
          </div>
        </div>
        {/* Event-driven route activity sweep */}
        <div key={routeKey} className="route-progress" aria-hidden="true" />
        {/* Event-driven scroll depth progress line */}
        {scrollProgress > 0 && (
          <div
            className="scroll-progress"
            style={{ transform: `scaleX(${scrollProgress})` }}
            aria-hidden="true"
          />
        )}
      </header>

      {/* Global Context Breadcrumb Strip */}
      <div className="context-strip">
        <div className="context-strip-inner">
          <span className="context-crumb">
            <a
              href={isContextualRoute ? contextReturnHref : "#/"}
              className="context-root"
              aria-label={isContextualRoute ? `Back to ${contextReturnLabel}` : undefined}
            >
              {isContextualRoute ? `← ${contextReturnLabel}` : "HR Graph"}
            </a>
            <span className="context-sep" aria-hidden="true">
              /
            </span>
            <span className="context-leaf mono">{breadcrumbLeaf}</span>
          </span>
          <div className="context-actions">
            <span className="context-shortcuts">
              <kbd>/</kbd> search · <kbd>Ctrl+K</kbd> jump · <kbd>t</kbd> theme
            </span>
            <details
              className="context-help"
              ref={helpMenuRef}
              onToggle={(event) => {
                const details = event.currentTarget;
                const menu = details.querySelector<HTMLElement>(".context-help-menu");
                if (!details.open || !menu) return;
                menu.style.left = "";
                menu.style.right = "0";
                if (menu.getBoundingClientRect().left < 8) {
                  menu.style.left = "0";
                  menu.style.right = "auto";
                }
              }}
            >
              <summary className="context-help-summary context-help-btn">Help</summary>
              <div className="context-help-menu">
                <button
                  type="button"
                  className="context-help-btn"
                  onClick={() => {
                    if (helpMenuRef.current) {
                      helpMenuRef.current.open = false;
                      helpMenuRef.current.querySelector<HTMLElement>("summary")?.focus();
                    }
                    setDemoOpen(true);
                  }}
                  title="Open 5-step presentation demo guide"
                >
                  Demo guide
                </button>
                <button
                  type="button"
                  className="context-help-btn"
                  onClick={() => {
                    if (helpMenuRef.current) {
                      helpMenuRef.current.open = false;
                      helpMenuRef.current.querySelector<HTMLElement>("summary")?.focus();
                    }
                    setShortcutsOpen(true);
                  }}
                  title="View all keyboard shortcuts (?)"
                >
                  <kbd>?</kbd> Keyboard shortcuts
                </button>
              </div>
            </details>
          </div>
        </div>
      </div>

      <main className="page-shell">
        <div key={routeKey} className="route-enter">
          <ErrorBoundary>
            {route.page === "entity" && <Entity iri={route.iri} />}
            {route.page === "org" && <OrgChart />}
            {route.page === "compare" && <Compare iriA={route.a} iriB={route.b} />}
            {route.page === "console" && (
              <Console initialQuery={route.cq} initialSparql={route.q} />
            )}
            {route.page === "quality" && <Quality />}
            {route.page === "directory" && <Directory initialType={route.type} />}
            {route.page === "overview" && <Overview />}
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
            <a href="#/">Search</a>
            <a href="#/directory">Directory</a>
            <a href="#/overview">Graph overview</a>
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
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <DemoWalkthrough open={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  );
}
