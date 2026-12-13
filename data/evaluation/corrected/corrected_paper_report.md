# Corrected CICT 2026 Results (same-rules FIFO baseline)

**36 of 36 checks passed.** Regenerate with `python scripts/reproduce_corrected_paper.py`.

## Table II

| Scenario | FIFO | CP-SAT | Change | Reduction | Source |
|---|---:|---:|---:|---:|---|
| Nominal Operation | 32.0 | 32.0 | 0.0 | 0.0% | `SCEN_NOMINAL_STATE` |
| Peak Concurrency | 56.0 | 56.0 | 0.0 | 0.0% | `SCEN_PEAK_CONCURRENCY` |
| BBQ Speed Restriction | 34.0 | 34.0 | 0.0 | 0.0% | `SCEN_BBQ_TSR_CAUTION` |
| Perambur Dwell Disruption | 46.0 | 46.0 | 0.0 | 0.0% | `SCEN_INTERMEDIATE_DWELL_SPIKE` |
| Compound Disruption | 123.0 | 123.0 | 0.0 | 0.0% | `RECON_EXP_183_123` |
| Mild Speed Restriction | 185.0 | 181.0 | 4.0 | 2.2% | `EXP_31_3_07_TSR_MILD` |
| Severe Compound Disruption | 477.0 | 477.0 | 0.0 | 0.0% | `EXP_31_3_18_CMP_SEVERE` |
| Compound, 40 Services | 2094.0 | 2066.0 | 28.0 | 1.3% | `EXP_SCALE_40_COMPOUND` |
| **Overall Feasible** | **316.07** | **314.39** | **1.68** | **0.5%** | 44 feasible experiments |

## Checks

| Check | Paper location | Expected | Actual | Result |
|---|---|---|---|:---:|
| `FEASIBLE_COUNT` | Abstract; Sec. IV-D | 44 of 45 | 44 of 45 | PASS |
| `MEAN_FIFO` | Table II (Overall Feasible); Sec. IV-D | 316.07 | 316.07 | PASS |
| `MEAN_CPSAT` | Table II (Overall Feasible); Sec. IV-D | 314.39 | 314.39 | PASS |
| `MEAN_SAVING` | Abstract; Table II; Sec. IV-D; Conclusion | 1.68 | 1.68 | PASS |
| `MEAN_SAVING_PCT` | Table II (Overall Feasible); Sec. IV-D | 0.5 | 0.5 | PASS |
| `MAX_SAVING` | Abstract; Sec. IV-D; Conclusion | 28.0 | 28.0 | PASS |
| `MAX_SAVING_PCT` | Abstract; Sec. IV-D; Conclusion | 2.16 | 2.16 | PASS |
| `SIGN_SPLIT` | Abstract; Sec. IV-D | 0 worse / 35 equal / 9 better | 0 worse / 35 equal / 9 better | PASS |
| `PEAK_DELAY` | Sec. IV-G | 0.0 in every feasible experiment | max |change| 0.00 | PASS |
| `SEVERITY_EXP_31_3_01_DEP_MILD` | Sec. IV-B | 152.0 -> 152.0 (0%) | 152.0 -> 152.0 | PASS |
| `SEVERITY_EXP_31_3_02_DEP_MOD` | Sec. IV-B | 172.0 -> 172.0 (0%) | 172.0 -> 172.0 | PASS |
| `SEVERITY_EXP_31_3_03_DEP_SEVERE` | Sec. IV-B | 202.0 -> 202.0 (0%) | 202.0 -> 202.0 | PASS |
| `SCALE_COMPOUND_04` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_COMPOUND_08` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_COMPOUND_12` | Sec. IV-E | 4.0 | 4.0 | PASS |
| `SCALE_COMPOUND_16` | Sec. IV-E | 4.0 | 4.0 | PASS |
| `SCALE_COMPOUND_20` | Sec. IV-E | 4.0 | 4.0 | PASS |
| `SCALE_COMPOUND_30` | Sec. IV-E | 16.0 | 16.0 | PASS |
| `SCALE_COMPOUND_40` | Sec. IV-E | 28.0 | 28.0 | PASS |
| `SCALE_NOMINAL_04` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_NOMINAL_08` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_NOMINAL_12` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_NOMINAL_16` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_NOMINAL_20` | Sec. IV-E | 0.0 | 0.0 | PASS |
| `SCALE_NOMINAL_30` | Sec. IV-E | 4.0 | 4.0 | PASS |
| `SCALE_NOMINAL_40` | Sec. IV-E | 6.0 | 6.0 | PASS |
| `TABLE_II_SCEN_NOMINAL_STATE` | Table II; Fig. 1 | 32.0 -> 32.0 | 32.0 -> 32.0 | PASS |
| `TABLE_II_SCEN_PEAK_CONCURRENCY` | Table II; Fig. 1 | 56.0 -> 56.0 | 56.0 -> 56.0 | PASS |
| `TABLE_II_SCEN_BBQ_TSR_CAUTION` | Table II; Fig. 1 | 34.0 -> 34.0 | 34.0 -> 34.0 | PASS |
| `TABLE_II_SCEN_INTERMEDIATE_DWELL_SPIKE` | Table II; Fig. 1 | 46.0 -> 46.0 | 46.0 -> 46.0 | PASS |
| `TABLE_II_RECON_EXP_183_123` | Table II; Fig. 1 | 123.0 -> 123.0 | 123.0 -> 123.0 | PASS |
| `TABLE_II_EXP_31_3_07_TSR_MILD` | Table II; Fig. 1 | 185.0 -> 181.0 | 185.0 -> 181.0 | PASS |
| `TABLE_II_EXP_31_3_18_CMP_SEVERE` | Table II; Fig. 1 | 477.0 -> 477.0 | 477.0 -> 477.0 | PASS |
| `TABLE_II_EXP_SCALE_40_COMPOUND` | Table II; Fig. 1 | 2094.0 -> 2066.0 | 2094.0 -> 2066.0 | PASS |
| `CORE_MEAN_PCT` | Sec. IV-F | 3.1 | 3.1 | PASS |
| `CORE_SEVERE_COMPOUND` | Sec. IV-F | 272 -> 240 (11.8%) | 272.0 -> 240.0 (11.8%) | PASS |
