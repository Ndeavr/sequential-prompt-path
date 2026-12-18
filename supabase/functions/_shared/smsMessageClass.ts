import type { MessageClass } from "./sendWindow.ts";

// Keep the booking notification's send window aligned with its transactional purpose.
export function classifyMessage(type: string, templateKey?: string): MessageClass {
  if (type === "transactional" && templateKey === "painting_appointment_request") return "transactional";
  switch (type) {
    case "otp":
    case "test":
      return "transactional";
    case "founder":
      return "system_alert";
    case "reengagement":
    case "onboarding":
      return "followup";
    case "outreach":
    default:
      return "prospection";
  }
}
