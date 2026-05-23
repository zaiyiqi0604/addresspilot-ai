"use client";

import { motion, useReducedMotion } from "framer-motion";
import { WORKFLOW_STEPS } from "@/lib/mockProcessor";

export type WorkflowPhase = "idle" | "processing" | "done";

type Props = {
  phase: WorkflowPhase;
  stepIndex: number;
  trace: string[];
};

export function AIWorkflow({ phase, stepIndex, trace }: Props) {
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion ? { duration: 0 } : { duration: 0.35 };

  if (phase === "idle") {
    return null;
  }

  if (phase === "processing") {
    const progress = Math.min(100, ((stepIndex + 1) / WORKFLOW_STEPS.length) * 100);

    return (
      <motion.section
        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        transition={transition}
        className="overflow-hidden rounded-2xl border border-indigo-200/60 bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/80 p-6 shadow-[0_18px_45px_-24px_rgba(79,70,229,0.45)] dark:border-indigo-500/20 dark:from-indigo-950/40 dark:via-slate-950/30 dark:to-violet-950/30"
      >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Agent workflow</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Planner to verification to policy gate to partner action
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-indigo-700 shadow-sm dark:bg-slate-900/60 dark:text-indigo-200">
              <span className="relative flex h-2 w-2">
                {!reduceMotion && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
              </span>
              AI thinking
            </div>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: "easeOut" }}
            />
          </div>

          <ol className="mt-5 space-y-3">
            {WORKFLOW_STEPS.map((label, i) => {
              const status = i < stepIndex ? "done" : i === stepIndex ? "current" : "pending";
              return (
                <motion.li
                  key={label}
                  initial={reduceMotion ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={reduceMotion ? { duration: 0 } : { delay: i * 0.04 }}
                  className="flex gap-3 text-sm"
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      status === "done"
                        ? "bg-emerald-500 text-white"
                        : status === "current"
                          ? "bg-indigo-600 text-white ring-2 ring-indigo-300 ring-offset-2 ring-offset-white dark:ring-indigo-500/50 dark:ring-offset-slate-950"
                          : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {status === "done" ? "✓" : i + 1}
                  </span>
                  <div className="flex-1">
                    <p
                      className={`font-medium ${
                        status === "current"
                          ? "text-indigo-900 dark:text-indigo-100"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {label}
                    </p>
                    {status === "current" && !reduceMotion && (
                      <motion.p
                        className="mt-0.5 font-mono text-[11px] text-indigo-600/90 dark:text-indigo-300/90"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ repeat: Infinity, duration: 1.1, repeatType: "reverse" }}
                      >
                        Reasoning…
                      </motion.p>
                    )}
                    {status === "current" && reduceMotion && (
                      <p className="mt-0.5 font-mono text-[11px] text-indigo-600/90 dark:text-indigo-300/90">
                        Running…
                      </p>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </ol>

          <div className="mt-6 rounded-xl border border-slate-200/80 bg-black/[0.02] p-4 dark:border-slate-800 dark:bg-white/[0.03]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Trace log
            </p>
            <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {trace.map((line, i) => (
                <motion.li
                  key={`${line}-${i}`}
                  initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {line}
                </motion.li>
              ))}
            </ul>
          </div>
      </motion.section>
    );
  }

  /* done */
  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.35 }}
      className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 p-6 shadow-md dark:border-emerald-900/40 dark:from-emerald-950/25 dark:via-slate-950/30 dark:to-teal-950/20"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Pipeline complete</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            All {WORKFLOW_STEPS.length} checks finished — detailed results below.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-sm dark:bg-slate-900/60 dark:text-emerald-200">
          <span className="text-emerald-600 dark:text-emerald-400">✓</span>
          Ready
        </span>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
        <div className="h-full w-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" />
      </div>

      <ol className="mt-5 space-y-2">
        {WORKFLOW_STEPS.map((label, i) => (
          <li key={label} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-bold text-white">
              ✓
            </span>
            <span className="font-medium">{label}</span>
            <span className="ml-auto hidden font-mono text-[10px] text-slate-400 sm:inline">
              #{i + 1}
            </span>
          </li>
        ))}
      </ol>

      <details className="mt-5 rounded-xl border border-slate-200/80 bg-white/60 p-3 dark:border-slate-800 dark:bg-white/[0.03]">
        <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Final trace log
        </summary>
        <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto font-mono text-[11px] text-slate-600 dark:text-slate-300">
          {trace.map((line, i) => (
            <li key={`${line}-${i}`}>{line}</li>
          ))}
        </ul>
      </details>
    </motion.section>
  );
}
