/** Frontend mirror only. The Edge Function must enforce these checks again. */
export const canConfirmAppointment = (
  role: "homeowner" | "contractor",
  status: string,
  homeownerConfirmed = false,
  contractorConfirmed = false,
): boolean => {
  if (role === "contractor") {
    return !contractorConfirmed && ["requested", "scheduled", "reschedule_requested"].includes(status);
  }
  // A request is not an appointment. A homeowner may acknowledge only a
  // contractor-confirmed appointment, never a pending or cancelled request.
  return contractorConfirmed && !homeownerConfirmed && ["confirmed", "scheduled"].includes(status);
};
