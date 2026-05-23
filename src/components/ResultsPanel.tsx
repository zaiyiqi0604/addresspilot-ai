"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import type { AnalysisResult } from "@/lib/mockProcessor";

export type VerifyResponseMeta = {
  engine: string;
  authMode: string;
  strictMode?: boolean;
};

type Props = {
  result: AnalysisResult;
  verifyMeta?: VerifyResponseMeta | null;
};

export function ResultsPanel({ result, verifyMeta }: Props) {
  const [copied, setCopied] = useState(false);
  const withhold = result.withholdCorrection === true;

  async function copySafe() {
    try {
      await navigator.clipboard.writeText(result.corrected);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-6"
    >
      {verifyMeta && (
        <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-4 py-3 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/25">
          <p className="font-semibold text-indigo-900 dark:text-indigo-100">Verification engine (API meta)</p>
          <dl className="mt-2 grid gap-1 font-mono text-[11px] text-indigo-800/90 dark:text-indigo-200/90 sm:grid-cols-3">
            <div>
              <dt className="text-indigo-600/80 dark:text-indigo-400">engine</dt>
              <dd>{verifyMeta.engine}</dd>
            </div>
            <div>
              <dt className="text-indigo-600/80 dark:text-indigo-400">authMode</dt>
              <dd>{verifyMeta.authMode}</dd>
            </div>
            <div>
              <dt className="text-indigo-600/80 dark:text-indigo-400">strictMode</dt>
              <dd>{String(verifyMeta.strictMode ?? false)}</dd>
            </div>
          </dl>
        </div>
      )}

      <div className={`grid gap-6 ${withhold ? "" : "lg:grid-cols-2"}`}>
        <div className="rounded-2xl border border-slate-200/90 bg-white/70 p-5 shadow-md dark:border-slate-800 dark:bg-slate-900/45">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Original address</h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              As pasted
            </span>
          </div>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {result.original || "—"}
          </pre>
        </div>

        {withhold ? (
          <div className="rounded-2xl border border-amber-200/70 bg-amber-50/50 p-5 shadow-md dark:border-amber-900/40 dark:bg-amber-950/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Verified correction withheld</h3>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800 dark:bg-amber-900/80 dark:text-amber-200">
                Unverified locality
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              The suburb or locality could not be confirmed as a recognised Australian address at this confidence level.
              We are not showing a corrected address or alternative suggestion — see risk notes below.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-emerald-200/60 bg-emerald-50/40 p-5 shadow-md dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Corrected address</h3>
              <motion.button
                type="button"
                onClick={copySafe}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-white/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-white dark:border-emerald-500/30 dark:bg-slate-900/50 dark:text-emerald-200 dark:hover:bg-slate-900"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
                Copy safe address
              </motion.button>
            </div>
            <div className="mt-3 font-mono text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-50">
              {result.lineSegments.map((segments, lineIdx) => (
                <p key={lineIdx} className="mb-1 last:mb-0">
                  {segments.map((seg, i) => (
                    <span key={i}>
                      {i > 0 ? " " : null}
                      {seg.changed ? (
                        <mark className="rounded bg-emerald-400/35 px-1 py-0.5 text-emerald-950 dark:bg-emerald-400/25 dark:text-emerald-50">
                          {seg.text}
                        </mark>
                      ) : (
                        seg.text
                      )}
                    </span>
                  ))}
                </p>
              ))}
            </div>
            <AnimatePresence>
              {copied && (
                <motion.p
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                >
                  Copied to clipboard.
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {!withhold && (
        <div className="rounded-2xl border border-slate-200/90 bg-white/70 p-5 shadow-md dark:border-slate-800 dark:bg-slate-900/45">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Highlighted changes</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Diff-style summary of normalizations applied for carrier-safe labels.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {result.changes.length === 0 ? (
              <li className="text-sm text-slate-500 dark:text-slate-400">No structural changes detected.</li>
            ) : (
              result.changes.map((c, i) => (
                <motion.li
                  key={c.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * i }}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    {c.label}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-md bg-rose-500/10 px-2 py-1 font-mono text-xs text-rose-800 line-through decoration-rose-500/50 dark:text-rose-200">
                      {c.before}
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-1 font-mono text-xs font-semibold text-emerald-900 dark:text-emerald-100">
                      {c.after}
                    </span>
                  </div>
                </motion.li>
              ))
            )}
          </ul>
        </div>
      )}
    </motion.div>
  );
}
