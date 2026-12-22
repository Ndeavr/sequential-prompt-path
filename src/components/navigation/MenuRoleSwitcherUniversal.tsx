/**
 * UNPRO — Universal Role Switcher
 */
import { useNavigationContext } from "@/hooks/useNavigationContext";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { personaLabels } from "@/config/navigationConfig";
import type { UserRole } from "@/types/navigation";
import { useAuth } from "@/hooks/useAuth";
import { roleHomePath, ROLE_LABELS } from "@/services/navigation/roleHome";
import { writeChosenActiveRole } from "@/services/auth/activeRole";
import { Home, Briefcase, Building, Check, Shield, Users } from "lucide-react";

const roleIcons: Record<string, React.ElementType> = {
  homeowner: Home,
  contractor: Briefcase,
  partner: Building,
  admin: Shield,
  affiliate: Users,
};

const switchableRoles: UserRole[] = ["homeowner", "contractor", "partner"];

interface Props {
  onSwitch?: () => void;
}

export default function MenuRoleSwitcherUniversal({ onSwitch }: Props) {
  const { activeRole, setActiveRole } = useNavigationContext();
  const { roles, user } = useAuth();
  const choices: string[] = [...switchableRoles];
  if (roles.includes("affiliate")) choices.push("affiliate");
  if (roles.includes("admin") && user && (
    (user.id === "cf5b80c2-8f4d-41f1-8204-66b6cf03b68c" && user.email_confirmed_at) ||
    (user.id === "5de1e64d-135f-4237-b45c-eaf82f3bf764" && user.phone_confirmed_at)
  )) choices.push("admin");
  const { lang } = useLanguage();

  return (
    <div className="space-y-1">
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-1 mb-1.5">
        {lang === "en" ? "Switch role" : "Changer de rôle"}
      </p>
      {choices.map((role) => {
        const persona = personaLabels[role as UserRole] ?? ROLE_LABELS[role];
        const Icon = roleIcons[role] || Home;
        const isActive = window.location.pathname === "/espaces" ? false : window.location.pathname.startsWith("/affiliate") ? role === "affiliate" : activeRole === role;

        return (
          <button
            key={role}
            onClick={() => {
              if (role === "affiliate") writeChosenActiveRole(role, user?.id);
              else setActiveRole(role as UserRole);
              onSwitch?.();
              if (role === "partner") window.location.assign("/condo");
              else if (role === "contractor" && !roles.includes(role)) window.location.assign("/entrepreneurs");
              else if (role === "homeowner" && !roles.includes(role)) window.location.assign("/proprietaires");
              else window.location.assign(roleHomePath(role));
            }}
            className={`w-full flex items-center gap-2.5 min-h-12 px-3 py-2 rounded-xl text-left transition-colors ${
              isActive
                ? "bg-primary/10 text-foreground"
                : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            }`}
          >
            <Icon className={`w-4 h-4 ${isActive ? "text-primary" : ""}`} />
            <span className="text-sm font-medium flex-1">
              {lang === "en" ? persona.en : persona.fr}
            </span>
            {isActive && <Check className="w-3.5 h-3.5 text-primary" />}
          </button>
        );
      })}
    </div>
  );
}
