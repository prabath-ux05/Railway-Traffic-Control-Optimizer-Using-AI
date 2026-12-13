"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Cpu } from "lucide-react";
import { DeltaChip, EmptyState, ErrorState, Numeral, Panel, SectionHead, Segmented, Skeleton, Spinner, StatusChip, Switch } from "@/components/glass/ui";
import { sectionIndex, servicesInWindow, useLive, useNetwork } from "@/lib/glass/live";
import { Api, type FullOptimize, type Proposal } from "@/lib/glass/api";
import { orderChanges, proposalTrainChanges, type ExplainCtx, type TrainChange } from "@/lib/glass/explain";
import { LiveProposal } from "@/components/glass/LiveProposal";
import { CORRIDORS, corridorIdFromLabel } from "@/lib/glass/topology";
import { SHIFTS, cx, fmtNum, shiftForMinute, trainNumber, type ShiftId } from "@/lib/glass/format";
import type { TimetableAdjustmentSummary } from "@/lib/types";

const CHANGE_KIND: Record<string, { kind: "clear" | "caution" | "violet" | "info" | "muted"; label: string }> = {
  ON_TIME: { kind: "clear", label: "On time" },
  RESCHEDULED: { kind: "violet", label: "Rescheduled" },
  DELAY_RECOVERED: { kind: "clear", label: "Delay recovered" },
  PLATFORM_SWAP: { kind: "info", label: "Platform swap" },
  DELAYED: { kind: "caution", label: "Delayed" },
};

export default function OptimizerPage() {
  const { network } = useNetwork();
  const { state } = useLive();
  const [shiftId, setShiftId] = useState<ShiftId | null>(null);
  const [opt, setOpt] = useState<FullOptimize | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [trainFilter, setTrainFilter] = useState<string>("ALL");
  const [liveRequested, setLiveRequested] = useState(false);

  // From the Network page's "Ask CP-SAT for a proposal": open on the live proposal and generate it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("live") === "1") {
      setLiveRequested(true);
      window.setTimeout(() => document.getElementById("live-proposal")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    }
  }, []);

  const shift = SHIFTS.find((s) => s.id === shiftId) ?? (state ? shiftForMinute(state.start_minute) : SHIFTS[0]);
  const scope = useMemo(() => servicesInWindow(network, shift.start, shift.end), [network, shift.start, shift.end]);

  const solve = useCallback(async () => {
    if (!scope.length) return;
    setLoading(true);
    setError(null);
    const ids = scope.map((s) => s.id);
    const delays = Object.fromEntries(Object.entries(state?.departure_delays ?? {}).filter(([k]) => ids.includes(k)));
    try {
      // Fair comparison: FIFO order and CP-SAT solved under the same rules and scored the same way.
      setOpt(await Api.optimize({ service_ids: ids, departure_delays: delays, fair_comparison: true }));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "The optimiser didn't respond.");
    } finally {
      setLoading(false);
    }
  }, [scope, state?.departure_delays]);

  useEffect(() => {
    if (network && scope.length && !opt && !loading && !error) solve();
  }, [network, scope.length, opt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Order changes between the FIFO-order plan and the CP-SAT plan: the shift's real recommendations.
  const ctx: ExplainCtx = useMemo(() => ({ sections: sectionIndex(network), services: network?.services }), [network]);
  const plan = useMemo(() => {
    if (!opt?.solution_available) return null;
    const stops = (tt?: Record<string, TimetableAdjustmentSummary[]>) =>
      Object.fromEntries(
        Object.entries(tt ?? {}).map(([id, list]) => [
          id,
          list.map((a) => ({ station_id: a.station_id, stop_sequence: a.stop_sequence, adjusted_arrival: a.adjusted_arrival_str ?? null, adjusted_departure: a.adjusted_departure_str ?? null, delay_minutes: a.delay_minutes })),
        ]),
      );
    return {
      proposal_id: `SHIFT_${shift.id}`,
      created_at_sim_minute: shift.start,
      target_service_ids: Object.keys(opt.adjusted_timetables ?? {}),
      adjusted_timetables: stops(opt.adjusted_timetables),
      baseline_timetables: stops(opt.feasible_adjusted_timetables),
    } as unknown as Proposal;
  }, [opt, shift.id, shift.start]);
  const swaps = useMemo(() => (plan ? orderChanges(plan, ctx) : []), [plan, ctx]);
  const effects = useMemo(() => new Map<string, TrainChange>((plan ? proposalTrainChanges(plan, ctx, "with FIFO") : []).map((c) => [c.train.id, c])), [plan, ctx]);
  const fair = opt?.baseline_kind === "SAME_RULES_FIFO_ORDER";

  const rawSaving = opt ? opt.feasible_baseline_delay_minutes - opt.optimized_total_delay_minutes : null;
  const wF = opt?.fifo_weighted_objective ?? null;
  const wC = opt?.optimized_weighted_objective ?? null;
  const wSavingPct = wF && wC !== null && wC !== undefined ? ((wF - wC) / wF) * 100 : null;
  const corridorRows = (opt?.corridor_performance ?? []).filter((c) => !c.is_topology_only && c.service_count > 0);
  const maxCorr = Math.max(1, ...corridorRows.map((c) => Math.max(c.baseline_delay_minutes, c.optimized_delay_minutes)));
  const initialConflicts = corridorRows.reduce((a, c) => a + c.initial_conflicts, 0);
  const resolvedConflicts = corridorRows.reduce((a, c) => a + c.resolved_conflicts, 0);

  const rows = useMemo(() => {
    const tt = opt?.three_tier_timetable ?? [];
    return tt
      .filter((r) => r.published_arrival_str || r.published_departure_str || r.has_rescheduling_change)
      .filter((r) => (trainFilter === "ALL" ? true : r.service_id === trainFilter))
      .filter((r) => (onlyChanged ? r.has_rescheduling_change || (r.optimized_delay_minutes ?? 0) !== (r.feasible_delay_minutes ?? 0) : true));
  }, [opt, onlyChanged, trainFilter]);

  const trainsInResult = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of opt?.three_tier_timetable ?? []) if (!m.has(r.service_id)) m.set(r.service_id, `${trainNumber(r.train_id)} ${r.train_name ?? ""}`);
    return [...m.entries()];
  }, [opt]);

  return (
    <div className="flex flex-col gap-6">
      <SectionHead
        level={1}
        className="rise px-1"
        title="FIFO versus CP-SAT"
        description="Solve a shift with Google OR-Tools CP-SAT and compare it, train by train, with the first-in, first-out (FIFO) order. Both plans follow the same safety rules and are scored the same way, so CP-SAT is never worse: where no other order helps, it keeps FIFO's. Then decide on the live proposal."
        actions={
          <>
            <Segmented
              label="Shift"
              value={shift.id}
              onChange={(v) => {
                setShiftId(v);
                setOpt(null);
                setError(null);
              }}
              options={SHIFTS.map((s) => ({
                value: s.id,
                label: s.window,
                title: s.label,
              }))}
            />
            <button type="button" data-tour="run-optimizer" className="btn btn-primary" disabled={loading || !scope.length} onClick={solve}>
              {loading ? <Spinner /> : <Cpu className="h-4 w-4" aria-hidden />} Solve {scope.length || ""} services
            </button>
          </>
        }
      />

      {error ? <ErrorState message={error} onRetry={solve} /> : null}

      {/* Result slab */}
      <Panel className="overflow-hidden">
        <div className="grid divide-y divide-[var(--line)] md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-4">
          <div className="flex flex-col gap-3 p-6">
            <span className="label">Solver</span>
            {opt ? (
              <>
                <StatusChip kind={opt.solver_status === "OPTIMAL" ? "clear" : opt.solver_status === "FEASIBLE" ? "info" : "conflict"} className="self-start">
                  {opt.solver_status}
                </StatusChip>
                <Numeral value={fmtNum(opt.computation_time_seconds, 3)} unit="s" size="l" />
                <span className="text-[0.8125rem] text-fg-2">
                  {scope.length} services · {shift.window}
                </span>
              </>
            ) : (
              <Skeleton className="h-20 w-32" />
            )}
          </div>
          <div className="flex flex-col gap-3 p-6">
            <span className="label">Total delay, unweighted</span>
            {opt ? (
              <>
                <div className="flex items-end gap-5">
                  <div>
                    <span className="block text-[0.75rem] text-[#dcae84]">FIFO</span>
                    <Numeral value={fmtNum(opt.feasible_baseline_delay_minutes, 1)} unit="min" size="m" tone="bronze" />
                  </div>
                  <div>
                    <span className="block text-[0.75rem] text-[#b3a2ff]">CP-SAT</span>
                    <Numeral value={fmtNum(opt.optimized_total_delay_minutes, 1)} unit="min" size="m" tone="violet" />
                  </div>
                </div>
                <DeltaChip value={-(rawSaving ?? 0)} unit=" min" good={(rawSaving ?? 0) >= 0} digits={1} title="CP-SAT minus FIFO" />
              </>
            ) : (
              <Skeleton className="h-20 w-40" />
            )}
          </div>
          <div className="flex flex-col gap-3 p-6">
            <span className="label" title="The score CP-SAT minimises: each train's lateness weighted by its priority">Priority-weighted score</span>
            {opt && wF !== null ? (
              <>
                <div className="flex items-end gap-5">
                  <div>
                    <span className="block text-[0.75rem] text-[#dcae84]">FIFO</span>
                    <Numeral value={fmtNum(wF)} size="m" tone="bronze" />
                  </div>
                  <div>
                    <span className="block text-[0.75rem] text-[#b3a2ff]">CP-SAT</span>
                    <Numeral value={fmtNum(wC)} size="m" tone="violet" />
                  </div>
                </div>
                <DeltaChip value={wSavingPct === null ? null : -wSavingPct} unit="%" good={(wSavingPct ?? 0) >= 0} digits={1} title="Change in the weighted objective" />
              </>
            ) : opt ? (
              <p className="text-[0.8125rem] text-fg-2">Not reported for this run.</p>
            ) : (
              <Skeleton className="h-20 w-40" />
            )}
          </div>
          <div className="flex flex-col gap-3 p-6">
            <span className="label">Conflicts resolved</span>
            {opt ? (
              <>
                <Numeral value={resolvedConflicts} unit={`/${initialConflicts}`} size="l" tone={resolvedConflicts === initialConflicts ? "clear" : "caution"} />
                <span className="text-[0.8125rem] text-fg-2">
                  {opt.unresolved_conflicts_count} unresolved · {opt.precedence_decisions.length} precedence decisions
                </span>
              </>
            ) : (
              <Skeleton className="h-20 w-32" />
            )}
          </div>
        </div>
        {opt && rawSaving !== null && rawSaving < 0 && wSavingPct !== null && wSavingPct > 0 ? (
          <p className="border-t border-line px-6 py-4 text-[0.875rem] leading-relaxed text-fg-2">
            CP-SAT accepted <span className="text-fg-1">{fmtNum(-rawSaving, 1)} more raw minutes</span> to lower the priority-weighted score by <span className="text-fg-1">{fmtNum(wSavingPct, 1)}%</span>. High-priority express and intercity trains count 5 per
            delay-minute against 3 for suburban EMUs, so protecting them can cost a little elsewhere.
          </p>
        ) : null}
      </Panel>

      <LiveProposal autoStart={liveRequested} />

      {/* Corridor bars */}
      <Panel className="p-6">
        <h2 className="text-[1.1875rem] font-semibold tracking-[-0.01em] text-fg-1">By corridor</h2>
        <p className="mt-1 text-[0.8125rem] text-fg-2">Delay minutes under each schedule, with conflicts resolved.</p>
        {opt ? (
          corridorRows.length ? (
            <ul className="mt-5 grid gap-x-10 gap-y-5 lg:grid-cols-2">
              {corridorRows.map((c) => {
                const cid = corridorIdFromLabel(c.corridor_name);
                const color = CORRIDORS.find((x) => x.id === cid)?.color ?? "var(--fg-2)";
                return (
                  <li key={c.corridor_id}>
                    <div className="flex items-center justify-between gap-3 text-[0.8125rem]">
                      <span className="flex items-center gap-2 font-medium text-fg-1">
                        <span className="h-[3px] w-5 rounded-full" style={{ background: color }} aria-hidden />
                        {c.corridor_name}
                        <span className="font-normal text-fg-3">{c.service_count} services</span>
                      </span>
                      <span className="text-fg-2 tnum">
                        {c.resolved_conflicts}/{c.initial_conflicts} resolved
                      </span>
                    </div>
                    <div className="mt-2 flex flex-col gap-1.5" role="img" aria-label={`${c.corridor_name}: FIFO ${c.baseline_delay_minutes} minutes, CP-SAT ${c.optimized_delay_minutes} minutes`}>
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[rgba(255,240,224,0.06)]">
                          <div
                            className="h-full rounded-full bg-bronze transition-[width] duration-500"
                            style={{
                              width: `${(c.baseline_delay_minutes / maxCorr) * 100}%`,
                            }}
                          />
                        </div>
                        <span className="w-14 text-right font-mono text-[0.75rem] text-[#dcae84] tnum">{fmtNum(c.baseline_delay_minutes, 0)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[rgba(255,240,224,0.06)]">
                          <div
                            className="h-full rounded-full bg-violet transition-[width] duration-500"
                            style={{
                              width: `${(c.optimized_delay_minutes / maxCorr) * 100}%`,
                            }}
                          />
                        </div>
                        <span className="w-14 text-right font-mono text-[0.75rem] text-[#b3a2ff] tnum">{fmtNum(c.optimized_delay_minutes, 0)}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No corridor carried traffic in this shift" />
          )
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        )}
        <div className="mt-6 flex items-center gap-5 text-[0.75rem] text-fg-2">
          <span className="flex items-center gap-2">
            <span className="h-2 w-5 rounded-full bg-bronze" aria-hidden /> FIFO baseline
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2 w-5 rounded-full bg-violet" aria-hidden /> CP-SAT
          </span>
        </div>
      </Panel>

      {/* Timetable */}
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-4 p-6 pb-2">
          <div>
            <h2 className="text-[1.1875rem] font-semibold tracking-[-0.01em] text-fg-1">Timetable, three ways</h2>
            <p className="mt-1 text-[0.8125rem] text-fg-2">Published timetable, the feasible FIFO run, and the CP-SAT schedule at every timetabled call.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <select aria-label="Filter by train" className="field !w-auto !rounded-full !py-2 text-[0.8125rem]" value={trainFilter} onChange={(e) => setTrainFilter(e.target.value)}>
              <option value="ALL">All trains</option>
              {trainsInResult.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <div className="w-56">
              <Switch id="only-changed" checked={onlyChanged} onChange={setOnlyChanged} label="Changed calls only" />
            </div>
          </div>
        </div>
        {opt ? (
          rows.length ? (
            <div className="max-h-[520px] overflow-auto">
              <table className="table-glass">
                <thead>
                  <tr>
                    <th>Train</th>
                    <th>Station</th>
                    <th>Published</th>
                    <th>FIFO</th>
                    <th>CP-SAT</th>
                    <th className="!text-right">Saving</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 400).map((r) => {
                    const ck = CHANGE_KIND[r.change_status || ""] ?? {
                      kind: "muted" as const,
                      label: (r.change_status || "—").replace(/_/g, " ").toLowerCase(),
                    };
                    const t = (a?: string | null, d?: string | null) => (a && d && a !== d ? `${a} / ${d}` : d || a || "—");
                    const saving = r.delay_savings_minutes ?? 0;
                    return (
                      <tr key={`${r.service_id}-${r.stop_sequence}-${r.station_id}`}>
                        <td className="text-fg-1">
                          <span className="font-mono">{trainNumber(r.train_id)}</span> <span className="text-fg-2">{r.train_name}</span>
                        </td>
                        <td className="font-mono">{r.station_id}</td>
                        <td className="font-mono">{t(r.published_arrival_str, r.published_departure_str)}</td>
                        <td className="font-mono text-[#dcae84]">{t(r.feasible_arrival_str, r.feasible_departure_str)}</td>
                        <td className="font-mono text-[#b3a2ff]">{t(r.optimized_arrival_str, r.optimized_departure_str)}</td>
                        <td className={cx("!text-right font-mono", saving > 0 ? "text-clear" : saving < 0 ? "text-conflict" : "text-fg-2")}>{saving === 0 ? "0" : `${saving > 0 ? "+" : "−"}${fmtNum(Math.abs(saving), 0)}`}</td>
                        <td>
                          <StatusChip kind={ck.kind}>{ck.label}</StatusChip>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={onlyChanged ? "CP-SAT kept every call as FIFO had it" : "No timetabled calls in this shift"} body={onlyChanged ? "Turn off “Changed calls only” to see the full timetable." : undefined} />
          )
        ) : (
          <div className="flex flex-col gap-2 p-6">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        )}
      </Panel>

      {/* Recommendations: where CP-SAT changes the order, and why */}
      <Panel className="p-6">
        <h2 className="text-[1.1875rem] font-semibold tracking-[-0.01em] text-fg-1">AI recommendations</h2>
        <p className="mt-1 max-w-[75ch] text-[0.8125rem] leading-relaxed text-fg-2">
          Where CP-SAT sends trains through a shared point in a different order from FIFO, why, and what it does to each train. Every safety gap is kept; CP-SAT only changes the order where that lowers the priority-weighted delay.
        </p>
        {opt ? (
          !opt.solution_available ? (
            <EmptyState title="No solution for this shift" body="The solver couldn't find a schedule. Try another shift." />
          ) : swaps.length ? (
            <ul className="mt-5 divide-y divide-[var(--line)] border-y border-line">
              {swaps.map((x) => (
                <li key={`${x.first.id}-${x.second.id}-${x.node}`} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8">
                  <div>
                    <p className="text-[0.9375rem] font-medium leading-snug text-fg-1">
                      At {x.place} (<span className="font-mono">{x.at}</span>): let {x.first.label} go before {x.second.label}.
                    </p>
                    <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-2">Why: {x.why}</p>
                  </div>
                  <ul className="flex flex-col gap-1.5 text-[0.8125rem] leading-relaxed">
                    {[x.first, x.second].map((t) => {
                      const e = effects.get(t.id);
                      return (
                        <li key={t.id} className="flex items-start gap-2">
                          <span className="mt-0.5 shrink-0 font-mono text-fg-1">{t.number}</span>
                          <span className={cx(e?.tone === "better" ? "text-clear" : e?.tone === "worse" ? "text-caution" : "text-fg-2")}>{e?.summary ?? "No change at its destination."}</span>
                          {e ? (
                            <span className="ml-auto flex shrink-0 items-center gap-1.5 font-mono tnum">
                              <span className="text-[#dcae84]">+{fmtNum(e.fifoDelay, 0)}</span>
                              <ArrowRight className="h-3 w-3 text-fg-3" aria-hidden />
                              <span className="text-[#b3a2ff]">+{fmtNum(e.cpDelay, 0)}</span>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            wF !== null && wC !== null && wC < wF - 0.5 ? (
              <EmptyState title="Same order, better timing" body={`CP-SAT keeps FIFO's order but times some trains differently, lowering the priority-weighted score from ${fmtNum(wF)} to ${fmtNum(wC)}.`} />
            ) : (
              <EmptyState
                title="Keep the FIFO order"
                body={fair ? "No other order lowers the delay score in this shift, so CP-SAT's best plan sends every train through first come, first served." : "CP-SAT kept the same order as FIFO in this shift."}
              />
            )
          )
        ) : loading ? (
          <div className="mt-5 flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-[0.875rem] text-fg-2">Solve the shift to see recommendations.</p>
        )}
      </Panel>
    </div>
  );
}
