export type PasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export type PasswordUpdateParams = {
  currentPassword?: string;
  newPassword: string;
};

export type PasswordErrorField = "currentPassword" | "newPassword";

export function getPasswordMode(passwordEnabled: boolean) {
  return passwordEnabled
    ? {
        submitLabel: "Change password",
        description: "Change your SilverBullet sign-in password. Leave the current password blank if you need Clerk to verify your signed-in session. Use a unique password that you have not used elsewhere. Clerk checks its configured password requirements and may reject passwords found in known data breaches.",
        showCurrentPassword: true,
      }
    : {
        submitLabel: "Set password",
        description: "Add a password to your account for signing in. Clerk checks its configured password requirements. Use a unique password that you have not used elsewhere. Clerk may reject passwords found in known data breaches.",
        showCurrentPassword: false,
      };
}

export function buildPasswordUpdateParams(
  passwordEnabled: boolean,
  currentPassword: string,
  newPassword: string,
): PasswordUpdateParams {
  return {
    ...(passwordEnabled && currentPassword.length > 0 ? { currentPassword } : {}),
    newPassword,
  };
}

export function validatePasswordConfirmation(
  confirmation: string,
  newPassword: string,
): true | string {
  return confirmation === newPassword || "Passwords do not match.";
}

export async function submitPasswordUpdate<User, Result>(
  updateWithReverification: (user: User, params: PasswordUpdateParams) => Promise<Result>,
  user: User,
  passwordEnabled: boolean,
  values: Pick<PasswordFormValues, "currentPassword" | "newPassword">,
): Promise<Result> {
  return updateWithReverification(
    user,
    buildPasswordUpdateParams(passwordEnabled, values.currentPassword, values.newPassword),
  );
}

function getPasswordErrorField(error: unknown): PasswordErrorField | undefined {
  if (typeof error !== "object" || error === null || !("errors" in error) || !Array.isArray(error.errors)) {
    return undefined;
  }

  const details = error.errors
    .filter((item): item is { code?: unknown; meta?: { paramName?: unknown } } =>
      typeof item === "object" && item !== null,
    )
    .map((item) => `${String(item.code ?? "")} ${String(item.meta?.paramName ?? "")}`.toLowerCase())
    .join(" ");

  if (/current.?password|incorrect.?password|form_password_incorrect/.test(details)) {
    return "currentPassword";
  }
  if (/password/.test(details)) return "newPassword";
  return undefined;
}

function isPasswordFoundInBreach(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("errors" in error) || !Array.isArray(error.errors)) {
    return false;
  }
  return error.errors.some((item) =>
    typeof item === "object" &&
    item !== null &&
    "code" in item &&
    item.code === "form_password_pwned",
  );
}

function getClerkPasswordGuidance(error: unknown, rejectedPassword: string): string | undefined {
  if (typeof error !== "object" || error === null || !("errors" in error) || !Array.isArray(error.errors)) {
    return undefined;
  }

  for (const item of error.errors) {
    if (typeof item !== "object" || item === null) continue;
    const code = "code" in item ? String(item.code ?? "").toLowerCase() : "";
    const paramName =
      "meta" in item && typeof item.meta === "object" && item.meta !== null && "paramName" in item.meta
        ? String(item.meta.paramName ?? "").toLowerCase()
        : "";
    const longMessage = "longMessage" in item ? item.longMessage : undefined;
    if (!(/password/.test(code) || /password/.test(paramName)) || typeof longMessage !== "string") {
      continue;
    }

    const guidance = longMessage.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    if (
      !guidance ||
      guidance.length > 500 ||
      (rejectedPassword && guidance.toLowerCase().includes(rejectedPassword.toLowerCase()))
    ) {
      continue;
    }
    return guidance;
  }
  return undefined;
}

export function getPasswordUpdateFailure(
  error: unknown,
  currentPasswordWasProvided: boolean,
  rejectedPassword = "",
): { field?: PasswordErrorField; message: string } {
  const field = getPasswordErrorField(error);
  if (field === "currentPassword" && currentPasswordWasProvided) {
    return {
      field,
      message: "That current password could not be verified. Check it and try again.",
    };
  }
  if (field === "currentPassword") {
    return {
      message: "Clerk could not verify this password update. Try again and complete any verification it requests, or enter your current password.",
    };
  }
  if (field === "newPassword") {
    const providerGuidance = getClerkPasswordGuidance(error, rejectedPassword);
    return {
      field,
      message: isPasswordFoundInBreach(error)
        ? "Clerk rejected this password because it appears in a known data breach. Choose a unique password you have not used elsewhere."
        : providerGuidance ?? "Clerk rejected this password. Choose a different, unique password and try again.",
    };
  }
  return {
    message: currentPasswordWasProvided
      ? "Clerk could not update your password. Check your connection and account password settings, then try again. Your profile details are unchanged."
      : "Clerk could not complete this password reset. Try again and finish any verification it requests, or enter your current password. Your profile details are unchanged.",
  };
}
