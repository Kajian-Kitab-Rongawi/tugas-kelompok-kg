"""The FastAPI application: routes, store wiring, and the static UI mount.

Spec: specs/SPEC-web-app.md. Routes live under ``/api``; the built React app is
mounted last at ``/`` so it can never shadow an API route.
"""

import time
from collections.abc import Callable
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from webapp import catalogue, entity
from webapp.graph import (
    StoreClient,
    StoreHTTPError,
    StoreResponseError,
    StoreTimeout,
    StoreUnreachable,
)
from webapp.models import (
    EntityResponse,
    HealthResponse,
    NeighbourhoodResponse,
    QueriesResponse,
    QueryResult,
    QualityReport,
    SearchResponse,
)
from validation import validate_graph

STATIC_DIR = Path(__file__).resolve().parent / "static"

STORE_ERRORS = (StoreUnreachable, StoreTimeout, StoreHTTPError, StoreResponseError)
QUALITY_CACHE_TTL_SECONDS = 60.0


def create_app(
    client: StoreClient | None = None,
    static_dir: Path | None = None,
    *,
    quality_ttl: float = QUALITY_CACHE_TTL_SECONDS,
    clock: Callable[[], float] = time.monotonic,
) -> FastAPI:
    """Build the application. Tests pass a fake client and a temporary static directory."""
    store = client or StoreClient()
    quality_cache: dict[bool, tuple[float, QualityReport]] = {}
    app = FastAPI(
        title="Enterprise HR Knowledge Graph",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    @app.exception_handler(StoreUnreachable)
    def _unreachable(request: Request, exc: StoreUnreachable) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": f"{exc}. Start it with 'docker compose up -d'."},
        )

    @app.exception_handler(StoreTimeout)
    def _timeout(request: Request, exc: StoreTimeout) -> JSONResponse:
        return JSONResponse(status_code=504, content={"detail": str(exc)})

    @app.exception_handler(StoreHTTPError)
    def _store_error(request: Request, exc: StoreHTTPError) -> JSONResponse:
        return JSONResponse(status_code=502, content={"detail": exc.body, "storeStatus": exc.status})

    @app.exception_handler(StoreResponseError)
    def _bad_response(request: Request, exc: StoreResponseError) -> JSONResponse:
        return JSONResponse(status_code=502, content={"detail": str(exc)})

    @app.get("/api/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        """Report whether the API is up and whether the store answers."""
        try:
            store.select("ASK { ?s ?p ?o }")
        except STORE_ERRORS:
            return {"status": "ok", "store": "unreachable"}
        return {"status": "ok", "store": "ok"}

    @app.get("/api/search", response_model=SearchResponse)
    def api_search(q: str = "", limit: int = entity.DEFAULT_LIMIT) -> SearchResponse:
        """Find entities by label."""
        return entity.search(store, q, limit)

    @app.get("/api/entity", response_model=EntityResponse)
    def api_entity(iri: str) -> EntityResponse:
        """Everything the entity page shows for one node."""
        try:
            return entity.entity_detail(store, iri)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except entity.EntityNotFound as exc:
            raise HTTPException(status_code=404, detail=f"unknown entity: {exc}") from exc

    @app.get("/api/neighbourhood", response_model=NeighbourhoodResponse)
    def api_neighbourhood(iri: str) -> NeighbourhoodResponse:
        """Depth-1 nodes and edges around one entity."""
        try:
            return entity.neighbourhood(store, iri)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except entity.EntityNotFound as exc:
            raise HTTPException(status_code=404, detail=f"unknown entity: {exc}") from exc

    @app.get("/api/queries", response_model=QueriesResponse)
    def api_queries() -> QueriesResponse:
        """The saved queries and their parameter metadata."""
        return catalogue.describe()

    @app.get("/api/cq/{name}", response_model=QueryResult)
    def api_cq(name: str, request: Request) -> QueryResult:
        """Bind and run one saved query."""
        try:
            return catalogue.run(store, name, dict(request.query_params))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/query", response_model=QueryResult)
    def api_query(payload: dict = Body(...)) -> QueryResult:
        """Run a read-only ad-hoc query and classify the store's answer."""
        query = payload.get("query")
        if not isinstance(query, str) or not query.strip():
            raise HTTPException(status_code=400, detail='body must be {"query": "..."}')
        if catalogue.looks_like_update(query):
            raise HTTPException(
                status_code=400,
                detail="this console is read-only; only SELECT, ASK, and CONSTRUCT are accepted",
            )
        return catalogue.execute(store, query)

    @app.get("/api/quality", response_model=QualityReport)
    def api_quality(demo: bool = False) -> QualityReport:
        """The SHACL report for the store's default graph, cached for 60 s per demo flag."""
        now = clock()
        cached = quality_cache.get(demo)
        if cached is not None and now - cached[0] < quality_ttl:
            return cached[1]
        report = validate_graph(store.fetch_graph(), demo=demo)
        quality_cache[demo] = (clock(), report)
        return report

    static = static_dir or STATIC_DIR
    if (static / "index.html").is_file():
        app.mount("/", StaticFiles(directory=static, html=True), name="ui")

    return app


app = create_app()
