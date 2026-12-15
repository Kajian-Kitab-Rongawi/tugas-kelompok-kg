"""The OpenAPI document carries concrete response schemas for the frontend contract."""

EXPECTED_SCHEMAS = {
    "HealthResponse": {"status", "store"},
    "SearchResponse": {"results", "truncated"},
    "EntityResponse": {
        "iri",
        "label",
        "types",
        "wikidataId",
        "belongsTo",
        "employments",
        "skills",
        "projects",
        "manager",
        "reports",
        "reportingChain",
    },
    "Employment": {
        "iri",
        "company",
        "jobTitle",
        "startDate",
        "endDate",
        "isManagerial",
        "position",
    },
    "NeighbourhoodResponse": {"nodes", "edges", "truncated"},
    "QueriesResponse": {"queries"},
    "QualityReport": {"conforms", "violationCount", "warningCount", "results"},
    "QualityResult": {
        "shape",
        "severity",
        "focusNode",
        "focusLabel",
        "path",
        "value",
        "message",
    },
}

ROUTE_MODELS = {
    ("get", "/api/health"): "HealthResponse",
    ("get", "/api/search"): "SearchResponse",
    ("get", "/api/entity"): "EntityResponse",
    ("get", "/api/neighbourhood"): "NeighbourhoodResponse",
    ("get", "/api/queries"): "QueriesResponse",
    ("get", "/api/quality"): "QualityReport",
}


def _schema(spec, method, path):
    return spec["paths"][path][method]["responses"]["200"]["content"]["application/json"][
        "schema"
    ]


def _resolve(spec, schema):
    if "$ref" in schema:
        return spec["components"]["schemas"][schema["$ref"].rsplit("/", 1)[-1]]
    return schema


def _variants(spec, schema):
    resolved = _resolve(spec, schema)
    raw = resolved.get("anyOf") or resolved.get("oneOf") or [resolved]
    return [_resolve(spec, item) for item in raw]


def test_openapi_exposes_concrete_response_models(client):
    spec = client.get("/api/openapi.json").json()
    schemas = spec["components"]["schemas"]

    for name, properties in EXPECTED_SCHEMAS.items():
        assert name in schemas, name
        assert set(schemas[name].get("properties", {})) == properties, name


def test_routes_reference_the_response_models(client):
    spec = client.get("/api/openapi.json").json()

    for (method, path), model in ROUTE_MODELS.items():
        assert _schema(spec, method, path).get("$ref") == f"#/components/schemas/{model}"


def test_query_routes_expose_all_three_result_variants(client):
    spec = client.get("/api/openapi.json").json()
    expected = [
        {"kind", "columns", "rows"},
        {"kind", "value"},
        {"kind", "contentType", "data"},
    ]

    for method, path in (("get", "/api/cq/{name}"), ("post", "/api/query")):
        variants = _variants(spec, _schema(spec, method, path))
        assert [set(variant.get("properties", {})) for variant in variants] == expected
