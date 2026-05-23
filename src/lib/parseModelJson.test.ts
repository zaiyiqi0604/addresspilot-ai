import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseModelJson, salvageModelFields } from "./parseModelJson";

describe("parseModelJson", () => {
  it("parses raw object JSON", () => {
    const o = parseModelJson('{"a":1,"b":"x"}');
    assert.equal(o.a, 1);
    assert.equal(o.b, "x");
  });

  it("strips fenced code blocks", () => {
    const raw = "```json\n{\"riskLevel\":\"LOW\",\"confidence\":90}\n```";
    const o = parseModelJson(raw);
    assert.equal(o.riskLevel, "LOW");
    assert.equal(o.confidence, 90);
  });

  it("repairs trailing junk via brace slice", () => {
    const o = parseModelJson('prefix {"withholdCorrection":true,"riskLevel":"HIGH"} trailing');
    assert.equal(o.withholdCorrection, true);
    assert.equal(o.riskLevel, "HIGH");
  });
});

describe("salvageModelFields", () => {
  it("returns null when no recoverable fields", () => {
    assert.equal(salvageModelFields("no json here"), null);
  });

  it("extracts risk and confidence when JSON is mangled", () => {
    const o = salvageModelFields(`broken { "riskLevel": "ATTENTION", "confidence": 41, ...`);
    assert(o);
    assert.equal(o.riskLevel, "ATTENTION");
    assert.equal(o.confidence, 41);
    assert.equal(o.withholdCorrection, true);
  });
});
