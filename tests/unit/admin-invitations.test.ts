import assert from "node:assert/strict";
import test from "node:test";
import { acceptInviteSchema, isStudioOwner, sendInviteSchema } from "../../src/modules/identity/admin-invitation-policy.ts";

test("team management requires the configured owner, administrator role and a verified second factor", () => {
  const owner = { userId: "owner-id", role: "ADMIN" as const, secondFactorVerified: true };
  assert.equal(isStudioOwner(owner, owner.userId), true);
  assert.equal(isStudioOwner(owner, ""), false);
  assert.equal(isStudioOwner(owner, "another-user"), false);
  assert.equal(isStudioOwner({ ...owner, secondFactorVerified: false }, owner.userId), false);
  assert.equal(isStudioOwner({ ...owner, role: "CUSTOMER" }, owner.userId), false);
  assert.equal(isStudioOwner(null, owner.userId), false);
});

test("invite acceptance uses the bound email, never a caller-selected role or destination", () => {
  const token = "x".repeat(43);
  const existing = { account: "existing", token, password: "current password" };
  assert.equal(sendInviteSchema.parse({ email: "  Recipient@Example.com " }).email, "recipient@example.com");
  assert.equal(acceptInviteSchema.safeParse(existing).success, true);
  assert.equal(acceptInviteSchema.safeParse({ ...existing, email: "other@example.com" }).success, false);
  assert.equal(acceptInviteSchema.safeParse({ ...existing, role: "ADMIN" }).success, false);
  assert.equal(acceptInviteSchema.safeParse({ ...existing, password: "" }).success, false);
  const fresh = { account: "new", name: "Gallery Admin", token, password: "my long test password", confirmPassword: "my long test password" };
  assert.equal(acceptInviteSchema.safeParse(fresh).success, true);
  assert.equal(acceptInviteSchema.safeParse({ ...fresh, confirmPassword: "different" }).success, false);
  assert.equal(acceptInviteSchema.safeParse({ ...fresh, password: "short", confirmPassword: "short" }).success, false);
});
