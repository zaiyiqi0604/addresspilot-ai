"use client";

import { motion } from "framer-motion";

type Props = {
  value: number;
  active: boolean;
};

export function ConfidenceMeter({ value, active }: Props) {
  const shown = active ? value : 0;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 dark:text-slate-400">Confidence</span>
        <motion.span
          key={shown}
          initial={{ opacity: 0.5, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="tabular-nums font-semibold text-slate-900 dark:text-white"
        >
          {shown}%
        </motion.span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
          initial={{ width: 0 }}
          animate={{ width: `${shown}%` }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}
