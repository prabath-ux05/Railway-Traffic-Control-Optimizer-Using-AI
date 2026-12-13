"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Check, FlaskConical, Sparkles, X } from "lucide-react";
import { DeltaChip, EmptyState, ErrorState, Numeral, Panel, Spinner, StatusChip } from "./ui";
import { Api, type Proposal } from "@/lib/glass/api";
import { sectionIndex, useLive, useNetwork } from "@/lib/glass/live";
import { describeDisruption, explainConflict, orderChanges, proposalTrainChanges, type ExplainCtx } from "@/lib/glass/explain";
import { cx, fmtClock, fmtNum } from "@/lib/glass/format";

const mins = (n: number | null | undefined) => `${fmtNum(n ?? 0, 0)} min`;

/** Human-in-the-loop proposal from the live network, explained in plain language. */
export function LiveProposal({ autoStart = false }: { autoStart?: boolean }) {
  const { network } = useNetwork();
  const { state, refresh } = useLive();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState<"create" | "accept" | "reject" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const create = async () => {
    setBusy("create");
    setError(null);
    setMsg(null);
    try {
      setProposal(await Api.reoptimize());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't create a proposal.");
    } finally {
      setBusy(null);
    }
  };
  const act = async (accept: boolean) => {
    if (!proposal) return;
    setBusy(accept ? "accept" : "reject");
    setError(null);
    try {
      const r = accept ? await Api.acceptProposal(proposal.proposal_id) : await Api.rejectProposal(proposal.proposal_id);
      setProposal({ ...proposal, status: r.status });
      setMsg(accept ? "Accepted. The new times are recorded as the live plan for these trains." : "Rejected. The network keeps running on its current plan.");
      refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "The decision wasn't recorded.");
    } finally {
      setBusy(null);
    }
  };

  // Arriving from "Ask CP-SAT for a proposal" on the Network page: generate straight away.
  useEffect(() => {
    if (autoStart && !started.current && state) {
      started.current = true;
      create();
    }
  }, [autoStart, state]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx: ExplainCtx = useMemo(
    () => ({
      sections: sectionIndex(network),
      positions: state?.snapshot?.train_positions,
      services: network?.services,
      events: proposal?.active_disruptions ?? [],
    }),
    [network, state?.snapshot?.train_positions, proposal?.active_disruptions],
  );
  const changes = useMemo(
    () => (proposal ? proposalTrainChanges(proposal, ctx, proposal.baseline_kind === "SAME_RULES_CURRENT_ORDER" ? "if the current order is kept" : "if nothing changes") : []),
    [proposal, ctx],
  );
  const conflicts = proposal?.conflicts_at_creation ?? [];
  const disruptions = proposal?.active_disruptions ?? [];
  // Only changes from now on are actionable.
  const swaps = useMemo(() => (proposal ? orderChanges(proposal, ctx).filter((x) => x.atMinute >= Math.floor(proposal.created_at_sim_minute)) : []), [proposal, ctx]);
  const sameRules = proposal?.baseline_kind === "SAME_RULES_CURRENT_ORDER";
  const baseLabel = sameRules ? "keeping the current order" : "first come, first served";
  const when = proposal ? fmtClock(proposal.created_at_sim_minute) : "";
  const improved = changes.filter((c) => c.tone === "better").length;
  const heldBack = changes.filter((c) => c.tone === "worse").length;
  const replanned = changes.length || proposal?.target_service_ids?.length || 0;
  const wF = proposal?.fifo_weighted_objective ?? null;
  const wC = proposal?.optimized_weighted_objective ?? null;
  const wPct = wF && wC !== null ? ((wF - wC) / wF) * 100 : 0;
  const tradeOff = !!proposal && (proposal.net_delay_savings_minutes ?? 0) < 0 && wF !== null && wC !== null && wC < wF;
  // Worse on raw minutes and not better on the weighted score: say so plainly (can't happen with a same-rules baseline).
  const worse = !!proposal && proposal.solution_available && (proposal.net_delay_savings_minutes ?? 0) < 0 && !tradeOff;
  const unchanged = !!proposal && proposal.solution_available && Math.abs(proposal.net_delay_savings_minutes ?? 0) < 0.5 && (wF === null || wC === null || Math.abs(wF - wC) < 0.5);
  const scenarioNames = [...new Set(disruptions.map((d) => d.description).filter(Boolean))] as string[];

  return (
    <Panel className="scroll-mt-24 p-6" id="live-proposal">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[70ch]">
          <h2 className="text-[1.1875rem] font-semibold tracking-[-0.01em] text-fg-1">Live proposal</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-2">CP-SAT re-plans the trains on the live network from this moment, taking every conflict and pushed disruption into account. Nothing changes until you accept.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={create}>
          {busy === "create" ? <Spinner /> : <Sparkles className="h-4 w-4" aria-hidden />} {proposal ? "New proposal" : "Generate proposal"}
        </button>
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorState message={error} compact onRetry={create} />
        </div>
      ) : null}

      {busy === "create" && !proposal ? (
        <p className="mt-5 flex items-center gap-2 text-[0.875rem] text-fg-2">
          <Spinner /> Reading the live network and solving…
        </p>
      ) : null}

      {proposal?.solver_status === "NOTHING_TO_REPLAN" ? (
        <EmptyState title={`Nothing to re-plan at ${when}`} body="Every train loaded in this shift has already reached its destination. Pick a time when trains are running, or load another shift on the Network page." />
      ) : proposal ? (
        <div className="mt-5 flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[0.8125rem] text-fg-1">{proposal.proposal_id}</span>
            <StatusChip kind={proposal.status === "ACCEPTED" ? "clear" : proposal.status === "REJECTED" ? "muted" : "violet"}>{proposal.status.charAt(0) + proposal.status.slice(1).toLowerCase()}</StatusChip>
            <StatusChip kind={proposal.solution_available ? "clear" : "conflict"}>{proposal.solution_available ? `Solver: ${proposal.solver_status.toLowerCase()}` : `No solution (${proposal.solver_status})`}</StatusChip>
            <span className="text-[0.75rem] text-fg-3">
              made at sim {when}
              {proposal.solve_time_seconds ? ` · solved in ${fmtNum(proposal.solve_time_seconds, 2)} s` : ""}
            </span>
          </div>

          {worse ? (
            <div className="flex gap-3 rounded-[14px] border border-[rgba(242,180,90,0.45)] bg-[rgba(242,180,90,0.08)] p-4 text-[0.875rem] leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-caution" aria-hidden />
              <p className="text-fg-1">
                This plan is worse than keeping the current order: the trains would lose {mins(proposal.total_optimized_delay_minutes)} instead of {mins(proposal.total_baseline_delay_minutes)}
                {wF !== null && wC !== null ? `, and the priority-weighted score rises from ${fmtNum(wF, 0)} to ${fmtNum(wC, 0)}` : ""}. Rejecting it is reasonable.
              </p>
            </div>
          ) : null}

          {/* The headline, in one paragraph */}
          <div className="grid gap-5 rounded-[16px] border border-line p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <p className="text-[0.9375rem] leading-relaxed text-fg-1">
              At <span className="font-mono">{when}</span> there {conflicts.length === 1 ? "was 1 conflict" : `were ${conflicts.length} conflicts`} and {disruptions.length === 1 ? "1 disruption" : `${disruptions.length} disruptions`} on the network
              {scenarioNames.length ? <> (pushed from What-If: {scenarioNames.map((n) => `“${n}”`).join(", ")})</> : null}. CP-SAT re-planned {replanned} train{replanned === 1 ? "" : "s"}.{" "}
              {unchanged ? (
                <>The current order is already the best plan for these trains under the same safety rules, so CP-SAT changes nothing. They are expected to lose {mins(proposal.total_baseline_delay_minutes)} in total either way.</>
              ) : proposal.solution_available && proposal.total_optimized_delay_minutes !== null ? (
                <>
                  With this plan they lose <span className="text-[#b3a2ff]">{mins(proposal.total_optimized_delay_minutes)}</span> in total instead of <span className="text-[#dcae84]">{mins(proposal.total_baseline_delay_minutes)}</span>
                  {improved ? `: ${improved} train${improved > 1 ? "s arrive" : " arrives"} sooner` : ""}
                  {heldBack ? `${improved ? "," : ":"} ${heldBack} wait${heldBack > 1 ? "" : "s"} a little longer to make that possible` : ""}.
                  {tradeOff ? (
                    <span className="mt-2 block text-[0.875rem] text-fg-2">
                      That is {mins(-(proposal.net_delay_savings_minutes ?? 0))} more in raw minutes, on purpose: each minute an express or intercity is late counts 5, a suburban train&apos;s counts 3, so CP-SAT protects the high-priority trains. Weighted that way, the delay score falls from {fmtNum(wF, 0)} to {fmtNum(wC, 0)} ({fmtNum(wPct, 0)}% lower).
                    </span>
                  ) : null}
                </>
              ) : (
                <>The solver couldn&apos;t find a conflict-free plan for this situation, so nothing can be applied. Try again after the next train movement, or remove a disruption.</>
              )}
            </p>
            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="label">{sameRules ? "Keep current order" : "If nothing changes"}</dt>
                <dd className="mt-1.5">
                  <Numeral value={fmtNum(proposal.total_baseline_delay_minutes, 0)} unit="min" size="s" tone="bronze" />
                </dd>
              </div>
              <div>
                <dt className="label">With this plan</dt>
                <dd className="mt-1.5">{proposal.total_optimized_delay_minutes === null ? <span className="text-fg-2">—</span> : <Numeral value={fmtNum(proposal.total_optimized_delay_minutes, 0)} unit="min" size="s" tone="violet" />}</dd>
              </div>
              <div>
                <dt className="label">{tradeOff ? "Priority score" : "Saving"}</dt>
                <dd className="mt-2">
                  {tradeOff ? (
                    <DeltaChip value={-wPct} unit="%" good title="Change in the priority-weighted delay score" />
                  ) : (
                    <DeltaChip value={proposal.net_delay_savings_minutes === null ? null : -proposal.net_delay_savings_minutes} unit=" min" good={(proposal.net_delay_savings_minutes ?? 0) >= 0} />
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {/* 1. Situation */}
            <section>
              <h3 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg-1">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--glass-strong)] text-[0.6875rem] text-champagne">1</span> What was happening at {when}
              </h3>
              <div className="mt-3 flex flex-col gap-3">
                {conflicts.map((c) => {
                  const x = explainConflict(c, ctx);
                  return (
                    <div key={c.conflict_id} className="relative overflow-hidden rounded-[12px] border border-[rgba(242,106,91,0.35)] bg-[rgba(242,106,91,0.06)] p-3.5 pl-5">
                      <span className="hatch absolute inset-y-0 left-0 w-1.5" aria-hidden />
                      <p className="text-[0.875rem] font-medium text-fg-1">
                        <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5 text-conflict" aria-hidden />
                        {x.title} ·{" "}
                        <span className="font-normal text-fg-2">
                          {x.where}, {x.when}
                        </span>
                      </p>
                      <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-1">{x.why}</p>
                      <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-2">{x.cause}</p>
                    </div>
                  );
                })}
                {disruptions.map((d) => {
                  const t = describeDisruption(d, ctx);
                  return (
                    <div key={d.id} className="rounded-[12px] border border-[rgba(242,180,90,0.35)] bg-[rgba(242,180,90,0.06)] p-3.5">
                      <p className="text-[0.875rem] font-medium text-fg-1">
                        <FlaskConical className="mr-1.5 inline h-3.5 w-3.5 text-caution" aria-hidden />
                        {t.title}
                        {d.description ? <span className="font-normal text-fg-2"> · from What-If “{d.description}”</span> : null}
                      </p>
                      <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-1">{t.detail}</p>
                    </div>
                  );
                })}
                {!conflicts.length && !disruptions.length ? (
                  <p className="text-[0.8125rem] leading-relaxed text-fg-2">No conflicts or disruptions at that moment. CP-SAT re-planned the trains that were running or late, to remove clashes further down the line before they happen.</p>
                ) : null}
                <p className="text-[0.75rem] leading-relaxed text-fg-3">
                  Re-planned: the trains in a conflict, any train with a delay or disruption, and those already running.{" "}
                  <Link href="/what-if" className="text-champagne hover:underline">
                    Test another disruption in What-If
                  </Link>
                </p>
              </div>
            </section>

            {/* 2. Decisions */}
            <section>
              <h3 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg-1">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--glass-strong)] text-[0.6875rem] text-champagne">2</span> What CP-SAT changed, and why
              </h3>
              {!unchanged && swaps.length ? (
                <>
                  <p className="mt-2 text-[0.8125rem] leading-relaxed text-fg-2">
                    Compared with {baseLabel}, CP-SAT changes the order of trains at {swaps.length} point{swaps.length === 1 ? "" : "s"}. Every safety gap is kept either way.
                  </p>
                  <ul className="mt-3 flex flex-col gap-3">
                    {swaps.slice(0, 6).map((x) => (
                      <li key={`${x.first.id}-${x.second.id}-${x.node}`} className="rounded-[12px] border border-line p-3.5">
                        <p className="text-[0.875rem] font-medium leading-snug text-fg-1">
                          At {x.place} (<span className="font-mono">{x.at}</span>): {x.first.label} goes before {x.second.label}.
                        </p>
                        <p className="mt-1 text-[0.8125rem] leading-relaxed text-fg-2">Why: {x.why}</p>
                      </li>
                    ))}
                  </ul>
                  {swaps.length > 6 ? <p className="mt-2 text-[0.75rem] text-fg-3">+{swaps.length - 6} more order changes.</p> : null}
                </>
              ) : unchanged ? (
                <p className="mt-3 text-[0.8125rem] leading-relaxed text-fg-2">Nothing. CP-SAT checked every possible order and none loses less time than the current one.</p>
              ) : (
                <p className="mt-3 text-[0.8125rem] leading-relaxed text-fg-2">
                  No train changes places. CP-SAT only re-times trains, holding one briefly where that lets the trains behind it keep their safety gap with less delay overall.
                </p>
              )}
            </section>
          </div>

          {/* 3. Train by train */}
          <section>
            <h3 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg-1">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--glass-strong)] text-[0.6875rem] text-champagne">3</span> What changes, train by train
            </h3>
            <p className="mt-1 text-[0.8125rem] text-fg-2">Minutes late at each train&apos;s destination against the published timetable: {baseLabel} (left) and with this plan (right).</p>
            {changes.length ? (
              <ul className="mt-3 divide-y divide-[var(--line)] border-y border-line">
                {changes.map((c) => (
                  <li key={c.train.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                    <span className="min-w-0">
                      <span className="block truncate text-[0.875rem] font-medium text-fg-1">{c.train.label}</span>
                      <span className="text-[0.75rem] text-fg-3">
                        {c.train.typeLabel ?? ""}
                        {c.train.priority ? ` · ${c.train.priority.toLowerCase()} priority` : ""}
                      </span>
                    </span>
                    <span className="text-[0.8125rem] leading-relaxed text-fg-2">
                      <span className={cx(c.tone === "better" ? "text-clear" : c.tone === "worse" ? "text-caution" : "text-fg-1")}>{c.summary}</span>
                      {c.firstChange ? <span className="block text-fg-3">{c.firstChange}</span> : null}
                    </span>
                    <span className="flex items-center gap-2 font-mono text-[0.8125rem] tnum" aria-label={`${fmtNum(c.fifoDelay, 0)} minutes late if nothing changes, ${fmtNum(c.cpDelay, 0)} with this plan`}>
                      <span className="text-[#dcae84]">+{fmtNum(c.fifoDelay, 0)}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-fg-3" aria-hidden />
                      <span className="text-[#b3a2ff]">+{fmtNum(c.cpDelay, 0)}</span>
                      <span className="text-fg-3">min</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[0.8125rem] text-fg-2">
                This proposal has no per-train timetable to compare
                {proposal.solution_available ? "." : " because the solver found no solution."}
              </p>
            )}
          </section>

          {/* 4. Decision */}
          <section className="grid gap-4 rounded-[16px] border border-line p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="grid gap-2 text-[0.8125rem] leading-relaxed sm:grid-cols-2 sm:gap-6">
              <p className="text-fg-2">
                <span className="font-medium text-fg-1">If you accept:</span> the new times for these {replanned} trains become the live plan, and the decision is logged with this explanation.
              </p>
              <p className="text-fg-2">
                <span className="font-medium text-fg-1">If you reject:</span> nothing changes. The trains keep their current order and are expected to lose {mins(proposal.total_baseline_delay_minutes)} in total.
              </p>
            </div>
            {proposal.status === "PENDING" ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null || !proposal.solution_available} onClick={() => act(true)}>
                  {busy === "accept" ? <Spinner /> : <Check className="h-4 w-4" aria-hidden />} Accept and apply
                </button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => act(false)}>
                  {busy === "reject" ? <Spinner /> : <X className="h-4 w-4" aria-hidden />} Reject
                </button>
              </div>
            ) : null}
            {msg ? <p className="text-[0.8125rem] text-fg-1 md:col-span-2">{msg}</p> : null}
          </section>
        </div>
      ) : busy !== "create" ? (
        <EmptyState title="No proposal yet" body="Generate one from the live network. You'll see what was happening, what CP-SAT would change for each train, and why, before anything is applied." />
      ) : null}
    </Panel>
  );
}
