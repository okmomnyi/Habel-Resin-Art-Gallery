export type RegistrationResult =
  | { status: "created"; emailDelivery: "sent" | "failed" | "unavailable" }
  | { status: "verification_resent"; emailDelivery: "sent" | "failed" | "unavailable" }
  | { status: "already_registered"; emailDelivery: "not_attempted" };

export function registrationResultMessage(result: RegistrationResult): string {
  if (result.status === "already_registered") {
    return "An account already exists for this email. No new account was created and no activation email was sent. Sign in or reset your password.";
  }

  if (result.status === "verification_resent") {
    return result.emailDelivery === "sent"
      ? "This account already exists and still needs activation. We sent a fresh activation email."
      : "This account already exists and still needs activation, but we could not send the email. Sign in to request another link later.";
  }

  return result.emailDelivery === "sent"
    ? "Your account was created and the activation email was sent. Check your inbox and spam folder."
    : "Your account was created, but we could not send the activation email. Sign in and request a new link from your account, or try again later.";
}
