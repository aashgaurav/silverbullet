import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPasswordUpdateParams,
  getPasswordMode,
  getPasswordUpdateFailure,
  submitPasswordUpdate,
  validatePasswordConfirmation,
} from "./profile-password.ts";
import { buildProfileUpdateData } from "./profile-update.ts";

test("passwordless accounts get the set-password state without an old-password input", () => {
  assert.deepEqual(getPasswordMode(false), {
    submitLabel: "Set password",
    description: "Add a password to your account for signing in. Clerk checks its configured password requirements. Use a unique password that you have not used elsewhere. Clerk may reject passwords found in known data breaches.",
    showCurrentPassword: false,
  });
  assert.deepEqual(buildPasswordUpdateParams(false, "", "new secret"), {
    newPassword: "new secret",
  });
});

test("password-enabled accounts can submit a blank current password for Clerk verification", () => {
  assert.equal(getPasswordMode(true).submitLabel, "Change password");
  assert.equal(getPasswordMode(true).showCurrentPassword, true);
  assert.match(getPasswordMode(true).description, /leave the current password blank/i);
  assert.match(getPasswordMode(true).description, /unique password/i);
  assert.doesNotMatch(getPasswordMode(true).description, /at least 12 characters/i);
  assert.deepEqual(buildPasswordUpdateParams(true, "", "new secret"), {
    newPassword: "new secret",
  });
});

test("a provided current password is sent unchanged to Clerk", () => {
  assert.deepEqual(buildPasswordUpdateParams(true, " current ", "new secret"), {
    currentPassword: " current ",
    newPassword: "new secret",
  });
});

test("confirmation rejects mismatched passwords and accepts an exact match", () => {
  assert.equal(validatePasswordConfirmation("different", "new secret"), "Passwords do not match.");
  assert.equal(validatePasswordConfirmation("new secret", "new secret"), true);
});

test("profile saves and password changes build separate API payloads", async () => {
  const profileData = buildProfileUpdateData({
    name: "Alex",
    dob: "",
    height: "",
    sex: "none",
    weightUnit: "kg",
    distanceUnit: "km",
    bodyMeasurementUnit: "cm",
    timezone: "UTC",
    weightGoal: "",
    dailyCalorieGoal: "2100",
    proteinGoal: "150",
    carbsGoal: "220",
    fatGoal: "70",
    defaultSets: "3",
    defaultReps: "10",
    defaultRestSeconds: "90",
  }, undefined, null);
  assert.equal(profileData.name, "Alex");
  assert.equal("currentPassword" in profileData, false);
  assert.equal("newPassword" in profileData, false);
  assert.equal("confirmPassword" in profileData, false);

  const account = { id: "user_1" };
  const calls = [];
  const updateWithReverification = async (...args) => {
    calls.push(args);
    return "updated";
  };

  const result = await submitPasswordUpdate(
    updateWithReverification,
    account,
    true,
    { currentPassword: "", newPassword: "new secret" },
  );

  assert.equal(result, "updated");
  assert.deepEqual(calls, [[account, { newPassword: "new secret" }]]);
  assert.deepEqual(Object.keys(calls[0][1]).sort(), ["newPassword"]);
  assert.equal("name" in calls[0][1], false);
});

test("Clerk current-password rejection is shown on the field when a value was provided", () => {
  const failure = getPasswordUpdateFailure({
    errors: [{ code: "form_password_incorrect", meta: { paramName: "currentPassword" } }],
  }, true);

  assert.equal(failure.field, "currentPassword");
  assert.match(failure.message, /could not be verified/i);
});

test("Clerk current-password rejection after a blank value gives a recovery-safe message", () => {
  const failure = getPasswordUpdateFailure({
    errors: [{ code: "form_password_incorrect", meta: { paramName: "currentPassword" } }],
  }, false);

  assert.equal(failure.field, undefined);
  assert.match(failure.message, /complete any verification/i);
});

test("Clerk breached-password rejections explain the reason and attach to the new-password field", () => {
  const failure = getPasswordUpdateFailure({
    errors: [{ code: "form_password_pwned", meta: { paramName: "password" } }],
  }, false);

  assert.equal(failure.field, "newPassword");
  assert.match(failure.message, /known data breach/i);
  assert.match(failure.message, /unique password/i);
});

test("other password-policy rejections show Clerk's specific guidance", () => {
  const failure = getPasswordUpdateFailure({
    errors: [{
      code: "form_password_validation_failed",
      meta: { paramName: "password" },
      longMessage: "Choose a unique password with at least 12 characters.",
    }],
  }, false);

  assert.equal(failure.field, "newPassword");
  assert.match(failure.message, /at least 12 characters/i);
});

test("password guidance is sanitized, bounded, and never repeats the rejected password", () => {
  const echoedPassword = "sensitive-new-password";
  const withControlCharacters = getPasswordUpdateFailure({
    errors: [{
      code: "form_password_validation_failed",
      meta: { paramName: "password" },
      longMessage: "Use a different\u0000password.",
    }],
  }, false, echoedPassword);
  assert.equal(withControlCharacters.message, "Use a different password.");

  const echoingError = getPasswordUpdateFailure({
    errors: [{
      code: "form_password_validation_failed",
      meta: { paramName: "password" },
      longMessage: "Do not use SENSITIVE-NEW-PASSWORD.",
    }],
  }, false, echoedPassword);
  assert.doesNotMatch(echoingError.message, new RegExp(echoedPassword));
  assert.equal(echoingError.message, "Clerk rejected this password. Choose a different, unique password and try again.");

  const oversizedError = getPasswordUpdateFailure({
    errors: [{
      code: "form_password_validation_failed",
      meta: { paramName: "password" },
      longMessage: "x".repeat(501),
    }],
  }, false);
  assert.equal(oversizedError.message, "Clerk rejected this password. Choose a different, unique password and try again.");
});

test("unknown and malformed Clerk exceptions are handled without exposing raw details", () => {
  for (const error of [new Error("sensitive provider response"), { errors: [null] }, null]) {
    const failure = getPasswordUpdateFailure(error, false);
    assert.equal(failure.field, undefined);
    assert.match(failure.message, /profile details are unchanged/i);
    assert.doesNotMatch(failure.message, /sensitive provider response/i);
  }
});

test("a rejected Clerk update remains a handled promise rejection for the form", async () => {
  const rejection = { errors: [{ code: "form_password_pwned", meta: { paramName: "password" } }] };
  await assert.rejects(
    submitPasswordUpdate(async () => { throw rejection; }, { id: "user_1" }, false, {
      currentPassword: "",
      newPassword: "weak",
    }),
    (error) => error === rejection,
  );
  assert.equal(getPasswordUpdateFailure(rejection, false).field, "newPassword");
});
