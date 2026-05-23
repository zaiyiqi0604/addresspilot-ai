"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildWithheldAnalysisResult,
  fakeTraceEntry,
  TRACE_DETAILS,
  WORKFLOW_STEPS,
  type AnalysisResult,
} from "@/lib/mockProcessor";
import { addressPilotFetchHeaders } from "@/lib/clientApiHeaders";
import { DEMO_PRESETS } from "@/lib/demoPresets";
import { HACKATHON_TRACK, type MissionActionResult } from "@/lib/hackathonConfig";
import { AddressInput } from "./AddressInput";
import { AIWorkflow, type WorkflowPhase } from "./AIWorkflow";
import { CsvBulkImport } from "./CsvBulkImport";
import { Hero } from "./Hero";
import { MissionControlPanel } from "./MissionControlPanel";
import { ResultsPanel, type VerifyResponseMeta } from "./ResultsPanel";
import { RiskAnalysisCard } from "./RiskAnalysisCard";
import { ShippingLabelPreview } from "./ShippingLabelPreview";
import { ThemeToggle } from "./ThemeToggle";

const DEFAULT_MISSION_STATE: MissionActionResult = {
  status: "pending_approval",
  message: "Awaiting verification result.",
};

function verificationErrorHint(code: string | undefined, status: number): string {
  if (code === "GCP_BILLING_REQUIRED") return " Enable GCP billing for the Vertex project, then retry.";
  if (code === "RATE_LIMIT_VERIFY" || code === "RATE_LIMIT_AGENT")
    return " Per-IP rate limit — wait about one minute.";
  if (code === "API_SECRET_REQUIRED")
    return " Set NEXT_PUBLIC_ADDRESSPILOT_API_SECRET to match ADDRESSPILOT_API_SECRET on the server (demo gate only).";
  if (code === "GEMINI_QUOTA" || status === 429)
    return " Quota or rate limit — wait ~30s or check Google Cloud billing and quotas.";
  if (code === "GEMINI_OVERLOADED")
    return " Model temporarily overloaded — retry in ~1 minute or try another GOOGLE_AI_MODEL.";
  if (code === "VERTEX_NO_RESPONSE")
    return " Vertex returned no usable text — check credentials, billing, region, and model availability.";
  if (status === 503 && !code) return " Service unavailable — check Vertex status or try again shortly.";
  return "";
}

export function AddressPilotApp() {
  const [address, setAddress] = useState(DEMO_PRESETS[0].address);
  const [phase, setPhase] = useState<WorkflowPhase>("idle");
  const [stepIndex, setStepIndex] = useState(0);
  const [trace, setTrace] = useState<string[]>([]);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [actionState, setActionState] = useState<MissionActionResult>(DEFAULT_MISSION_STATE);
  const [verifyMeta, setVerifyMeta] = useState<VerifyResponseMeta | null>(null);
  const reduceMotion = useReducedMotion();
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const setAddressText = useCallback((v: string) => {
    setAddress(v);
    setInputError(null);
    setApiNotice(null);
  }, []);

  const applyPreset = useCallback((text: string) => {
    setAddress(text);
    setInputError(null);
    setApiNotice(null);
    setVerifyMeta(null);
    setActionState(DEFAULT_MISSION_STATE);
    setPhase("idle");
    setResult(null);
    setTrace([]);
    setStepIndex(0);
  }, []);

  const runAnalyze = useCallback(async () => {
    const trimmed = address.trim();
    if (!trimmed) {
      setInputError("Paste an address first, or pick a preset.");
      return;
    }

    setInputError(null);
    setApiNotice(null);
    setVerifyMeta(null);
    setPhase("processing");
    setResult(null);
    setActionState(DEFAULT_MISSION_STATE);
    setStepIndex(0);
    setTrace([]);

    const baseDelay = reduceMotion ? 95 : 640;
    const jitter = reduceMotion ? 0 : 420;

    const traceLines: string[] = [];
    for (let i = 0; i < WORKFLOW_STEPS.length; i++) {
      if (!alive.current) return;
      setStepIndex(i);
      traceLines.push(fakeTraceEntry(i, TRACE_DETAILS[i] ?? "pipeline step"));
      setTrace([...traceLines]);
      await new Promise((r) => setTimeout(r, baseDelay + Math.random() * jitter));
    }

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
        meta?: VerifyResponseMeta;
      };

      if (!alive.current) return;

      if (res.ok && data.result) {
        const verified = data.result;
        setResult(verified);
        setVerifyMeta(
          data.meta && typeof data.meta.engine === "string" && typeof data.meta.authMode === "string"
            ? {
                engine: data.meta.engine,
                authMode: data.meta.authMode,
                strictMode: data.meta.strictMode,
              }
            : null,
        );
        setActionState(
          verified.withholdCorrection
            ? {
                status: "rejected",
                message:
                  "Mission write is blocked: suburb/locality could not be verified, so no downstream action is allowed.",
              }
            : {
                status: "pending_approval",
                message: `Verification finished. Approve to execute MongoDB track action: ${HACKATHON_TRACK.mcpActionName}.`,
              },
        );
        setApiNotice(null);
      } else {
        setVerifyMeta(null);
        const fallback = buildWithheldAnalysisResult(
          address,
          [
            "Live verification is unavailable, so no corrected address is shown.",
            "Policy-safe fallback keeps original input only until verification succeeds.",
          ],
          "ATTENTION",
          30,
          "local",
        );
        setResult(fallback);
        setActionState({
          status: "rejected",
          message: "Mission write is blocked because live verification is currently unavailable.",
        });
        const hint = verificationErrorHint(typeof data.code === "string" ? data.code : undefined, res.status);
        const setupCodes = new Set([
          "VERTEX_NO_RESPONSE",
          "NO_VERTEX_PROJECT",
          "HACKATHON_VERTEX_REQUIRED",
          "NO_API_KEY",
          "GCP_BILLING_REQUIRED",
          "API_SECRET_REQUIRED",
          "RATE_LIMIT_VERIFY",
        ]);
        const code = typeof data.code === "string" ? data.code : "";
        const errText = typeof data.error === "string" ? data.error : null;
        if (errText) {
          setApiNotice(
            code && setupCodes.has(code)
              ? `${errText}\n\nThe panel below is a withheld placeholder until live verification succeeds — not model output.`
              : `${errText}${hint ? `\n\n${hint}` : ""}\n\n— showing policy-safe fallback output.`,
          );
        } else {
          setApiNotice(`Verification API returned ${res.status}. Showing policy-safe fallback output.`);
        }
      }
    } catch (e) {
      if (!alive.current) return;
      setResult(
        buildWithheldAnalysisResult(
          address,
          [
            "Network error while reaching verification API.",
            "Policy-safe fallback keeps original input only until verification succeeds.",
          ],
          "ATTENTION",
          30,
          "local",
        ),
      );
      setActionState({
        status: "rejected",
        message: "Mission write is blocked because verification failed over network.",
      });
      setApiNotice(
        e instanceof Error
          ? `${e.message} — showing policy-safe fallback output.`
          : "Network error. Showing policy-safe fallback output.",
      );
    }

    if (alive.current) {
      setPhase("done");
    }
  }, [address, reduceMotion]);

  const rejectAction = useCallback(() => {
    setActionState({
      status: "rejected",
      message: "User rejected partner write action. No external state was changed.",
    });
  }, []);

  const approveAction = useCallback(async () => {
    if (!result || result.withholdCorrection) return;
    setActionState({
      status: "running",
      message: "Executing partner MCP action...",
    });

    try {
      const res = await fetch("/api/agent-action", {
        method: "POST",
        headers: addressPilotFetchHeaders(),
        body: JSON.stringify({
          original: result.original,
          riskLevel: result.riskLevel,
          confidence: result.confidence,
          withholdCorrection: result.withholdCorrection,
          notes: result.notes,
        }),
      });
      const data = (await res.json()) as {
        result?: { ok?: boolean; runId?: string; message?: string; outputText?: string };
        error?: string;
      };

      if (!alive.current) return;

      if (res.ok && data.result?.ok) {
        setActionState({
          status: "done",
          message: data.result.message ?? "Partner action completed.",
          runId: data.result.runId,
        });
      } else {
        const detail = data.result?.outputText?.trim();
        setActionState({
          status: "failed",
          message:
            data.result?.message ||
            data.error ||
            "Partner action failed. Keep this run as read-only for safety.",
          runId: data.result?.runId,
          detail: detail || undefined,
        });
      }
    } catch (e) {
      if (!alive.current) return;
      setActionState({
        status: "failed",
        message: e instanceof Error ? e.message : "Partner action request failed.",
      });
    }
  }, [result]);

  const busy = phase === "processing";
  const analysis = phase === "done" ? result : null;

  return (
    <div className="print-root relative min-h-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(14,165,233,0.08),transparent_45%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(14,165,233,0.12),transparent_50%)]" />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pt-14">
        <div className="no-print flex justify-end">
          <ThemeToggle />
        </div>

        <Hero />

        <div className="no-print sr-only" aria-live="polite" aria-atomic="true">
          {analysis
            ? `Analysis complete. Risk ${analysis.riskLevel}. Confidence ${analysis.confidence} percent.`
            : busy
              ? "Running address analysis pipeline."
              : ""}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
          <div className="space-y-6">
            <AddressInput
              value={address}
              onChange={setAddressText}
              onAnalyze={runAnalyze}
              disabled={busy}
              inputError={inputError}
              presets={DEMO_PRESETS}
              onPreset={applyPreset}
            />
            {apiNotice && (
              <div
                role="status"
                className="whitespace-pre-line rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
              >
                {apiNotice}
              </div>
            )}
            <div className="no-print">
              <AIWorkflow phase={phase} stepIndex={stepIndex} trace={trace} />
            </div>
            {analysis && (
              <>
                <ResultsPanel result={analysis} verifyMeta={verifyMeta} />
                <RiskAnalysisCard result={analysis} showMeter />
                <MissionControlPanel
                  analysis={analysis}
                  actionState={actionState}
                  onApprove={approveAction}
                  onReject={rejectAction}
                />
                {!analysis.withholdCorrection && <ShippingLabelPreview result={analysis} />}
              </>
            )}
          </div>

          <aside className="no-print space-y-6 lg:sticky lg:top-8">
            <CsvBulkImport />
            <div className="rounded-2xl border border-slate-200/80 bg-white/60 p-5 text-sm shadow-md backdrop-blur dark:border-slate-800 dark:bg-slate-900/40">
              <p className="font-semibold text-slate-900 dark:text-white">Why AddressPilot?</p>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <li>Structured parsing before carrier APIs fire.</li>
                <li>Risk cues for alternate delivery programs.</li>
                <li>Print-ready labels with consistent casing.</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
