export type PrivacyReviewStatus = "RECEIVED" | "IN_PROGRESS" | "COMPLETED" | "REJECTED";

export function planPrivacyReview(current: PrivacyReviewStatus, input: { status: PrivacyReviewStatus; resolution?: string }) {
  if (current === "COMPLETED" || current === "REJECTED") throw new Error("PRIVACY_REQUEST_CLOSED");
  if (current !== "RECEIVED" && current !== "IN_PROGRESS") throw new Error("PRIVACY_STATUS_INVALID");
  if (input.status === "RECEIVED") throw new Error("PRIVACY_STATUS_INVALID");
  if (input.status === "COMPLETED" && !input.resolution?.trim()) throw new Error("PRIVACY_RESOLUTION_REQUIRED");
  return {
    status: input.status,
    resolution: input.resolution?.trim() || null,
    resolved: input.status === "COMPLETED" || input.status === "REJECTED",
  } as const;
}
