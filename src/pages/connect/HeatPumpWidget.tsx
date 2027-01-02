import HeatPumpRevenueSimulator from "@/components/entrepreneur/HeatPumpRevenueSimulator";
import "@/pages/entrepreneur/thermopompes.css";

/** Same simulator and styles as the heat pump page; only the surrounding page is left out. */
export default function HeatPumpWidget({ lang, planHref, onOpen }: { lang: "fr" | "en"; planHref: string; onOpen: () => void }) {
  return <div className="utp"><HeatPumpRevenueSimulator lang={lang} planHref={planHref} onClaraDraft={onOpen} /></div>;
}
