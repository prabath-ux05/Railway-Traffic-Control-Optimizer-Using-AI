/**
 * Plain-language explanations for what the controller sees: conflicts, live disruptions, and what a
 * CP-SAT proposal changes. Everything here is derived from backend data; nothing is invented.
 */
import type { DetectedConflict, TrackSectionSummary, TrainPositionState } from "@/lib/types";
import type { NetworkService, Proposal, SimEventRecord } from "./api";
import { NODE_MAP } from "./topology";
import { TRAIN_TYPE_LABEL, fmtClock, fmtNum, serviceShort, toMinutes, trainNumber } from "./format";

export interface ExplainCtx {
  sections: Record<string, TrackSectionSummary>;
  positions?: TrainPositionState[];
  services?: NetworkService[];
  events?: SimEventRecord[];
}

export interface TrainRef {
  id: string;
  number: string;
  name: string;
  label: string;
  delay: number;
  typeLabel?: string;
  priority?: string;
  origin?: string;
  destination?: string;
}

export interface Place {
  label: string;
  kind: "section" | "station" | "junction" | "other";
  focusNode?: string;
}

export const nodeName = (id?: string | null) => (id ? (NODE_MAP[id]?.name ?? id) : "—");

function lineSuffix(id: string) {
  if (/_UP$/.test(id)) return " (up line)";
  if (/_DOWN$/.test(id)) return " (down line)";
  return "";
}

/** Human name for a node, junction or track section id. */
export function placeOf(resourceId: string, sections: Record<string, TrackSectionSummary>): Place {
  const node = NODE_MAP[resourceId];
  if (node)
    return {
      label: node.name,
      kind: node.type === "JUNCTION" ? "junction" : "station",
      focusNode: node.id,
    };
  const jct = /^JCT_(\w+)$/.exec(resourceId);
  if (jct && NODE_MAP[jct[1]])
    return {
      label: `${NODE_MAP[jct[1]].name} junction`,
      kind: "junction",
      focusNode: jct[1],
    };
  const sec = sections[resourceId];
  if (sec && NODE_MAP[sec.from_node] && NODE_MAP[sec.to_node]) {
    const approach = /THROAT/.test(resourceId) ? "approach tracks" : "line";
    return {
      label: `${approach} ${nodeName(sec.from_node)} → ${nodeName(sec.to_node)}${lineSuffix(resourceId)}`,
      kind: "section",
      focusNode: sec.from_node,
    };
  }
  const parts = resourceId.split("_").filter((p) => NODE_MAP[p]);
  if (parts.length >= 2) {
    const approach = /THROAT/.test(resourceId) ? "approach tracks" : "line";
    return {
      label: `${approach} ${nodeName(parts[0])} → ${nodeName(parts[1])}${lineSuffix(resourceId)}`,
      kind: "section",
      focusNode: parts[0],
    };
  }
  if (parts.length === 1) return { label: nodeName(parts[0]), kind: "station", focusNode: parts[0] };
  return { label: resourceId, kind: "other" };
}

export function trainRef(serviceId: string, ctx: Pick<ExplainCtx, "positions" | "services">): TrainRef {
  const pos = ctx.positions?.find((p) => p.service_id === serviceId);
  const svc = ctx.services?.find((s) => s.id === serviceId);
  const trainId = pos?.train_id ?? svc?.train_id;
  const number = trainId ? trainNumber(trainId) : serviceShort(serviceId);
  const name = (pos?.train_name ?? svc?.train_name ?? "").trim();
  const type = pos?.train_type ?? svc?.train_type ?? undefined;
  return {
    id: serviceId,
    number,
    name,
    label: name ? `${number} ${name}` : number,
    delay: Math.max(0, pos?.delay_minutes ?? 0),
    typeLabel: type ? (TRAIN_TYPE_LABEL[type] ?? type) : undefined,
    priority: svc?.priority_class ?? pos?.priority_class ?? undefined,
    origin: svc?.origin ?? pos?.origin ?? undefined,
    destination: svc?.destination ?? pos?.destination ?? undefined,
  };
}

const listNames = (ts: TrainRef[]) =>
  ts.length <= 2
    ? ts.map((t) => t.label).join(" and ")
    : `${ts
        .slice(0, -1)
        .map((t) => t.label)
        .join(", ")} and ${ts[ts.length - 1].label}`;
const mins = (n: number) => `${fmtNum(n, n % 1 ? 1 : 0)} min`;

export interface ConflictExplanation {
  title: string;
  where: string;
  when: string;
  why: string;
  cause: string;
  fix: string;
  severity: string;
  trains: TrainRef[];
  focusNode?: string;
}

const SEVERITY: Record<string, string> = {
  CRITICAL: "Safety-critical",
  MAJOR: "Serious",
  WARNING: "Warning",
  MINOR: "Minor",
};

/** Why a conflict happened, exactly where and when, and what resolves it. */
export function explainConflict(c: DetectedConflict, ctx: ExplainCtx): ConflictExplanation {
  const place = placeOf(c.resource_id, ctx.sections);
  const meta = c.metadata ?? {};
  const trains = c.affected_service_ids.map((id) => trainRef(id, ctx));
  const when = fmtClock(c.conflict_time);
  let title = "Two trains need the same track";
  let why = c.description;
  let fix = "One train has to wait until the other has cleared.";

  switch (c.conflict_type) {
    case "INSUFFICIENT_HEADWAY": {
      const lead = trainRef(String(meta.preceding_service ?? c.affected_service_ids[0]), ctx);
      const follow = trainRef(String(meta.following_service ?? c.affected_service_ids[1] ?? c.affected_service_ids[0]), ctx);
      const gap = Number(meta.actual_headway_min ?? 0);
      const need = Number(meta.required_headway_min ?? 3);
      title = "Trains running too close together";
      why = `${follow.label} enters the ${place.label} at ${when}, only ${mins(gap)} behind ${lead.label}. Signals need at least ${mins(need)} between trains here.`;
      fix = `Holding ${follow.number} for about ${mins(Math.max(1, Math.ceil(need - gap)))} restores the safe gap. CP-SAT checks whether that or swapping the order loses less time overall.`;
      break;
    }
    case "SAME_TRACK_SECTION": {
      const cap = Number(meta.capacity ?? 1);
      title = cap <= 1 ? "Two trains booked on a single-train section" : "Section over capacity";
      why = `The ${place.label} takes ${cap} train${cap === 1 ? "" : "s"} at a time, but ${listNames(trains)} are timed to be on it together at ${when}.`;
      fix = "One train must wait at the station before the section until it is clear.";
      break;
    }
    case "SHARED_JUNCTION": {
      const cap = Number(meta.capacity ?? 1);
      title = "Trains need the same junction at once";
      why = `${listNames(trains)} are routed through ${place.label} at ${when}. The junction can set ${cap === 1 ? "one route" : `${cap} routes`} at a time, so their paths cross.`;
      fix = "One train waits at the junction signal until the other has cleared it.";
      break;
    }
    case "INCOMPATIBLE_MOVEMENTS": {
      const d1 = String(meta.direction_1 ?? "").toLowerCase();
      const d2 = String(meta.direction_2 ?? "").toLowerCase();
      const t1 = meta.overlap_start_time !== undefined ? fmtClock(Number(meta.overlap_start_time)) : when;
      const t2 = meta.overlap_end_time !== undefined ? fmtClock(Number(meta.overlap_end_time)) : "";
      title = "Opposing trains on the same line";
      why = `${trains[0]?.label ?? "One train"}${d1 ? ` (${d1})` : ""} and ${trains[1]?.label ?? "another"}${d2 ? ` (${d2})` : ""} are both on the ${place.label}${t2 ? ` between ${t1} and ${t2}` : ` at ${t1}`}. Trains running towards each other cannot share it.`;
      fix = "One train must wait at the last station before the section until the other has passed.";
      break;
    }
  }

  return {
    title,
    where: place.label,
    when,
    why,
    cause: conflictCause(c, trains, ctx),
    fix,
    severity: SEVERITY[c.severity] ?? c.severity,
    trains,
    focusNode: place.focusNode,
  };
}

function conflictCause(c: DetectedConflict, trains: TrainRef[], ctx: ExplainCtx): string {
  const late = [...trains].filter((t) => t.delay >= 1).sort((a, b) => b.delay - a.delay)[0];
  const related = (ctx.events ?? []).filter((e) => (e.service_id && c.affected_service_ids.includes(e.service_id)) || (e.section_id && e.section_id === c.resource_id));
  if (related.length) {
    const d = describeDisruption(related[0], ctx);
    return `Caused by a disruption: ${d.title.toLowerCase()}, ${d.detail.charAt(0).toLowerCase()}${d.detail.slice(1)}`;
  }
  if (late) return `${late.label} is running ${mins(Math.round(late.delay))} late, which pushed it into another train's slot.`;
  return "Both trains are on time: the clash comes from how tightly they are timetabled on this stretch.";
}

export interface DisruptionText {
  title: string;
  detail: string;
}

/** One-line description of an injected disruption (What-If push or manual event). */
export function describeDisruption(e: Omit<Partial<SimEventRecord>, "event_type"> & { event_type: string }, ctx: ExplainCtx): DisruptionText {
  const since = e.from_minute !== undefined ? ` from ${fmtClock(e.from_minute)}` : "";
  const train = e.service_id ? trainRef(e.service_id, ctx) : null;
  switch (e.event_type) {
    case "DEPARTURE_DELAY":
      return {
        title: "Late departure",
        detail: `${train?.label ?? "A train"} leaves ${nodeName(train?.origin)} ${mins(e.delay_minutes ?? 0)} late.`,
      };
    case "DWELL_DELAY":
      return {
        title: "Longer stop",
        detail: `${train?.label ?? "A train"} stands ${mins(e.delay_minutes ?? 0)} extra at ${nodeName(e.station_id)}.`,
      };
    case "SPEED_RESTRICTION": {
      const sec = e.section_id ? ctx.sections[e.section_id] : undefined;
      const base = sec?.travel_time_minutes ?? 3;
      const slow = base * (e.speed_factor ?? 2);
      return {
        title: "Speed restriction",
        detail: `Trains on the ${placeOf(e.section_id ?? "", ctx.sections).label} take ${mins(slow)} instead of ${mins(base)}${since}.`,
      };
    }
    case "BLOCKED_SECTION": {
      const sec = e.section_id ? ctx.sections[e.section_id] : undefined;
      return {
        title: "Line blocked",
        detail: `The ${placeOf(e.section_id ?? "", ctx.sections).label} is closed${since}${e.to_minute !== undefined ? ` to ${fmtClock(e.to_minute)}` : ""}; trains wait at ${nodeName(sec?.from_node)} until it reopens.`,
      };
    }
    default:
      return {
        title: String(e.event_type).replace(/_/g, " ").toLowerCase(),
        detail: e.description ?? "",
      };
  }
}

/* ───────── Proposal: what changes, train by train ───────── */

interface Stop {
  station_id: string;
  stop_sequence?: number;
  adjusted_arrival?: string | null;
  adjusted_departure?: string | null;
  original_arrival?: string | null;
  original_departure?: string | null;
  delay_minutes?: number;
}

export interface TrainChange {
  train: TrainRef;
  fifoDelay: number;
  cpDelay: number;
  destination: string;
  summary: string;
  firstChange: string | null;
  tone: "better" | "worse" | "same";
}

const at = (s: Stop) => toMinutes(s.adjusted_departure || s.adjusted_arrival || null);
/** Clock times after midnight belong to the next day when the proposal was made in the evening. */
const unwrap = (t: number | null, base: number) => (t !== null && t < base - 360 ? t + 1440 : t);

/** Lateness at the destination against the published timetable (not against an already-delayed start). */
function lateAtDestination(stops: Stop[], publishedArrival: number | null): number {
  if (!stops.length) return 0;
  const last = stops[stops.length - 1];
  const arr = toMinutes(last.adjusted_arrival || last.adjusted_departure || null);
  if (arr === null || publishedArrival === null) return Math.max(0, last.delay_minutes ?? 0);
  let d = arr - publishedArrival;
  if (d < -720) d += 1440; // arrives after midnight
  if (d > 720) d -= 1440;
  return Math.max(0, d);
}

/** Compare the do-nothing (FIFO) plan with the CP-SAT plan for every re-planned train. */
export function proposalTrainChanges(p: Proposal, ctx: ExplainCtx, vs = "if nothing changes"): TrainChange[] {
  const ids = p.target_service_ids?.length ? p.target_service_ids : Object.keys(p.adjusted_timetables ?? {});
  const out: TrainChange[] = [];
  for (const id of ids) {
    const cp = ((p.adjusted_timetables?.[id] as Stop[] | undefined) ?? []).slice().sort((a, b) => (a.stop_sequence ?? 0) - (b.stop_sequence ?? 0));
    const fifo = ((p.baseline_timetables?.[id] as Stop[] | undefined) ?? []).slice().sort((a, b) => (a.stop_sequence ?? 0) - (b.stop_sequence ?? 0));
    if (!cp.length && !fifo.length) continue;
    const train = trainRef(id, ctx);
    const published = toMinutes(ctx.services?.find((x) => x.id === id)?.scheduled_arrival ?? null);
    const fifoDelay = lateAtDestination(fifo, published);
    const cpDelay = lateAtDestination(cp, published);
    const destination = nodeName((cp[cp.length - 1] ?? fifo[fifo.length - 1])?.station_id);
    let firstChange: string | null = null;
    for (const stop of cp) {
      const f = fifo.find((x) => x.station_id === stop.station_id);
      const a = unwrap(at(stop), p.created_at_sim_minute);
      const b = f ? unwrap(at(f), p.created_at_sim_minute) : null;
      if (a === null || b === null || Math.abs(a - b) < 1) continue;
      if (Math.max(a, b) < p.created_at_sim_minute) continue; // the past can't be re-planned
      const diff = a - b;
      firstChange = `Leaves ${nodeName(stop.station_id)} at ${stop.adjusted_departure || stop.adjusted_arrival} instead of ${f?.adjusted_departure || f?.adjusted_arrival} (${mins(Math.abs(diff))} ${diff < 0 ? "earlier" : "later"}).`;
      break;
    }
    const delta = cpDelay - fifoDelay;
    const tone: TrainChange["tone"] = delta <= -0.5 ? "better" : delta >= 0.5 ? "worse" : "same";
    const summary =
      tone === "better"
        ? `Reaches ${destination} ${mins(Math.abs(delta))} sooner than ${vs} (${mins(cpDelay)} late instead of ${mins(fifoDelay)}).`
        : tone === "worse"
          ? `Reaches ${destination} ${mins(delta)} later than ${vs}, so other trains lose less time.`
          : cpDelay > 0
            ? `No change: still reaches ${destination} ${mins(cpDelay)} late.`
            : `No change: reaches ${destination} on time.`;
    out.push({
      train,
      fifoDelay,
      cpDelay,
      destination,
      summary,
      firstChange,
      tone,
    });
  }
  const rank = { better: 0, worse: 1, same: 2 } as const;
  return out.sort((a, b) => rank[a.tone] - rank[b.tone] || Math.abs(b.cpDelay - b.fifoDelay) - Math.abs(a.cpDelay - a.fifoDelay));
}

const PRIORITY_RANK: Record<string, number> = { HIGH: 3, NORMAL: 2, MEDIUM: 2, LOW: 1 };

/** Replace raw service, node and section ids in backend text with train numbers and place names. */
export function humanizeIds(text: string, ctx: ExplainCtx): string {
  return text
    .replace(/'?(SRV_\w+?_\d{2})'?/g, (_, id: string) => trainRef(id, ctx).number)
    .replace(/'([A-Z][A-Z0-9_]+)'/g, (m, id: string) => (NODE_MAP[id] || ctx.sections[id] ? placeOf(id, ctx.sections).label : m))
    .replace(/\b([A-Z]{2,5})\b/g, (m, id: string) => (NODE_MAP[id] ? NODE_MAP[id].name : m));
}

/** Plain wording of a backend recommendation: what to do, and why. */
export function explainRecommendation(rec: Record<string, any>, ctx: ExplainCtx): { directive: string; why: string } {
  const d = rec.action_details ?? {};
  if (d.lead_service && d.following_service) {
    const lead = trainRef(String(d.lead_service), ctx);
    const follow = trainRef(String(d.following_service), ctx);
    const where = d.resource_id ? placeOf(String(d.resource_id), ctx.sections).label : "the shared track";
    const lp = PRIORITY_RANK[(lead.priority || "").toUpperCase()] ?? 2;
    const fp = PRIORITY_RANK[(follow.priority || "").toUpperCase()] ?? 2;
    const why =
      lp > fp
        ? `${lead.number} has higher priority, so it goes first and ${follow.number} waits for the safe gap.`
        : lp === fp
          ? `Both have the same priority; this order loses the least time overall.`
          : `${follow.number} has higher priority, but sending ${lead.number} through first loses less time overall, even after weighting by priority.`;
    return { directive: `Let ${lead.label} through ${where} first, then ${follow.label}.`, why };
  }
  const section = d.track_section_id ?? rec.affected_resources?.[0];
  if (/SPEED/.test(String(rec.recommendation_type ?? "")) && section) {
    return {
      directive: `Run at caution speed on the ${placeOf(String(section), ctx.sections).label}.`,
      why: "Trains are timed for the restricted speed there, so the trains behind them keep a safe distance.",
    };
  }
  return { directive: humanizeIds(String(rec.title ?? "Re-time the affected trains."), ctx), why: humanizeIds(String(rec.reason ?? ""), ctx) };
}

/** @deprecated use explainRecommendation */
export function recommendationDirective(rec: Record<string, any>, ctx: ExplainCtx): string {
  return explainRecommendation(rec, ctx).directive;
}

export interface OrderChange {
  first: TrainRef;
  second: TrainRef;
  node: string;
  place: string;
  at: string;
  atMinute: number;
  why: string;
}

/** Where the CP-SAT plan sends two trains through a shared point in the opposite order to the baseline plan. */
export function orderChanges(p: Proposal, ctx: ExplainCtx): OrderChange[] {
  const ids = p.target_service_ids?.length ? p.target_service_ids : Object.keys(p.adjusted_timetables ?? {});
  const times = (tt: Record<string, any> | undefined, id: string) => {
    const m = new Map<string, number>();
    for (const s of ((tt?.[id] as Stop[] | undefined) ?? []).slice().sort((a, b) => (a.stop_sequence ?? 0) - (b.stop_sequence ?? 0))) {
      const t = unwrap(at(s), p.created_at_sim_minute);
      if (t !== null && !m.has(s.station_id)) m.set(s.station_id, t);
    }
    return m;
  };
  // Next stop after each node, to tell whether two trains leave a node onto the same stretch of line.
  const nextStop = (id: string) => {
    const seq = ((p.adjusted_timetables?.[id] as Stop[] | undefined) ?? []).slice().sort((x, y) => (x.stop_sequence ?? 0) - (y.stop_sequence ?? 0));
    const m = new Map<string, string>();
    seq.forEach((s, k) => seq[k + 1] && m.set(s.station_id, seq[k + 1].station_id));
    return m;
  };
  const out: OrderChange[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const [ba, bb, oa, ob] = [times(p.baseline_timetables, a), times(p.baseline_timetables, b), times(p.adjusted_timetables, a), times(p.adjusted_timetables, b)];
      const [na, nb] = [nextStop(a), nextStop(b)];
      for (const [node, oat] of oa) {
        const obt = ob.get(node);
        const bat = ba.get(node);
        const bbt = bb.get(node);
        if (obt === undefined || bat === undefined || bbt === undefined || oat === obt) continue;
        // A tie in the baseline that becomes a clear order counts only when both head onto the same next stretch.
        const tieResolved = bat === bbt && na.get(node) !== undefined && na.get(node) === nb.get(node);
        if (tieResolved || (bat !== bbt && oat < obt !== bat < bbt)) {
          const [firstId, secondId] = oat < obt ? [a, b] : [b, a];
          const rec = { action_details: { lead_service: firstId, following_service: secondId, resource_id: node } };
          out.push({
            first: trainRef(firstId, ctx),
            second: trainRef(secondId, ctx),
            node,
            place: placeOf(node, ctx.sections).label,
            at: fmtClock(Math.min(oat, obt) % 1440),
            atMinute: Math.min(oat, obt),
            why: explainRecommendation(rec, ctx).why,
          });
          break; // report each pair once, at the first point where the order changes
        }
      }
    }
  }
  return out.sort((x, y) => x.atMinute - y.atMinute);
}
