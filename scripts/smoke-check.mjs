import assert from "node:assert/strict";

const baseUrl = process.env.SMOKE_BASE_URL || "http://localhost:3000";

async function postJson(path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { res, json };
}

async function checkVerifyEndpoint() {
  const { res, json } = await postJson("/api/verify-address", {
    address: "58 WATERTON AVE\nMATRAVILLe Victoria 2036",
  });

  assert.ok(
    [200, 429, 503, 502].includes(res.status),
    `Unexpected /api/verify-address status: ${res.status}`,
  );

  if (res.ok) {
    assert.ok(json.result, "Expected result payload for success response");
    assert.equal(typeof json.result.withholdCorrection, "boolean", "Expected withholdCorrection boolean");
  }
}

async function checkUnverifiedSuburbPolicy() {
  const { res, json } = await postJson("/api/verify-address", {
    address: "4 Short Ride\nJohnburgh WA 6421",
  });

  if (res.ok && json.result?.withholdCorrection === true) {
    assert.equal(json.result.corrected, "", "Withheld result must not include corrected address");
  }
}

async function checkAgentActionEndpoint() {
  const { res, json } = await postJson("/api/agent-action", {
    original: "58 Waterton Ave\nMatraville NSW 2036",
    riskLevel: "LOW",
    confidence: 90,
    withholdCorrection: false,
    notes: ["Smoke test run"],
  });

  assert.ok(
    [200, 429, 502, 503].includes(res.status),
    `Unexpected /api/agent-action status: ${res.status}`,
  );
  assert.ok(json.result || json.error, "Expected result or error payload from /api/agent-action");
}

async function main() {
  try {
    await checkVerifyEndpoint();
    await checkUnverifiedSuburbPolicy();
    await checkAgentActionEndpoint();
    console.log(`Smoke checks passed against ${baseUrl}`);
  } catch (e) {
    console.error(`Smoke checks failed against ${baseUrl}`);
    throw e;
  }
}

main();
