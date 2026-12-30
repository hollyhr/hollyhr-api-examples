#!/usr/bin/env node
/**
 * @file Decide time off over MCP with a named tool and a person's approval, given
 * in HollyHR's approval form or, for apps without the form, by a confirming second call.
 */
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const endpointValue = process.env.HOLLYHR_MCP_URL;
const token = process.env.HOLLYHR_MCP_TOKEN;
const timeOffId = process.env.HOLLYHR_TIME_OFF_ID;
const decision = process.env.HOLLYHR_TIME_OFF_DECISION;
const responseNote = process.env.HOLLYHR_TIME_OFF_RESPONSE_NOTE;
const approvalRoute = process.env.HOLLYHR_MCP_APPROVAL || "form";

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

if (approvalRoute !== "form" && approvalRoute !== "second-call") {
  throw new Error("Set HOLLYHR_MCP_APPROVAL to form or second-call, or leave it out for form.");
}

if (!stdin.isTTY || !stdout.isTTY) {
  throw new Error("This governed write example requires an interactive terminal for human approval.");
}

const endpoint = new URL(endpointValue);
const readline = createInterface({ input: stdin, output: stdout });
const approvalPhrase = `confirm ${decision} ${timeOffId}`;
let approval = "not asked";

const client = new Client(
  { name: "hollyhr-api-examples-governed-write", version: "0.1.0" },
  {
    versionNegotiation: { mode: "auto" },
    // HollyHR sends its approval form only to a client that says it can show one.
    capabilities: approvalRoute === "form" ? { elicitation: { form: {} } } : {},
  },
);

/** Shows HollyHR's own words for the change and asks the person at the terminal. */
async function askThePerson(change) {
  console.error("\nHollyHR asks you to approve this change. Nothing is saved yet:\n");
  console.error(change);
  const answer = await readline.question(
    `\nType "${approvalPhrase}" to approve, or anything else to stop: `,
  );
  approval = answer === approvalPhrase ? "given" : "refused";
  return approval === "given";
}

if (approvalRoute === "form") {
  // HollyHR asks in the middle of the one call.
  client.setRequestHandler("elicitation/create", async (request) => {
    if (!(await askThePerson(request.params.message))) {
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
}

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
  const current = await client.callTool({
    name: "get_time_off",
    arguments: { time_off_id: timeOffId },
  });
  console.error("Current safe time-off projection:");
  console.error(JSON.stringify(requireStructuredContent(current, "get_time_off"), null, 2));

  const tool = decision === "approve" ? "approve_time_off" : "decline_time_off";
  const change = {
    time_off_id: timeOffId,
    ...(responseNote ? { response_note: responseNote } : {}),
  };

  // With the form, this one call asks for approval and then saves. Without it,
  // this call saves nothing and returns the change for a person to approve.
  let decided = await client.callTool({ name: tool, arguments: change });
  const prepared = decided.structuredContent?.approval_required;

  if (prepared && (await askThePerson(prepared.approved_change))) {
    // The confirming call: the same arguments, plus HollyHR's reference and exact words.
    decided = await client.callTool({
      name: tool,
      arguments: {
        ...change,
        confirmation_token: prepared.confirmation_token,
        approved_change: prepared.approved_change,
      },
    });
  }

  if (approval === "refused" && (prepared || decided.isError)) {
    console.error("\nYou didn't approve it, so nothing was changed.");
  } else {
    const result = requireStructuredContent(decided, tool);
    if (approval !== "given" || result.approval_required) {
      throw new Error("HollyHR answered without your approval, so the result is not trusted.");
    }
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  readline.close();
  await transport.close();
}
