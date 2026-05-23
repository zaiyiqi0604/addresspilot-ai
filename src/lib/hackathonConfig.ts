export const HACKATHON_TRACK = {
  partner: "MongoDB",
  missionName: "Address Risk Resolution",
  mcpActionName: "Persist verification audit event",
} as const;

export type MissionActionStatus = "pending_approval" | "approved" | "rejected" | "running" | "done" | "failed";

export type MissionActionResult = {
  status: MissionActionStatus;
  message: string;
  runId?: string;
  /** Raw MCP / MongoDB detail when the partner action fails */
  detail?: string;
};
