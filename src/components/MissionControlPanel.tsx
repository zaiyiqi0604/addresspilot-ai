"use client";

import { motion } from "framer-motion";
import type { AnalysisResult } from "@/lib/mockProcessor";
import { HACKATHON_TRACK, type MissionActionResult, type MissionActionStatus } from "@/lib/hackathonConfig";

type Props = {
  analysis: AnalysisResult;
  actionState: MissionActionResult;
  onApprove: () => void;
  onReject: () => void;
};

function stepStatusClass(active: boolean, done: boolean) {
  if (done) return "bg-emerald-500 text-white";
  if (active) return "bg-indigo-600 text-white";
  return "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
}

function isDone(status: MissionActionStatus, step: number): boolean {
  if (step === 1) return true;
  if (step === 2) return true;
  if (step === 3) return status !== "pending_approval";
  if (step === 4) return status === "done";
  return false;
}

export function MissionControlPanel({ analysis, actionState, onApprove, onReject }: Props) {
  const blockedByRisk = analysis.withholdCorrection === true;

  const steps = [
    "Goal created for address mission",
    "Address verification completed",
    blockedByRisk ? "Write action blocked by risk policy" : "Awaiting user approval for partner action",
    "Partner MCP action executed",
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-indigo-200/60 bg-indigo-50/40 p-5 shadow-md dark:border-indigo-900/50 dark:bg-indigo-950/20"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Agent mission timeline</h3>
        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-900/80 dark:text-indigo-200">
          {HACKATHON_TRACK.partner} track
        </span>
      </div>

      <ol className="mt-4 space-y-2">
        {steps.map((label, i) => {
          const step = i + 1;
          const done = isDone(actionState.status, step);
          const active = !done && ((step === 3 && actionState.status === "pending_approval") || (step === 4 && actionState.status === "running"));
          return (
            <li key={label} className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${stepStatusClass(active, done)}`}>
                {done ? "✓" : step}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>

      {blockedByRisk ? (
        <p className="mt-4 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
          No partner write is allowed because this address is withheld by policy.
        </p>
      ) : actionState.status === "pending_approval" ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Approve {HACKATHON_TRACK.mcpActionName}
          </button>
          <button
            type="button"
            onClick={onReject}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Reject action
          </button>
        </div>
      ) : null}

      <p className="mt-4 text-xs text-slate-600 dark:text-slate-300">{actionState.message}</p>
      {actionState.detail && (
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-rose-200/80 bg-rose-50/50 p-3 font-mono text-[11px] text-rose-950 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-100">
          {actionState.detail}
        </pre>
      )}
      {actionState.runId && <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">runId: {actionState.runId}</p>}
    </motion.section>
  );
}
