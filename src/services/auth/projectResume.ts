// A closed set of task markers, never an arbitrary redirect or contact data.
export function projectMarker(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  const carried = params.get("resume") || "";
  if (/^reno(?:-(fr|en)[012][01])?$/.test(carried)) return carried;
  const back = params.get("returnTo");
  if (back !== "/reno-bulles" && back !== "/reno-bulles#address") return "";
  try {
    const d = JSON.parse(sessionStorage.getItem("clara-dialogue-v1") || "null");
    const f = d?.facts;
    if (!d?.choices?.some((c: {value: string}) => c.value === "accountLogin")) return "reno";
    const en = f?.service === "Interior painting";
    if (!en && f?.service !== "Peinture intérieure") return "reno";
    const when = (en ? ["As soon as possible","Within a month","Later"] : ["Dès que possible","D’ici un mois","Plus tard"]).indexOf(f.timing);
    const scope = (en ? ["The whole house","A few rooms"] : ["Toute la maison","Quelques pièces"]).indexOf(f.projectScope);
    if (when >= 0 && scope >= 0) return "reno-" + (en ? "en" : "fr") + when + scope;
  } catch { /* Return to address selection even without browser storage. */ }
  return "reno";
}
export function resumeProject() {
  const marker = projectMarker();
  if (!marker) return false;
  try { localStorage.removeItem("unpro_return_to"); } catch { /* optional */ }
  window.location.replace("/reno-bulles" + (marker === "reno" ? "" : "?resume=" + marker) + "#address");
  return true;
}
export function needsSpaceChoice(roles: string[]) {
  return roles.includes("homeowner") && roles.includes("contractor") && !roles.includes("admin");
}
