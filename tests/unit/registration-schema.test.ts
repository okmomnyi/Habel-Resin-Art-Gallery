import assert from "node:assert/strict";
import test from "node:test";
import { registrationSchema } from "../../src/modules/identity/registration-schema.ts";

const validRegistration = {
  name: "Gallery Customer",
  email: "customer@example.com",
  password: "Long-enough-passphrase-1",
  confirmPassword: "Long-enough-passphrase-1",
};

test("registration accepts matching password confirmation", () => {
  assert.equal(registrationSchema.safeParse(validRegistration).success, true);
});

test("registration rejects mismatched password confirmation", () => {
  const result = registrationSchema.safeParse({ ...validRegistration, confirmPassword: "Different-password-2" });

  assert.equal(result.success, false);
  if (!result.success) assert.deepEqual(result.error.flatten().fieldErrors.confirmPassword, ["Passwords do not match"]);
});

test("registration requires a full length confirmation password", () => {
  const result = registrationSchema.safeParse({ ...validRegistration, confirmPassword: "short" });

  assert.equal(result.success, false);
});
