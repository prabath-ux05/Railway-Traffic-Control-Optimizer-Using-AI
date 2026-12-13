"""
tests/test_corrected_paper.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Pins the corrected CICT 2026 camera-ready results and the verified station names.

1. Every number in the corrected paper is reproduced by scripts/reproduce_corrected_paper.py.
2. The same-rules baseline applies a late departure once (the original FIFO baseline applied it twice).
3. Station names and codes match Indian Railways (no "Poonamallee" on the West line; corrected codes in use).
"""

import json
import os
import re

import backend.app.main  # noqa: F401  (import order: avoids a circular import)
from optimization.scenarios import Scenario, ScenarioRunner
from scripts.reproduce_corrected_paper import run_corrected_reproduction

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_corrected_paper_numbers_reproduce():
    res = run_corrected_reproduction(write=False)
    failed = [c for c in res["checks"] if not c["passed"]]
    assert not failed, failed
    assert res["checks_total"] == 36


def test_same_rules_baseline_counts_a_late_departure_once():
    scen = Scenario(scenario_id="T_DEP20", name="dep +20", affected_service_ids=["SRV_12607_01", "SRV_12609_01"], departure_delays={"SRV_12607_01": 20.0})
    original = ScenarioRunner().run_scenario(scen)
    fair = ScenarioRunner(same_rules_baseline=True).run_scenario(scen)
    assert round(original.baseline_total_delay, 1) == 183.0  # original paper baseline (delay applied twice)
    assert round(fair.baseline_total_delay, 1) == 123.0      # same rules, delay applied once
    assert round(fair.optimized_total_delay, 1) == round(original.optimized_total_delay, 1) == 123.0
    assert fair.delay_savings_minutes >= 0


def _map_names():
    src = open(os.path.join(REPO, "frontend", "src", "lib", "glass", "topology.ts"), encoding="utf-8").read()
    return dict(re.findall(r'id:\s*"(\w+)",\s*name:\s*"([^"]+)"', src))


def test_station_names_match_indian_railways():
    names = _map_names()
    assert "Poonamallee" not in names.values()
    expected = {
        "PLMG": "Puliyamangalam", "MAF": "Manavur", "SPAM": "Senji Panambakkam", "TMVL": "Thirumullaivoyal",
        "PEW": "Perambur Loco Works", "PCW": "Perambur Carriage Works", "PZA": "Pazhavanthangal", "PV": "Pallavaram",
        "CMP": "Chromepet", "PRGL": "Perungalathur", "VDR": "Vandalur", "MCPT": "Chintadripet", "MCPK": "Chepauk",
        "MTCN": "Thiruvallikeni", "MTMY": "Thirumayilai", "PRGD": "Perungudi", "AIPP": "Athipattu Pudhunagar", "AIP": "Athipattu",
    }
    for code, name in expected.items():
        assert names.get(code) == name, (code, names.get(code))


def test_corrected_station_codes_in_data():
    routes = json.load(open(os.path.join(REPO, "data", "infrastructure", "routes.json"), encoding="utf-8"))
    nodes = {n for r in (routes if isinstance(routes, list) else routes["routes"]) for n in r["ordered_nodes"]}
    for code in ("TNP", "VOC", "AIPP", "AIP", "POTI", "VB", "PYV", "PLMG"):
        assert code in nodes, code
    for old in ("TNPM", "VOCN", "ATU", "POT", "VAM", "PJS", "MYND"):
        assert old not in nodes, old
    assert set(_map_names()) >= nodes
