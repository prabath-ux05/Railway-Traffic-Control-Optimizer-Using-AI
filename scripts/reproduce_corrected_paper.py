"""
scripts/reproduce_corrected_paper.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Re-runs every experiment behind the corrected CICT 2026 camera-ready paper and checks each reported number.

The corrected paper compares CP-SAT with a *same-rules* FIFO baseline: the FIFO train order at every shared
resource, timed under the same running-time, dwell, headway and precedence constraints as CP-SAT, with every
disruption applied once (ScenarioComparison.use_same_rules_baseline). The original submission used the
FeasibleBaselineScheduler, which applied each late departure twice and a looser headway rule; its numbers are
still reproduced by scripts/reproduce_paper.py.

Usage:
    python scripts/reproduce_corrected_paper.py

Writes data/evaluation/corrected/corrected_paper_results.json and corrected_paper_report.md (never touches the
original stored results) and exits with status 1 if any check fails.
"""

import json
import os
import sys
import time
from typing import Any, Dict, List

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

import backend.app.main  # noqa: F401,E402  (import order: avoids a circular import between simulation and optimization)
from evaluation.comparative_analysis import ComparativeAnalyzer  # noqa: E402
from evaluation.consolidation import ConsolidatedResearchRunner  # noqa: E402
from optimization.scenarios import Scenario, ScenarioRunner  # noqa: E402

# Table II / Fig. 1 scenarios that are not part of the 45 stored experiments (definitions as in
# decision_support/what_if_comparison.py and scripts/reconstruct_paper_claims.py).
TABLE_II_SCENARIOS = [
    ("Nominal Operation", Scenario(scenario_id="SCEN_NOMINAL_STATE", name="Nominal", departure_delays={}, affected_service_ids=["SRV_12607_01", "SRV_12622_01"])),
    ("Peak Concurrency", Scenario(scenario_id="SCEN_PEAK_CONCURRENCY", name="Peak concurrency", departure_delays={"SRV_12607_01": 15.0, "SRV_22639_01": 10.0}, affected_service_ids=["SRV_12607_01", "SRV_22639_01", "SRV_12622_01"])),
    ("BBQ Speed Restriction", Scenario(scenario_id="SCEN_BBQ_TSR_CAUTION", name="BBQ TSR", track_speed_restrictions={"MAS_BBQ_THROAT_SEGMENT_DOWN": 8.0}, affected_service_ids=["SRV_12607_01", "SRV_12622_01"])),
    ("Perambur Dwell Disruption", Scenario(scenario_id="SCEN_INTERMEDIATE_DWELL_SPIKE", name="Perambur dwell", station_delays={"SRV_12622_01": {"PER": 12.0}}, affected_service_ids=["SRV_12622_01", "SRV_12675_01"])),
    ("Compound Disruption", Scenario(scenario_id="RECON_EXP_183_123", name="Compound disruption", affected_service_ids=["SRV_12607_01", "SRV_12609_01"], departure_delays={"SRV_12607_01": 20.0})),
]
# Table II rows taken from the 45 stored experiments.
TABLE_II_EXPERIMENTS = [
    ("Mild Speed Restriction", "EXP_31_3_07_TSR_MILD"),
    ("Severe Compound Disruption", "EXP_31_3_18_CMP_SEVERE"),
    ("Compound, 40 Services", "EXP_SCALE_40_COMPOUND"),
]

# Every number printed in the corrected paper that comes from a delay comparison.
EXPECTED_TABLE_II = {
    "Nominal Operation": (32.0, 32.0), "Peak Concurrency": (56.0, 56.0), "BBQ Speed Restriction": (34.0, 34.0),
    "Perambur Dwell Disruption": (46.0, 46.0), "Mild Speed Restriction": (185.0, 181.0), "Compound Disruption": (123.0, 123.0),
    "Severe Compound Disruption": (477.0, 477.0), "Compound, 40 Services": (2094.0, 2066.0),
}
EXPECTED_SEVERITY_DEP = {"EXP_31_3_01_DEP_MILD": 152.0, "EXP_31_3_02_DEP_MOD": 172.0, "EXP_31_3_03_DEP_SEVERE": 202.0}
EXPECTED_SCALE_SAVINGS = {
    ("compound", 4): 0.0, ("compound", 8): 0.0, ("compound", 12): 4.0, ("compound", 16): 4.0, ("compound", 20): 4.0,
    ("compound", 30): 16.0, ("compound", 40): 28.0,
    ("nominal", 4): 0.0, ("nominal", 8): 0.0, ("nominal", 12): 0.0, ("nominal", 16): 0.0, ("nominal", 20): 0.0,
    ("nominal", 30): 4.0, ("nominal", 40): 6.0,
}


def _close(a: float, b: float, tol: float = 0.005) -> bool:
    return a is not None and abs(a - b) <= tol


def run_corrected_reproduction(base_dir: str = REPO_ROOT, write: bool = True) -> Dict[str, Any]:
    t0 = time.time()
    checks: List[Dict[str, Any]] = []

    def check(cid: str, where: str, expected: Any, actual: Any, passed: bool) -> None:
        checks.append({"id": cid, "paper_location": where, "expected": expected, "actual": actual, "passed": bool(passed)})

    # 1. The 45 stored experiments (Abstract, Sections IV-B, IV-D, IV-E, IV-G).
    analysis = ComparativeAnalyzer(time_resolution=1, same_rules_baseline=True).run()
    records = {r.experiment_id: r for r in analysis.all_records}
    feasible = [r for r in analysis.all_records if r.is_feasible]
    mean_fifo = sum(r.fifo_total_delay_min for r in feasible) / len(feasible)
    mean_cpsat = sum(r.cpsat_total_delay_min for r in feasible) / len(feasible)
    savings = [r.delay_savings_min for r in feasible]
    pcts = [r.delay_savings_pct for r in feasible]
    signs = (sum(s < -1e-6 for s in savings), sum(abs(s) <= 1e-6 for s in savings), sum(s > 1e-6 for s in savings))

    check("FEASIBLE_COUNT", "Abstract; Sec. IV-D", "44 of 45", f"{len(feasible)} of {len(analysis.all_records)}", len(feasible) == 44 and len(analysis.all_records) == 45)
    check("MEAN_FIFO", "Table II (Overall Feasible); Sec. IV-D", 316.07, round(mean_fifo, 2), _close(mean_fifo, 316.07))
    check("MEAN_CPSAT", "Table II (Overall Feasible); Sec. IV-D", 314.39, round(mean_cpsat, 2), _close(mean_cpsat, 314.39))
    check("MEAN_SAVING", "Abstract; Table II; Sec. IV-D; Conclusion", 1.68, round(mean_fifo - mean_cpsat, 2), _close(mean_fifo - mean_cpsat, 1.68))
    check("MEAN_SAVING_PCT", "Table II (Overall Feasible); Sec. IV-D", 0.5, round((mean_fifo - mean_cpsat) / mean_fifo * 100, 1), _close((mean_fifo - mean_cpsat) / mean_fifo * 100, 0.5, 0.05))
    check("MAX_SAVING", "Abstract; Sec. IV-D; Conclusion", 28.0, max(savings), _close(max(savings), 28.0))
    check("MAX_SAVING_PCT", "Abstract; Sec. IV-D; Conclusion", 2.16, round(max(pcts), 2), _close(max(pcts), 2.16))
    check("SIGN_SPLIT", "Abstract; Sec. IV-D", "0 worse / 35 equal / 9 better", f"{signs[0]} worse / {signs[1]} equal / {signs[2]} better", signs == (0, 35, 9))
    peak = [r.peak_delay_savings_min for r in feasible]
    check("PEAK_DELAY", "Sec. IV-G", "0.0 in every feasible experiment", f"max |change| {max(abs(p) for p in peak):.2f}", max(abs(p) for p in peak) <= 1e-6)
    for eid, delay in EXPECTED_SEVERITY_DEP.items():
        r = records[eid]
        check(f"SEVERITY_{eid}", "Sec. IV-B", f"{delay} -> {delay} (0%)", f"{r.fifo_total_delay_min} -> {r.cpsat_total_delay_min}", _close(r.fifo_total_delay_min, delay) and _close(r.cpsat_total_delay_min, delay))
    for (mode, load), saving in EXPECTED_SCALE_SAVINGS.items():
        r = records[f"EXP_SCALE_{load:02d}_{mode.upper()}"]
        check(f"SCALE_{mode.upper()}_{load:02d}", "Sec. IV-E", saving, r.delay_savings_min, _close(r.delay_savings_min, saving))

    # 2. Table II and Fig. 1.
    runner = ScenarioRunner(same_rules_baseline=True)
    table: List[Dict[str, Any]] = []
    for label, scen in TABLE_II_SCENARIOS:
        c = runner.run_scenario(scen)
        table.append({"scenario": label, "source": scen.scenario_id, "fifo": c.baseline_total_delay, "cpsat": c.optimized_total_delay})
    for label, eid in TABLE_II_EXPERIMENTS:
        r = records[eid]
        table.append({"scenario": label, "source": eid, "fifo": r.fifo_total_delay_min, "cpsat": r.cpsat_total_delay_min})
    for row in table:
        row["change"] = row["fifo"] - row["cpsat"]
        row["reduction_pct"] = row["change"] / row["fifo"] * 100 if row["fifo"] else 0.0
        exp_f, exp_c = EXPECTED_TABLE_II[row["scenario"]]
        check(f"TABLE_II_{row['source']}", "Table II; Fig. 1", f"{exp_f} -> {exp_c}", f"{row['fifo']} -> {row['cpsat']}", _close(row["fifo"], exp_f) and _close(row["cpsat"], exp_c))

    # 3. The 6 core experiments (Sec. IV-F).
    core_cases = [c.to_dict() for c in ConsolidatedResearchRunner(same_rules_baseline=True).run().core_results]
    core_mean_pct = sum(c["delay"]["delay_savings_percent"] for c in core_cases) / len(core_cases)
    worst = next(c for c in core_cases if c["identity"]["case_id"] == "EXP_06_SEVERE_COMPOUND")["delay"]
    check("CORE_MEAN_PCT", "Sec. IV-F", 3.1, round(core_mean_pct, 2), _close(core_mean_pct, 3.1, 0.05))
    check("CORE_SEVERE_COMPOUND", "Sec. IV-F", "272 -> 240 (11.8%)", f"{worst['feasible_baseline_total_delay_min']} -> {worst['optimized_total_delay_min']} ({worst['delay_savings_percent']:.1f}%)",
          _close(worst["feasible_baseline_total_delay_min"], 272.0) and _close(worst["optimized_total_delay_min"], 240.0))

    result = {
        "description": "Corrected CICT 2026 results: CP-SAT vs the same-rules FIFO-order baseline",
        "passed": all(c["passed"] for c in checks),
        "checks_passed": sum(c["passed"] for c in checks),
        "checks_total": len(checks),
        "runtime_seconds": round(time.time() - t0, 1),
        "checks": checks,
        "table_ii": table,
        "core_benchmark": [{"case_id": c["identity"]["case_id"], **c["delay"]} for c in core_cases],
        "experiments": [r.to_dict() for r in analysis.all_records],
    }
    if write:
        out_dir = os.path.join(base_dir, "data", "evaluation", "corrected")
        os.makedirs(out_dir, exist_ok=True)
        with open(os.path.join(out_dir, "corrected_paper_results.json"), "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)
        with open(os.path.join(out_dir, "corrected_paper_report.md"), "w", encoding="utf-8") as f:
            f.write("# Corrected CICT 2026 Results (same-rules FIFO baseline)\n\n")
            f.write(f"**{result['checks_passed']} of {result['checks_total']} checks passed.** Regenerate with `python scripts/reproduce_corrected_paper.py`.\n\n")
            f.write("## Table II\n\n| Scenario | FIFO | CP-SAT | Change | Reduction | Source |\n|---|---:|---:|---:|---:|---|\n")
            for row in table:
                f.write(f"| {row['scenario']} | {row['fifo']:.1f} | {row['cpsat']:.1f} | {row['change']:.1f} | {row['reduction_pct']:.1f}% | `{row['source']}` |\n")
            f.write(f"| **Overall Feasible** | **{mean_fifo:.2f}** | **{mean_cpsat:.2f}** | **{mean_fifo - mean_cpsat:.2f}** | **{(mean_fifo - mean_cpsat) / mean_fifo * 100:.1f}%** | 44 feasible experiments |\n\n")
            f.write("## Checks\n\n| Check | Paper location | Expected | Actual | Result |\n|---|---|---|---|:---:|\n")
            for c in checks:
                f.write(f"| `{c['id']}` | {c['paper_location']} | {c['expected']} | {c['actual']} | {'PASS' if c['passed'] else 'FAIL'} |\n")
    return result


if __name__ == "__main__":
    res = run_corrected_reproduction()
    for c in res["checks"]:
        print(f"[{'PASS' if c['passed'] else 'FAIL'}] {c['id']:<32} expected {c['expected']}  actual {c['actual']}")
    print(f"\n{res['checks_passed']}/{res['checks_total']} checks passed in {res['runtime_seconds']} s")
    sys.exit(0 if res["passed"] else 1)
