/**
 * BottomDockGlass — iOS-inspired glass dock with central glowing Clara orb.
 * Mobile-only (lg:hidden). 4 tabs (2 left + 2 right) + centered Clara orb.
 * Menus are role-aware: homeowner, contractor, admin.
 */
import { Link, useLocation } from "react-router-dom";
import {
  Home,
  TrendingUp,
  User,
  Sparkles,
  Wrench,
  FolderKanban,
  Inbox,
  CalendarDays,
  Activity,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";
import { useNavigationContext } from "@/hooks/useNavigationContext";
import "@/styles/unicorn-theme.css";

interface Item {
  label: string;
  to: string;
  icon: LucideIcon;
}

type RoleMenu = { left: [Item, Item]; right: [Item, Item] };

function getMenu(role: string | undefined): RoleMenu {
  if (role === "contractor") {
    return {
      left: [
        { label: "Tableau", to: "/pro", icon: Home },
        { label: "Leads", to: "/pro/leads", icon: Inbox },
      ],
      right: [
        { label: "Agenda", to: "/pro/appointments", icon: CalendarDays },
        { label: "Profil", to: "/pro/account", icon: User },
      ],
    };
  }
  if (role === "admin") {
    return {
      left: [
        { label: "Ops", to: "/admin/operations", icon: Activity },
        { label: "Croissance", to: "/admin/growth", icon: TrendingUp },
      ],
      right: [
        { label: "Système", to: "/admin", icon: Settings2 },
        { label: "Profil", to: "/dashboard/account", icon: User },
      ],
    };
  }
  // homeowner (default)
  return {
    left: [
      { label: "Accueil", to: "/", icon: Home },
      { label: "Maison", to: "/dashboard", icon: Wrench },
    ],
    right: [
      { label: "Projets", to: "/dashboard/projects", icon: FolderKanban },
      { label: "Profil", to: "/dashboard/account", icon: User },
    ],
  };
}

export default function BottomDockGlass() {
  const { pathname } = useLocation();
  const { openAlex } = useAlexVoice();
  const { activeRole } = useNavigationContext();

  const { left, right } = getMenu(activeRole);

  const current = [...left, ...right]
    .filter(({ to }) => pathname === to || (to !== "/" && pathname.startsWith(to + "/")))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const cell = "flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium leading-4 transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-sky-300";

  const Tab = ({ item }: { item: Item }) => {
    const active = current === item;
    const Icon = item.icon;
    return (
      <Link
        to={item.to}
        aria-current={active ? "page" : undefined}
        className={cell}
        style={{ color: active ? "#91d8ff" : "#d6dfef" }}
      >
        <span className={`grid h-8 w-10 place-items-center rounded-xl ${active ? "bg-sky-400/15" : ""}`}>
          <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
        </span>
        <span className="max-w-full truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Navigation mobile"
      data-bottom-dock="glass"
      className="lg:hidden fixed inset-x-0 bottom-0 z-50 pointer-events-none pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto mb-2 max-w-md px-2">
        <div
          className="pointer-events-auto grid grid-cols-5 rounded-[20px] border border-white/15 backdrop-blur-xl"
          style={{
            background: "linear-gradient(165deg, rgba(21,37,65,.97), rgba(6,14,33,.98))",
            boxShadow: "0 5px 18px #02081733, inset 0 1px 0 #ffffff0d",
          }}
        >
          <Tab item={left[0]} />
          <Tab item={left[1]} />
          <button
            type="button"
            onClick={() => openAlex("home_dock")}
            aria-label="Parler à Clara"
            className={cell}
            style={{ color: "#a5ddff" }}
          >
            <span
              className="grid h-8 w-8 place-items-center rounded-full text-white"
              style={{
                background: "linear-gradient(145deg, #54caff, #206aff 55%, #2344cb)",
                boxShadow: "0 0 14px #258aff55, inset 0 1px 2px #ffffff66",
              }}
            >
              <Sparkles size={18} strokeWidth={2.1} />
            </span>
            <span className="font-semibold">Clara</span>
          </button>
          <Tab item={right[0]} />
          <Tab item={right[1]} />
        </div>
      </div>
    </nav>
  );
}
