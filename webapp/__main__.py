"""Serve the API and the built UI: ``python -m webapp``.

Binds 127.0.0.1 only; the store holds no authentication and must stay local.
"""

import uvicorn

HOST = "127.0.0.1"
PORT = 8000


def main() -> None:
    uvicorn.run("webapp.app:app", host=HOST, port=PORT)


if __name__ == "__main__":
    main()
