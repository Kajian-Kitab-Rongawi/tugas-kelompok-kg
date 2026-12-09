import { useEffect, useState } from "react";
import { Entity } from "./pages/Entity";
import { Search } from "./pages/Search";

type Route = { page: "search" } | { page: "entity"; iri: string };

function parseHash(hash: string): Route {
  const [path, query] = hash.replace(/^#/, "").split("?");
  if (path === "/entity") {
    return { page: "entity", iri: new URLSearchParams(query ?? "").get("iri") ?? "" };
  }
  return { page: "search" };
}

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
          <a href="#/">Search</a>
        </nav>
      </header>
      <main>{route.page === "entity" ? <Entity iri={route.iri} /> : <Search />}</main>
    </>
  );
}
