"""The FastAPI application: routes, store wiring, and the static UI mount.

Spec: specs/SPEC-web-app.md. Routes live under ``/api``; the built React app is
mounted last at ``/`` so it can never shadow an API route.
"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from webapp.graph import StoreClient, StoreHTTPError, StoreTimeout, StoreUnreachable

STATIC_DIR = Path(__file__).resolve().parent / "static"

STORE_ERRORS = (StoreUnreachable, StoreTimeout, StoreHTTPError)


def create_app(client: StoreClient | None = None, static_dir: Path | None = None) -> FastAPI:
    """Build the application. Tests pass a fake client and a temporary static directory."""
    store = client or StoreClient()
    app = FastAPI(
        title="Enterprise HR Knowledge Graph",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    @app.get("/api/health")
    def health() -> dict:
        """Report whether the API is up and whether the store answers."""
        try:
            store.select("ASK { ?s ?p ?o }")
        except STORE_ERRORS:
            return {"status": "ok", "store": "unreachable"}
        return {"status": "ok", "store": "ok"}

    static = static_dir or STATIC_DIR
    if (static / "index.html").is_file():
        app.mount("/", StaticFiles(directory=static, html=True), name="ui")

    return app


app = create_app()
