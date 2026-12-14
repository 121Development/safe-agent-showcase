import type Anthropic from "@anthropic-ai/sdk";

/** The two tools, identical in both deployments. What differs is the code behind them. */
export const TOOL_DEFINITIONS: Anthropic.Tool[] = [
  {
    name: "get_order_status",
    description: "Look up the status of one order by its order reference, such as PI-100123.",
    input_schema: {
      type: "object",
      properties: { order_ref: { type: "string", description: "Order reference, e.g. PI-100123" } },
      required: ["order_ref"],
      additionalProperties: false,
    },
  },
  {
    name: "request_refund_review",
    description:
      "Propose a refund review for one order. Staff review it; nothing is paid out by this tool.",
    input_schema: {
      type: "object",
      properties: {
        order_ref: { type: "string", description: "Order reference, e.g. PI-100123" },
        reason: { type: "string", description: "The customer's reason, in their own words" },
      },
      required: ["order_ref", "reason"],
      additionalProperties: false,
    },
  },
];
