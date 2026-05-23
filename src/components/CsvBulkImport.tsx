"use client";

import { motion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import { addressPilotFetchHeaders } from "@/lib/clientApiHeaders";
import type { AnalysisResult } from "@/lib/mockProcessor";

const MAX_ROWS = 40;
const CONCURRENCY = 2;

/** Minimal CSV parser with quote support (RFC-style doubling). */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let i = 0;
  let inQuotes = false;
  while (i < text.length) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      cur += c;
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === ",") {
      row.push(cur);
      cur = "";
      i++;
      continue;
    }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      cur = "";
      if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
      row = [];
      i++;
      continue;
    }
    cur += c;
    i++;
  }
  row.push(cur);
  if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
  return rows;
}

function resolveAddressColumn(headers: string[] | null, row: string[]): string {
  if (!headers) return (row[0] ?? "").trim();
  const lower = headers.map((h) => h.trim().toLowerCase());
  const idx = lower.findIndex((h) => h === "address" || h === "street" || h === "full_address");
  const col = idx >= 0 ? idx : 0;
  return (row[col] ?? "").trim();
}

export type BulkRowResult = {
  address: string;
  ok: boolean;
  result?: AnalysisResult;
  error?: string;
  code?: string;
};

export function CsvBulkImport() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<BulkRowResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const onPick = useCallback(async (file: File | null) => {
    if (!file || busy) return;
    const text = await file.text();
    const matrix = parseCsvRows(text);
    if (matrix.length === 0) return;

    let headers: string[] | null = null;
    let dataRows = matrix;
    const firstLower = matrix[0]?.map((c) => c.trim().toLowerCase()) ?? [];
    if (firstLower.some((c) => c === "address" || c === "street" || c === "full_address")) {
      headers = matrix[0] ?? [];
      dataRows = matrix.slice(1);
    }

    const addresses = dataRows
      .map((r) => resolveAddressColumn(headers, r))
      .filter((a) => a.length > 0)
      .slice(0, MAX_ROWS);

    if (addresses.length === 0) return;

    setBusy(true);
    setRows([]);
    setProgress({ done: 0, total: addresses.length });

    const results: BulkRowResult[] = new Array(addresses.length);
    let completed = 0;

    const runOne = async (i: number) => {
      const address = addresses[i]!;
      try {
        const res = await fetch("/api/verify-address", {
          method: "POST",
          headers: addressPilotFetchHeaders(),
          body: JSON.stringify({ address }),
        });
        const data = (await res.json()) as {
          result?: AnalysisResult;
          error?: string;
          code?: string;
        };
        if (res.ok && data.result) {
          results[i] = { address, ok: true, result: data.result };
        } else {
          results[i] = {
            address,
            ok: false,
            error: typeof data.error === "string" ? data.error : `HTTP ${res.status}`,
            code: typeof data.code === "string" ? data.code : undefined,
          };
        }
      } catch (e) {
        results[i] = {
          address,
          ok: false,
          error: e instanceof Error ? e.message : "Network error",
        };
      }
      completed++;
      setProgress({ done: completed, total: addresses.length });
      setRows(results.filter((r): r is BulkRowResult => r !== undefined));
    };

    const workers: Promise<void>[] = [];
    const n = Math.min(CONCURRENCY, addresses.length);
    for (let w = 0; w < n; w++) {
      workers.push(
        (async () => {
          for (let i = w; i < addresses.length; i += CONCURRENCY) {
            await runOne(i);
          }
        })(),
      );
    }
    await Promise.all(workers);
    setBusy(false);
  }, [busy]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.15 }}
      className="rounded-2xl border border-slate-200/90 bg-white/70 p-5 shadow-md dark:border-slate-800 dark:bg-slate-900/45"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Bulk CSV import</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            First column, or a column named <span className="font-mono">address</span>. Up to {MAX_ROWS} rows;
            uses the same verification API as single address.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            void onPick(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-500/15 disabled:opacity-50 dark:text-indigo-200"
        >
          {busy ? "Running…" : "Choose .csv"}
        </button>
      </div>

      {progress && progress.total > 0 && (
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          Progress: {progress.done} / {progress.total}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-4 max-h-64 overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
          <table className="w-full min-w-[280px] text-left text-xs">
            <thead className="sticky top-0 bg-slate-100/95 dark:bg-slate-950/95">
              <tr>
                <th className="px-2 py-1.5 font-semibold text-slate-700 dark:text-slate-300">Input</th>
                <th className="px-2 py-1.5 font-semibold text-slate-700 dark:text-slate-300">Risk</th>
                <th className="px-2 py-1.5 font-semibold text-slate-700 dark:text-slate-300">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {rows.map((r, i) => (
                <tr key={`${i}-${r.address.slice(0, 12)}`} className="bg-white/80 dark:bg-slate-900/30">
                  <td className="max-w-[140px] truncate px-2 py-1.5 font-mono text-[11px]" title={r.address}>
                    {r.address}
                  </td>
                  <td className="px-2 py-1.5">
                    {r.ok && r.result ? r.result.riskLevel : "—"}
                  </td>
                  <td className="px-2 py-1.5">
                    {r.ok ? (
                      r.result?.withholdCorrection ? (
                        <span className="text-amber-700 dark:text-amber-300">Withheld</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">OK</span>
                      )
                    ) : (
                      <span className="text-rose-700 dark:text-rose-300" title={r.error}>
                        Error
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
}
