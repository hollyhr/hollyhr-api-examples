#!/usr/bin/env node
/**
 * @file Decide time off over MCP with a named tool and HollyHR's human approval form.
 */
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const endpointValue = process.env.HOLLYHR_MCP_URL;
const token = process.env.HOLLYHR_MCP_TOKEN;
const timeOffId = process.env.HOLLYHR_TIME_OFF_ID;
const decision = process.env.HOLLYHR_TIME_OFF_DECISION;
const responseNote = process.env.HOLLYHR_TIME_OFF_RESPONSE_NOTE;

if (!endpointValue || !token || !timeOffId) {
  throw new Error(
    "Set HOLLYHR_MCP_URL, HOLLYHR_MCP_TOKEN and HOLLYHR_TIME_OFF_ID before running this example.",
  );
}

if (decision !== "approve" && decision !== "decline") {
  throw new Error("Set HOLLYHR_TIME_OFF_DECISION to exactly approve or decline.");
}

if (decision === "approve" && responseNote) {
  throw new Error("HOLLYHR_TIME_OFF_RESPONSE_NOTE is supported only for decline decisions.");
}

if (responseNote && responseNote.length > 2000) {
  throw new Error("HOLLYHR_TIME_OFF_RESPONSE_NOTE must be 2,000 characters or fewer.");
}

if (!stdin.isTTY || !stdout.isTTY) {
  throw new Error("This governed write example requires an interactive terminal for human approval.");
}

const endpoint = new URL(endpointValue);
const readline = createInterface({ input: stdin, output: stdout });
const approvalPhrase = `confirm ${decision} ${timeOffId}`;
let approvalRequested = false;

const client = new Client(
  { name: "hollyhr-api-examples-governed-write", version: "0.1.0" },
  {
    versionNegotiation: { mode: "auto" },
    capabilities: { elicitation: { form: {} } },
  },
);

client.setRequestHandler("elicitation/create", async (request) => {
  approvalRequested = true;
  console.error("\nHollyHR requested per-action confirmation:");
  console.error(JSON.stringify(request.params, null, 2));
  const answer = await readline.question(`\nType \"${approvalPhrase}\" to approve, or anything else to decline: `);

  if (answer !== approvalPhrase) {
    return { action: "decline" };
  }

  return {
    action: "accept",
    content: {
      approve: true,
      reason: `Approved by the human running the ${decision} example`,
    },
  };
});

const transport = new StreamableHTTPClientTransport(endpoint, {
  requestInit: {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  },
});

function requireStructuredContent(result, label) {
  if (result.isError === true || !result.structuredContent) {
    throw new Error(`${label} failed safely: ${JSON.stringify(result.content)}`);
  }
  return result.structuredContent;
}

await client.connect(transport);

try {
  if (client.getProtocolEra() !== "modern") {
    throw new Error(
      "This write example requires a modern 2026-07-28 MCP client with form elicitation support.",
    );
  }

  const current = await client.callTool({
    name: "get_time_off",
    arguments: { time_off_id: timeOffId },
  });
  console.error("Current safe time-off projection:");
  console.error(JSON.stringify(requireStructuredContent(current, "get_time_off"), null, 2));

  // One call: HollyHR freezes the change, asks for approval, then saves it.
  const tool = decision === "approve" ? "approve_time_off" : "decline_time_off";
  const decided = await client.callTool({
    name: tool,
    arguments: {
      time_off_id: timeOffId,
      ...(decision === "decline" && responseNote ? { response_note: responseNote } : {}),
    },
  });
  const result = requireStructuredContent(decided, tool);

  if (!approvalRequested || result.approval_required) {
    throw new Error("The server did not request host confirmation, so the result is not trusted.");
  }

  console.log(JSON.stringify(result, null, 2));
} finally {
  readline.close();
  await transport.close();
}
