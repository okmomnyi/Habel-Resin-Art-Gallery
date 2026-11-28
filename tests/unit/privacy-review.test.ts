import assert from "node:assert/strict";
import test from "node:test";
import { planPrivacyReview } from "../../src/modules/admin/privacy-domain.ts";

test("privacy review requires documented resolution before completion", () => {
  assert.throws(() => planPrivacyReview("IN_PROGRESS", { status: "COMPLETED" }), /PRIVACY_RESOLUTION_REQUIRED/);
  assert.deepEqual(planPrivacyReview("IN_PROGRESS", { status: "COMPLETED", resolution: "  Export delivered securely  " }), { status: "COMPLETED", resolution: "Export delivered securely", resolved: true });
});

test("privacy requests cannot be reopened after completion or rejection", () => {
  assert.throws(() => planPrivacyReview("COMPLETED", { status: "IN_PROGRESS" }), /PRIVACY_REQUEST_CLOSED/);
  assert.throws(() => planPrivacyReview("REJECTED", { status: "COMPLETED", resolution: "Reason" }), /PRIVACY_REQUEST_CLOSED/);
});

test("privacy review rejects attempts to move a request back to received", () => {
  assert.throws(() => planPrivacyReview("RECEIVED", { status: "RECEIVED" }), /PRIVACY_STATUS_INVALID/);
});

test("a request in progress remains assigned and unresolved until a terminal status", () => {
  assert.deepEqual(planPrivacyReview("RECEIVED", { status: "IN_PROGRESS", resolution: "Identity check underway" }), { status: "IN_PROGRESS", resolution: "Identity check underway", resolved: false });
});
