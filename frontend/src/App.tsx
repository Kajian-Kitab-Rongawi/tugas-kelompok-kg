import { useEffect, useState } from "react";
import { health } from "./api";
import { CommandPalette } from "./components/CommandPalette";
import { Console } from "./pages/Console";
import { Entity } from "./pages/Entity";
import { Quality } from "./pages/Quality";
import { Search } from "./pages/Search";
import { applyTheme, readTheme, writeTheme, type ThemeMode } from "./storage";

type Route =
  | { page: "search" }
  | { page: "entity"; iri: string }
  | { page: "console" }
  | { page: "quality" };

type StoreStatus = "checking" | "ok" | "unreachable";

function parseHash(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  if (path === "/entity") {
    return { page: "entity", iri: new URLSearchParams(query ?? "").get("iri") ?? "" };
  }
  if (path === "/console") {
    return { page: "console" };
  }
  if (path === "/quality") {
    return { page: "quality" };
  }
  return { page: "search" };
}

const NAV: { href: string; label: string; page: Route["page"] }[] = [
  { href: "#/", label: "Search", page: "search" },
  { href: "#/console", label: "SPARQL Console", page: "console" },
  { href: "#/quality", label: "Data Quality", page: "quality" },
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
    applyTheme(theme);
    writeTheme(theme);
  }, [theme]);

  useEffect(() => {
    const update = () => setRoute(parseHash(window.location.hash));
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
      return THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    });
  }

  const statusLabel =
    storeStatus === "ok"
      ? "Oxigraph connected"
      : storeStatus === "unreachable"
        ? "Oxigraph offline"
        : "Checking store…";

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
              {NAV.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="nav-link"
                  aria-current={route.page === item.page ? "page" : undefined}
                >
                  {item.label}
                </a>
              ))}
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
              className={`store-pill store-pill-${storeStatus}`}
              title="Local Oxigraph triple store status"
            >
              <span className="store-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>
      </header>
      <main className="page-shell">
        {route.page === "entity" && <Entity iri={route.iri} />}
        {route.page === "console" && <Console />}
        {route.page === "quality" && <Quality />}
        {route.page === "search" && <Search />}
      </main>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
