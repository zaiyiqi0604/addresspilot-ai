"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { AnalysisResult } from "@/lib/mockProcessor";

type Props = {
  result: AnalysisResult;
};

export function ShippingLabelPreview({ result }: Props) {
  const reduceMotion = useReducedMotion();
  const lines = result.corrected.split("\n");

  function printLabel() {
    window.print();
  }

  return (
    <motion.section
      id="shipping-label-print"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.35 }}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_25px_60px_-30px_rgba(15,23,42,0.35)] dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40 print:shadow-none print:border print:border-slate-300"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/60 print:bg-white print:border-slate-200">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
          Printable preview
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={printLabel}
            className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500/40"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
              />
            </svg>
            Print label
          </button>
          <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] text-slate-500 shadow-sm dark:bg-slate-900 dark:text-slate-400 print:text-slate-600">
            DEMO-LBL-8K2F
          </span>
        </div>
      </div>
      <div className="grid gap-0 sm:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]">
        <div className="p-6 print:p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 print:text-slate-500">
            Ship To
          </p>
          <div className="mt-4 space-y-1 font-mono text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-50 print:text-black">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2 text-[10px] text-slate-500 print:text-slate-600">
            <span className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 print:border-slate-300">
              Routing: SYD-AU
            </span>
            <span className="rounded border border-slate-200 px-2 py-1 dark:border-slate-700 print:border-slate-300">
              Service: Standard
            </span>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center border-t border-dashed border-slate-200 bg-slate-50/50 p-6 sm:border-l sm:border-t-0 dark:border-slate-800 dark:bg-slate-950/40 print:border-slate-300 print:bg-white sm:print:border-l">
          <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 print:border-slate-300">
            <div className="h-20 w-16 space-y-1">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-1 rounded-sm bg-gradient-to-r from-slate-800 to-slate-600 opacity-70 dark:from-slate-200 dark:to-slate-400 print:from-slate-900 print:to-slate-700"
                  style={{ width: `${60 + ((i * 17) % 40)}%` }}
                />
              ))}
            </div>
          </div>
          <p className="mt-3 max-w-[10rem] text-center font-mono text-[10px] text-slate-400 print:text-slate-500">
            ||| ||| | || ||| | ||
          </p>
          <p className="mt-1 text-[9px] uppercase tracking-wider text-slate-400 print:text-slate-500">
            Barcode placeholder
          </p>
        </div>
      </div>
    </motion.section>
  );
}
