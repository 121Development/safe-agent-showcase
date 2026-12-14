/** Trace event as stored and served. Phase 5 adds plain-language step text and masking. */
export const TRACE_SCHEMA_VERSION = 1;

export type TraceStep =
  | "received" | "cleaned" | "classifier" | "jev_input" | "retrieval"
  | "agent" | "output_rules" | "jev_output" | "shown";

export type TraceEvent = {
  step: TraceStep;
  input: unknown;
  output: unknown;
  decision: string;
  threshold?: number;
  reasons?: string[];
  latencyMs?: number;
  costUsd?: number;
};
