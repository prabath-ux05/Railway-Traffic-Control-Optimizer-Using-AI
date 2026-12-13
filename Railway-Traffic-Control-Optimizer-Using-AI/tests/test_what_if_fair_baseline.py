"""What-If uses the same-rules FIFO baseline (corrected CICT 2026 paper) when fair_comparison is set."""

from fastapi.testclient import TestClient

from backend.app.main import app

client = TestClient(app)

BODY = {"service_ids": ["SRV_12607_01", "SRV_12675_01"], "departure_delays": {"SRV_12607_01": 15}}


def _post(fair):
    r = client.post("/api/v1/what-if", json={**BODY, **({"fair_comparison": True} if fair else {})})
    assert r.status_code == 200, r.text
    return r.json()


def test_default_keeps_original_baseline():
    d = _post(False)
    assert d["baseline_kind"] == "FIFO"
    assert d["total_baseline_delay_minutes"] == 147.0


def test_fair_comparison_matches_optimize_endpoint():
    d = _post(True)
    assert d["baseline_kind"] == "SAME_RULES_FIFO_ORDER"
    o = client.post("/api/v1/optimize", json={**BODY, "fair_comparison": True}).json()
    assert d["total_baseline_delay_minutes"] == o["feasible_baseline_delay_minutes"]
    assert d["total_optimized_delay_minutes"] == o["optimized_total_delay_minutes"]
    assert d["baseline_comparison"]["feasible_baseline_delay_minutes"] == d["total_baseline_delay_minutes"]
    # CP-SAT is never worse than the same-rules FIFO order.
    assert d["net_delay_savings_minutes"] >= 0


def test_fair_comparison_infeasible_block_still_reported():
    r = client.post(
        "/api/v1/what-if",
        json={"service_ids": BODY["service_ids"], "blocked_sections": ["MAS_BBQ_THROAT_SEGMENT_DOWN", "BBQ_MAS_THROAT_SEGMENT_UP"], "fair_comparison": True},
    )
    assert r.status_code == 200
    assert r.json()["solver_status"] == "INFEASIBLE"


def test_dashboard_what_if_page_requests_fair_comparison():
    import os
    page = os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "app", "(app)", "what-if", "page.tsx")
    assert "fair_comparison: true" in open(page, encoding="utf-8").read()
