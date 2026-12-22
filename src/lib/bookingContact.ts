type BookingProfile = {
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  salutation?: string | null;
};

export function bookingContact(p: BookingProfile, verifiedEmail = "", verifiedPhone = "") {
  const full = p.full_name?.trim().replace(/\s+/g, " ") || "";
  let first = p.first_name?.trim() || "";
  let last = p.last_name?.trim() || "";
  if (!first && !last) {
    const [given, ...family] = full.split(" ");
    first = given;
    last = family.join(" ");
  } else if (first && !last && full.startsWith(first + " ")) last = full.slice(first.length + 1);
  else if (last && !first && full.endsWith(" " + last)) first = full.slice(0, -last.length - 1);
  const title = p.salutation?.trim().toLowerCase().replace(/\.$/, "") || "";
  const salutation = ["m","mr","monsieur"].includes(title) ? "M." :
    ["mme","mrs","ms","madame"].includes(title) ? "Mme" : "";
  const email = [verifiedEmail, p.email].map(x => x?.trim() || "")
    .find(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) && !/@phone\.unpro\.ca$/i.test(x)) || "";
  return {first, last, salutation, email, phone: verifiedPhone || p.phone?.trim() || ""};
}

export function bookingGreeting(title: string, first: string, last: string, en: boolean) {
  const name = title && last.trim() ? (en ? (title === "Mme" ? "Ms." : "Mr.") : title) + " " + last.trim() : first.trim();
  return (en ? "Hello" : "Bonjour") + (name ? " " + name : "") + "!";
}
