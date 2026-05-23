"use client";

import { motion, useReducedMotion } from "framer-motion";
import { DEMO_PRESETS, type DemoPreset } from "@/lib/demoPresets";

const PLACEHOLDER = `58 WATERTON AVE
MATRAVILLe Victoria 2036`;

type Props = {
  value: string;
  onChange: (v: string) => void;
  onAnalyze: () => void;
  disabled: boolean;
  inputError: string | null;
  presets?: readonly DemoPreset[];
  onPreset: (address: string) => void;
};

export function AddressInput({
  value,
  onChange,
  onAnalyze,
  disabled,
  inputError,
  presets,
  onPreset,
}: Props) {
  const reduceMotion = useReducedMotion();
  const presetList = presets ?? DEMO_PRESETS;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { delay: 0.05, duration: 0.4 }}
      className="rounded-2xl border border-slate-200/80 bg-white/70 p-6 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.2)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <label htmlFor="address" className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Paste Shipping Address
        </label>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">Try a preset for the pitch</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {presetList.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={disabled}
            title={p.hint}
            onClick={() => onPreset(p.address)}
            className="rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/80 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-200 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-950/30"
          >
            {p.label}
          </button>
        ))}
      </div>

      <textarea
        id="address"
        rows={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={PLACEHOLDER}
        disabled={disabled}
        aria-invalid={inputError ? true : undefined}
        aria-describedby={inputError ? "address-error" : undefined}
        className="mt-3 w-full resize-y rounded-xl border border-slate-200 bg-white/90 px-4 py-3 font-mono text-sm leading-relaxed text-slate-900 shadow-inner outline-none ring-0 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500 aria-invalid:border-rose-400 aria-invalid:ring-rose-500/20 dark:aria-invalid:border-rose-500"
      />

      {inputError && (
        <p id="address-error" role="alert" className="mt-2 text-sm font-medium text-rose-600 dark:text-rose-400">
          {inputError}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <motion.button
          type="button"
          whileHover={reduceMotion ? undefined : { scale: 1.01 }}
          whileTap={reduceMotion ? undefined : { scale: 0.99 }}
          onClick={onAnalyze}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          Analyze Address
        </motion.button>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          With <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">GEMINI_API_KEY</code> in{" "}
          <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env.local</code>, validation uses Google
          Gemini on the server. Override model with{" "}
          <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">GOOGLE_AI_MODEL</code> or{" "}
          <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">GEMINI_MODEL</code>.
        </p>
      </div>
    </motion.section>
  );
}
