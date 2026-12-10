import { useEffect, useState } from "react";
import { Console } from "./pages/Console";
import { Entity } from "./pages/Entity";
import { Quality } from "./pages/Quality";
import { Search } from "./pages/Search";

type Route =
  | { page: "search" }
  | { page: "entity"; iri: string }
  | { page: "console" }
  | { page: "quality" };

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
  { href: "#/console", label: "Console", page: "console" },
  { href: "#/quality", label: "Quality", page: "quality" },
];

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const update = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  return (
    <>
      <header>
        <h1>Enterprise HR Knowledge Graph</h1>
        <nav aria-label="Main">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={route.page === item.page ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {route.page === "entity" && <Entity iri={route.iri} />}
        {route.page === "console" && <Console />}
        {route.page === "quality" && <Quality />}
        {route.page === "search" && <Search />}
      </main>
    </>
  );
}
