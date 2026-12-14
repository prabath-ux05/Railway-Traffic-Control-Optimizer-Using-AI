"""
scripts/show_results.py
~~~~~~~~~~~~~~~~~~~~~~~
Prints every result of the project in the terminal, for a demo or a review:

  1. All 45 experiments: FIFO delay, CP-SAT delay, saving, solver status, solve time, conflicts.
  2. Summary: feasible count, mean delays and saving, better/equal/worse split, conflicts resolved,
     solver time, 95% confidence interval and Wilcoxon signed-rank test.
  3. Paper Table II (8 scenarios).
  4. A worked example: the mild speed restriction at Basin Bridge, train by train.

Usage (from the project root, with the virtual environment active):
    python scripts/show_results.py            # re-runs every experiment now (about 1-3 minutes)
    python scripts/show_results.py --stored   # instant: reads the results saved by reproduce_corrected_paper.py

Read-only: it never changes the datasets or any stored result file.
"""

import argparse
import itertools
import json
import math
import os
import sys
import time

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

STORED = os.path.join(REPO_ROOT, "data", "evaluation", "corrected", "corrected_paper_results.json")
LINE = "=" * 118


def hhmm(minutes):
    m = int(round(minutes)) % 1440
    return f"{m // 60:02d}:{m % 60:02d}"


def fmt(v, digits=1):
    return "-" if v is None else f"{v:.{digits}f}"


def wilcoxon_two_sided(diffs):
    """Exact two-sided Wilcoxon signed-rank p-value (zeros dropped, average ranks for ties)."""
    d = [x for x in diffs if abs(x) > 1e-9]
    n = len(d)
    if n == 0:
        return n, 1.0
    order = sorted(range(n), key=lambda i: abs(d[i]))
    ranks = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and abs(abs(d[order[j + 1]]) - abs(d[order[i]])) < 1e-9:
            j += 1
        for k in range(i, j + 1):
            ranks[order[k]] = (i + j) / 2 + 1
        i = j + 1
    w_plus = sum(r for r, x in zip(ranks, d) if x > 0)
    total = sum(ranks)
    w = min(w_plus, total - w_plus)
    if n <= 20:
        count = sum(1 for signs in itertools.product((0, 1), repeat=n)
                    if sum(r for r, s in zip(ranks, signs) if s) <= w + 1e-9)
        return n, min(1.0, 2 * count / 2 ** n)
    mu, sd = total / 2, math.sqrt(n * (n + 1) * (2 * n + 1) / 24)
    z = (w - mu) / sd
    return n, min(1.0, math.erfc(abs(z) / math.sqrt(2)))


def t_crit_95(df):
    table = {40: 2.021, 43: 2.017, 44: 2.015, 50: 2.009, 60: 2.000}
    return table.get(df, 2.017 if df > 30 else 2.1)


def load_experiments(stored):
    if stored:
        with open(STORED, encoding="utf-8") as f:
            data = json.load(f)
        return data["experiments"], data.get("table_ii", [])
    import backend.app.main  # noqa: F401  (import order: avoids a circular import)
    from evaluation.comparative_analysis import ComparativeAnalyzer
    analysis = ComparativeAnalyzer(time_resolution=1, same_rules_baseline=True).run()
    return [r.to_dict() for r in analysis.all_records], None


def table_ii_live(records):
    import backend.app.main  # noqa: F401
    from optimization.scenarios import ScenarioRunner
    from scripts.reproduce_corrected_paper import TABLE_II_EXPERIMENTS, TABLE_II_SCENARIOS
    runner = ScenarioRunner(same_rules_baseline=True)
    rows = []
    for label, scen in TABLE_II_SCENARIOS:
        c = runner.run_scenario(scen)
        rows.append({"scenario": label, "fifo": c.baseline_total_delay, "cpsat": c.optimized_total_delay})
    by_id = {r["experiment_id"]: r for r in records}
    for label, eid in TABLE_II_EXPERIMENTS:
        r = by_id[eid]
        rows.append({"scenario": label, "fifo": r["fifo_total_delay_min"], "cpsat": r["cpsat_total_delay_min"]})
    return rows


def show_experiments(records):
    print(LINE)
    print("1. ALL 45 EXPERIMENTS  (delays in minutes; saving = FIFO - CP-SAT; same rules for both)")
    print(LINE)
    print(f"{'#':>2}  {'Experiment':<52} {'Trains':>6} {'FIFO':>7} {'CP-SAT':>7} {'Saving':>7} {'Status':>10} {'Time s':>7} {'Conflicts':>10}")
    print("-" * 118)
    for i, r in enumerate(records, 1):
        name = r["experiment_name"][:52]
        conf = f"{r.get('resolved_conflicts', 0)}/{r.get('initial_conflicts', 0)}"
        print(f"{i:>2}  {name:<52} {r.get('total_requested_services', ''):>6} {fmt(r['fifo_total_delay_min']):>7} "
              f"{fmt(r['cpsat_total_delay_min']):>7} {fmt(r['delay_savings_min']):>7} {r['solver_status']:>10} "
              f"{r.get('solve_time_seconds', 0):>7.3f} {conf:>10}")
    print("Conflicts column = resolved / detected before optimisation.")


def show_summary(records):
    feas = [r for r in records if r["is_feasible"]]
    sav = [r["delay_savings_min"] for r in feas]
    n = len(feas)
    mf = sum(r["fifo_total_delay_min"] for r in feas) / n
    mc = sum(r["cpsat_total_delay_min"] for r in feas) / n
    ms = sum(sav) / n
    sd = math.sqrt(sum((s - ms) ** 2 for s in sav) / (n - 1))
    half = t_crit_95(n - 1) * sd / math.sqrt(n)
    worse = sum(s < -1e-6 for s in sav)
    equal = sum(abs(s) <= 1e-6 for s in sav)
    better = sum(s > 1e-6 for s in sav)
    best = max(feas, key=lambda r: r["delay_savings_min"])
    best_pct = max(feas, key=lambda r: r["delay_savings_pct"] or 0)
    det = sum(r.get("initial_conflicts", 0) for r in feas)
    res = sum(r.get("resolved_conflicts", 0) for r in feas)
    left = sum(r.get("optimized_remaining_conflicts", 0) for r in feas)
    times = [r.get("solve_time_seconds", 0.0) for r in feas]
    tm = sum(times) / n
    tsd = math.sqrt(sum((t - tm) ** 2 for t in times) / (n - 1))
    nz, p = wilcoxon_two_sided(sav)
    infeasible = [r["experiment_name"] for r in records if not r["is_feasible"]]

    print()
    print(LINE)
    print("2. SUMMARY")
    print(LINE)
    print(f"Experiments solved (feasible)          : {n} of {len(records)}")
    for name in infeasible:
        print(f"  Infeasible (no safe order exists)    : {name}")
    print(f"Mean cumulative delay, FIFO -> CP-SAT  : {mf:.2f} -> {mc:.2f} min")
    print(f"Mean saving                            : {ms:.2f} min ({ms / mf * 100:.1f}%)")
    print(f"Largest saving                         : {best['delay_savings_min']:.1f} min  ({best['experiment_name']})")
    print(f"Largest relative saving                : {best_pct['delay_savings_pct']:.2f}%  ({best_pct['experiment_name']})")
    print(f"CP-SAT worse / equal / better than FIFO: {worse} / {equal} / {better}")
    print(f"Conflicts resolved                     : {res} of {det}  ({left} left after CP-SAT)")
    print(f"Solver time on this computer           : mean {tm:.3f} s (SD {tsd:.3f}), max {max(times):.3f} s")
    print(f"95% confidence interval, mean saving   : {ms - half:.2f} to {ms + half:.2f} min")
    print(f"Wilcoxon signed-rank test (two-sided)  : p = {p:.4f}  ({nz} non-zero differences)")
    print("Note: solver times depend on the computer; the paper's 0.138 s / 0.336 s were measured with 8 CP-SAT workers.")


def show_table_ii(rows):
    print()
    print(LINE)
    print("3. PAPER TABLE II")
    print(LINE)
    print(f"{'Scenario':<30} {'FIFO':>8} {'CP-SAT':>8} {'Saving':>8} {'Reduction':>10}")
    print("-" * 68)
    for r in rows:
        s = r["fifo"] - r["cpsat"]
        pct = s / r["fifo"] * 100 if r["fifo"] else 0.0
        print(f"{r['scenario']:<30} {r['fifo']:>8.1f} {r['cpsat']:>8.1f} {s:>8.1f} {pct:>9.1f}%")


def show_worked_example():
    import backend.app.main  # noqa: F401
    from evaluation.severity_framework import create_severity_suite
    from optimization.scenarios import ScenarioRunner

    cfg = next(c for c in create_severity_suite() if c.experiment_id == "EXP_31_3_07_TSR_MILD")
    runner = ScenarioRunner(time_limit_seconds=15.0, same_rules_baseline=True)
    t0 = time.time()
    c = runner.run_scenario(cfg.scenario, time_horizon=cfg.time_horizon)
    elapsed = time.time() - t0
    fifo, opt = c.baseline_result, c.optimized_result

    print()
    print(LINE)
    print("4. WORKED EXAMPLE: mild speed restriction on the MAS-BBQ throat (4 -> 8 min), 20 trains")
    print(LINE)
    changed = []
    for sid in sorted(opt.adjusted_timetables):
        a = {s.station_id: s for s in fifo.adjusted_timetables.get(sid, [])}
        b = {s.station_id: s for s in opt.adjusted_timetables[sid]}
        if any(a[k].adjusted_arrival != b[k].adjusted_arrival for k in b if k in a):
            changed.append(sid)
    print("Who uses Basin Bridge (BBQ) junction, and in what order:")
    for label, res in (("FIFO  ", fifo), ("CP-SAT", opt)):
        visits = sorted((s.adjusted_arrival, sid) for sid, tt in res.adjusted_timetables.items()
                        for s in tt if s.station_id == "BBQ" and 820 <= s.adjusted_arrival <= 870)
        print(f"  {label}: " + ",  ".join(f"{hhmm(t)} {sid.split('_')[1]}" for t, sid in visits))
    print("Trains whose times changed:")
    for sid in changed:
        svc = runner.network.services[sid]
        last_f = fifo.adjusted_timetables[sid][-1]
        last_o = opt.adjusted_timetables[sid][-1]
        due = last_f.original_arrival
        if due is None:
            continue
        df, do = max(0.0, last_f.adjusted_arrival - due), max(0.0, last_o.adjusted_arrival - due)
        print(f"  {sid.split('_')[1]} ({svc.priority_class}) to {last_f.station_id}, due {hhmm(due)}: "
              f"FIFO {hhmm(last_f.adjusted_arrival)} ({df:.0f} min late)  ->  CP-SAT {hhmm(last_o.adjusted_arrival)} ({do:.0f} min late)")
    print(f"Total delay, all 20 trains : FIFO {c.baseline_total_delay:.0f} min  ->  CP-SAT {c.optimized_total_delay:.0f} min")
    print(f"Weighted cost              : FIFO {fifo.cost_breakdown.total_cost:.1f}  ->  CP-SAT {opt.cost_breakdown.total_cost:.1f}")
    print(f"Solver status              : {c.optimization_status}  (solved in {elapsed:.2f} s, including the FIFO run)")


def main():
    ap = argparse.ArgumentParser(description="Print all project results in the terminal.")
    ap.add_argument("--stored", action="store_true", help="read saved results instead of re-running (instant)")
    args = ap.parse_args()

    t0 = time.time()
    print("Running all experiments now, please wait..." if not args.stored else f"Reading saved results from {STORED}")
    records, table = load_experiments(args.stored)
    show_experiments(records)
    show_summary(records)
    show_table_ii(table if args.stored else table_ii_live(records))
    show_worked_example()
    print(f"\nDone in {time.time() - t0:.1f} s.")


if __name__ == "__main__":
    main()
