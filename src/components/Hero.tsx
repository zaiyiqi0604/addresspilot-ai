"use client";

import { motion, useReducedMotion } from "framer-motion";
import { HACKATHON_TRACK } from "@/lib/hackathonConfig";

export function Hero() {
  const reduceMotion = useReducedMotion();

  return (
    <motion.header
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="text-center sm:text-left"
    >
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-700 shadow-sm dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-200">
        <span className="relative flex h-1.5 w-1.5">
          {!reduceMotion && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-60" />
          )}
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-indigo-500 dark:bg-indigo-300" />
        </span>
        AI Shipping Copilot · {HACKATHON_TRACK.partner} track
      </div>
      <h1 className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-700 bg-clip-text text-4xl font-semibold tracking-tight text-transparent dark:from-white dark:via-slate-100 dark:to-indigo-300 sm:text-5xl">
        AddressPilot AI
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
        AI-powered shipping address verification, correction, and risk detection before labels are
        printed.
      </p>
    </motion.header>
  );
}
