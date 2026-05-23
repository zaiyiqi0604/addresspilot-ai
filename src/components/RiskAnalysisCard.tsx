"use client";

import { motion } from "framer-motion";
import type { AnalysisResult } from "@/lib/mockProcessor";
import { ConfidenceMeter } from "./ConfidenceMeter";

function riskStyles(level: AnalysisResult["riskLevel"]) {
  switch (level) {
    case "HIGH":
      return {
        badge: "bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300",
        dot: "bg-rose-500",
      };
    case "ATTENTION":
      return {
        badge: "bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-200",
        dot: "bg-amber-500",
      };
    default:
      return {
        badge: "bg-emerald-500/15 text-emerald-800 ring-emerald-500/25 dark:text-emerald-200",
        dot: "bg-emerald-500",
      };
  }
}

type Props = {
  result: AnalysisResult;
  showMeter: boolean;
};

export function RiskAnalysisCard({ result, showMeter }: Props) {
  const styles = riskStyles(result.riskLevel);
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200/90 bg-white/80 p-6 shadow-lg shadow-slate-900/5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Risk analysis</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Agent summary & guardrails</p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${styles.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
          Risk: {result.riskLevel}
        </span>
      </div>

      {result.source && (
        <p className="mt-3 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {result.source === "gemini"
            ? "Powered by Google Gemini (server)"
            : "Local heuristic demo (no Gemini call)"}
        </p>
      )}

      <div className="mt-5">
        <ConfidenceMeter key={`${result.corrected}-${result.confidence}`} value={result.confidence} active={showMeter} />
      </div>

      <div className="mt-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          AI notes
        </p>
        <ul className="mt-2 space-y-2">
          {result.notes.map((note, i) => (
            <motion.li
              key={`${note}-${i}`}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * i }}
              className="flex gap-2 text-sm text-slate-700 dark:text-slate-300"
            >
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-indigo-500" />
              {note}
            </motion.li>
          ))}
        </ul>
      </div>
    </motion.section>
  );
}
