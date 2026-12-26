# HollyHR API examples

Small, runnable examples for the
[HollyHR public API](https://developers.hollyhr.com) and hosted MCP endpoint.

These examples deliberately begin with reads. Use a disposable sandbox before
trying writes, keep tokens out of source control and review every requested
scope.

## What is included

| Example | Purpose |
| --- | --- |
| `first-call.mjs` | Verify an API key and list the first ten people |
| `paginate-people.mjs` | Walk the cursor-paginated people collection |
| `safe-update-person.mjs` | Read an ETag and perform an idempotent conditional update |
| `governed-time-off-decision.mjs` | Approve or decline a pending request with ETag, idempotency and request-ID evidence |
| `verify-webhook-signature.mjs` | Verify a captured webhook without trusting its body first |
| `mcp-whoami.mjs` | Connect to hosted MCP, list the available tools and call `whoami` |
| `mcp-governed-time-off-decision.mjs` | Review a frozen MCP decision and require interactive host confirmation before commit |
| `first_call.py` | Make the first API calls with Python's standard library and no package install |
| `postman/` | Start-here and full API-reference collections for Postman |

## Requirements

- Node.js 20 or newer
- Python 3.11 or newer for `first_call.py` only
- A HollyHR workspace or the hosted synthetic sandbox
- An organisation-scoped API key with only the scopes required by the example

Install the pinned Node dependencies:

```bash
npm ci
```

Set the API base URL and token:

```bash
export HOLLYHR_API_BASE_URL="https://sandbox.hollyhr.com/api/v1"
export HOLLYHR_API_TOKEN="hhr_test_..."
```

For your own workspace, use `https://app.hollyhr.com/api/v1` and a key issued
there. Its MCP URL is `https://app.hollyhr.com/api/mcp`.

## Run the API examples

```bash
npm run first-call
npm run paginate-people
```

The conditional update changes a person's preferred name. It needs a key with
`people:read` and `people:write`, and a public person ID:

```bash
export HOLLYHR_PERSON_ID="per_7k3m9q2vx6rt"
export HOLLYHR_PREFERRED_NAME="Addie"
npm run safe-update-person
```

It stops rather than writing if the initial read does not return an ETag.

### Approve or decline time off through REST

Use a disposable tenant and a key with `time_off:read` and
`time_off:decisions:write`:

```bash
export HOLLYHR_TIME_OFF_ID="tof_..."
export HOLLYHR_TIME_OFF_DECISION="approve" # or decline
# Optional for decline only, up to 2,000 characters; never include health or medical details:
# export HOLLYHR_TIME_OFF_RESPONSE_NOTE="Private response note"
npm run governed-time-off
```

The script reads the current record first, requires its ETag, generates a fresh
idempotency key and prints the HollyHR request ID. A stale record fails with
`412 Precondition Failed`; inspect the returned request ID and read again rather
than retrying an old decision blindly.

## Run the MCP example

Use the same scoped API key and the tenant's MCP URL:

```bash
export HOLLYHR_MCP_URL="https://sandbox.hollyhr.com/api/mcp"
export HOLLYHR_MCP_TOKEN="$HOLLYHR_API_TOKEN"
npm run mcp-whoami
```

The script negotiates the current protocol through the official MCP client,
lists tool names and calls the read-only `whoami` tool.

### Approve or decline time off through MCP

The governed example requires `time_off:read`, `time_off:decisions:write` and
`mcp:write` plus a modern confirmation-capable MCP connection:

```bash
export HOLLYHR_TIME_OFF_ID="tof_..."
export HOLLYHR_TIME_OFF_DECISION="approve" # or decline
npm run mcp-governed-time-off
```

It reads the record, then calls the named tool `approve_time_off` or
`decline_time_off`. HollyHR freezes that change and asks for approval in the
same call, and the script shows you its words. Type the exact confirmation
phrase to approve; anything else declines and changes nothing. A client without
the approval form stops before it asks for a change.

## Run the Python example

Python 3.11 or newer is sufficient; there are no Python dependencies:

```bash
npm run python-first-call
```

The example reports request IDs and rate-limit headers and keeps HTTP failures
structured so they can be handed to HollyHR support without exposing the API
key.

## Webhook verification

You don't need a real delivery to try this. These commands sign a sample one the
way HollyHR does, then check it:

```bash
export HOLLYHR_WEBHOOK_SECRET="whsec_example"
export HOLLYHR_WEBHOOK_PAYLOAD_PATH="./payload.json"
printf '%s' '{"id":"evt_example","type":"webhook.test"}' > "$HOLLYHR_WEBHOOK_PAYLOAD_PATH"
export HOLLYHR_WEBHOOK_TIMESTAMP="$(date +%s)"
export HOLLYHR_WEBHOOK_SIGNATURE="v1=$(printf '%s.%s' "$HOLLYHR_WEBHOOK_TIMESTAMP" "$(cat "$HOLLYHR_WEBHOOK_PAYLOAD_PATH")" | openssl dgst -sha256 -hmac "$HOLLYHR_WEBHOOK_SECRET" | sed 's/^.*= *//')"
npm run verify-webhook
```

It prints `Webhook signature is valid.` To check a real delivery, use your
endpoint's signing secret, save the raw request body to the payload file, and
copy the `HollyHR-Webhook-Signature` and `HollyHR-Webhook-Timestamp` headers as
they are. The timestamp is in Unix seconds, and a delivery more than 5 minutes
old is refused. Reject deliveries when verification fails.

## Useful links

- [5-minute quickstart](https://developers.hollyhr.com/quickstart)
- [API reference and guides](https://developers.hollyhr.com)
- [OpenAPI 3.1 document](https://developers.hollyhr.com/openapi.v1.yaml)
- [HollyHR public Postman workspace](https://www.postman.com/hollyhr/workspace/hollyhr-public-api~73d93b69-5cda-44a4-b491-db7062f974bd/overview)
- [Postman collection source and setup](./postman/README.md)
- [TypeScript SDK](https://www.npmjs.com/package/@hollyhr/api-client) and its
  [source](https://github.com/hollyhr/hollyhr-api-client)
- [Python SDK](https://pypi.org/project/hollyhr/) and its
  [source](https://github.com/hollyhr/hollyhr-python)
- [Go SDK](https://github.com/hollyhr/hollyhr-go)
- [Skill and rules file for AI coding tools](https://developers.hollyhr.com/ai-coding-tools)
- [MCP guide](https://developers.hollyhr.com/mcp)
- [Official MCP discovery repository](https://github.com/hollyhr/hollyhr-mcp)
- [Support](https://developers.hollyhr.com/support)

REST API v1 and its signed webhooks are stable. The hosted MCP server is in
Public Preview, and the TypeScript SDK is still a prerelease, so pin its
version. Review the [developer changelog](https://developers.hollyhr.com/changelog)
and test against a disposable tenant before production use.

The HollyHR maintainers look after this repository. See
[MAINTENANCE.md](./MAINTENANCE.md), [CONTRIBUTING.md](./CONTRIBUTING.md) and
[SECURITY.md](./SECURITY.md) for the review cadence, contribution path and
private security-reporting route.
