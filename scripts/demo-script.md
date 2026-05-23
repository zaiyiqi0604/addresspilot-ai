# AddressPilot AI - 3 Minute Demo Script

## 0:00-0:25 Problem framing

- Teams lose time and money from bad shipping addresses.
- Typical tools just suggest text changes; they do not enforce safety under uncertainty.
- AddressPilot acts as an agent with policy guardrails and human oversight.

## 0:25-1:10 Agent mission walkthrough

- Paste a mixed-quality AU address.
- Show mission timeline: goal creation, verification, policy gate, approval.
- Explain that agent actions are blocked unless policy conditions are met.

## 1:10-1:55 Safety scenario (unverified suburb)

- Enter `4 Short Ride / Johnburgh WA 6421`.
- Highlight that app withholds correction and does not show printable label.
- Call out strict no-speculation behavior for unverified localities.

## 1:55-2:35 Happy path + MCP action

- Use verified address input.
- Click **Approve Persist verification audit event**.
- Show action result/run id from `/api/agent-action`.
- Mention MongoDB partner track and MCP execution path.

## 2:35-3:00 Reliability and close

- Mention fallback handling for 429/503 and invalid model JSON.
- Show that failure modes still enforce policy-safe output.
- Close with impact: fewer risky shipments and auditable agent decisions.
