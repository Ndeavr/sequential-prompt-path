import { beforeEach, describe, expect, it } from "vitest";
import {
  pickDefaultRole,
  readChosenActiveRole,
  resolveActiveRole,
  writeChosenActiveRole,
} from "@/services/auth/activeRole";
import { isGenericRoleHome } from "@/services/navigation/roleHome";
import { resolveReturnDestination, saveReturnPath } from "@/lib/authReturn";

const ALL = ["homeowner", "affiliate", "contractor", "admin"];
const USER = "user-a";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/login");
});

describe("rôle actif d'un compte multi-rôle", () => {
  it("sans choix mémorisé : admin > contractor > homeowner > affiliate", () => {
    expect(resolveActiveRole(ALL)).toBe("admin");
    expect(resolveActiveRole(["affiliate", "homeowner", "contractor"])).toBe("contractor");
    expect(resolveActiveRole(["affiliate", "homeowner"])).toBe("homeowner");
    expect(resolveActiveRole(["affiliate"])).toBe("affiliate");
  });

  it("un rôle explicitement choisi n'est jamais écrasé", () => {
    expect(resolveActiveRole(ALL, "contractor")).toBe("contractor");
    expect(resolveActiveRole(ALL, "homeowner")).toBe("homeowner");
    expect(resolveActiveRole(ALL, "affiliate")).toBe("affiliate");
  });

  it("un choix que le compte ne détient pas est ignoré", () => {
    expect(resolveActiveRole(["homeowner"], "admin")).toBe("homeowner");
    expect(resolveActiveRole(["contractor", "homeowner"], "admin")).toBe("contractor");
  });

  it("les comptes mono-rôle et sans rôle sont inchangés", () => {
    expect(pickDefaultRole(["homeowner"])).toBe("homeowner");
    expect(pickDefaultRole(["contractor"])).toBe("contractor");
    expect(pickDefaultRole(["partner", "homeowner"])).toBe("partner");
    expect(pickDefaultRole([])).toBeNull();
  });

  it("le choix est persisté pour son utilisateur seulement", () => {
    writeChosenActiveRole("contractor", USER);
    expect(readChosenActiveRole(USER)).toBe("contractor");
    expect(readChosenActiveRole("user-b")).toBeNull();
  });

  it("un mode invité laissé en mémoire ne devient pas un choix du compte", () => {
    writeChosenActiveRole("homeowner", null);
    expect(readChosenActiveRole(USER)).toBeNull();
    expect(resolveActiveRole(ALL, readChosenActiveRole(USER))).toBe("admin");
  });
});

describe("destination après connexion", () => {
  it("multi-rôle sans choix : espace admin, jamais le tableau propriétaire", () => {
    const role = resolveActiveRole(ALL, readChosenActiveRole(USER));
    expect(resolveReturnDestination({ role, isAdmin: true })).toBe("/admin");
  });

  it("un ancien retour vers /dashboard n'écrase pas le rôle actif", () => {
    saveReturnPath("/dashboard", "protected_route");
    expect(resolveReturnDestination({ role: "admin", isAdmin: true })).toBe("/admin");
    expect(resolveReturnDestination({ role: "contractor", isAdmin: false })).toBe("/join/profile");
  });

  it("le rôle propriétaire explicitement choisi ouvre le tableau propriétaire", () => {
    writeChosenActiveRole("homeowner", USER);
    const role = resolveActiveRole(ALL, readChosenActiveRole(USER));
    expect(resolveReturnDestination({ role, isAdmin: true })).toBe("/dashboard");
  });

  it("une page précise demandée avant la connexion reste honorée", () => {
    saveReturnPath("/dashboard/properties/abc/passport", "protected_route");
    expect(resolveReturnDestination({ role: "admin", isAdmin: true })).toBe("/dashboard/properties/abc/passport");
  });

  it("seules les racines d'espace sont génériques", () => {
    expect(isGenericRoleHome("/dashboard")).toBe(true);
    expect(isGenericRoleHome("/dashboard/")).toBe(true);
    expect(isGenericRoleHome("/admin?tab=1")).toBe(true);
    expect(isGenericRoleHome("/dashboard/properties")).toBe(false);
    expect(isGenericRoleHome(null)).toBe(false);
  });
});
