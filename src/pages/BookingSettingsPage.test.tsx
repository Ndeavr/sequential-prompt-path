import { expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import BookingSettingsPage from "./BookingSettingsPage";

const db = vi.hoisted(() => ({ id: "", types: [] as object[], write: vi.fn(), hours: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({useAuth: () => ({session:{user:{id:db.id}}})}));
vi.mock("@/hooks/useContractorPlan", () => ({useContractorPlan: () => ({canAccessBooking:false,isLoading:false})}));
vi.mock("@/components/booking/ClaraBookingPreferences", () => ({default: () => <div>Clara</div>}));
vi.mock("@/components/booking/RevenueAnalyticsDashboard", () => ({RevenueAnalyticsDashboard: () => <div>Analytics</div>}));
vi.mock("@/components/booking/PricingRulesManager", () => ({PricingRulesManager: () => <div>Pricing</div>}));
vi.mock("@/integrations/supabase/client", () => ({supabase:{functions:{invoke:async()=>({data:{connected:false}})},from:(table:string) => {
  const chain = {
    select: () => chain, eq: () => chain, data: [],
    single: async () => ({ data: { id:db.id } }),
    order: async () => ({data:db.types}),
    insert: (v:object) => { db.write("insert",table,v); return chain; },
    update: (v:object) => { db.write("update",table,v); return chain; },
    upsert: async (v:object) => { if(table==="booking_availability") db.hours(table,v); return {}; },
  };
  return chain;
}}}));
it.each(["painting","insulation","existing"])("free settings for %s",async id => {
  vi.clearAllMocks();
  db.id=id;
  db.types=id==="existing" ? [{id:"visit",title:"Inspection gratuite",duration_minutes:60}] : [];
  render(<HelmetProvider><BookingSettingsPage/></HelmetProvider>);
  await screen.findByText("Clara");
  expect(screen.queryByText(/Analytics|Pricing|Activer Réservation/)).toBeNull();
  expect((await screen.findByText("Connecter Google Agenda")).getAttribute("href")).toBe("/calendar/connect?role=contractor");
  fireEvent.change(screen.getByLabelText("Durée (min)"), {target:{value:"75"}});
  fireEvent.click(screen.getByText("Sauvegarder tout"));
  await waitFor(()=>expect(db.hours).toHaveBeenCalledOnce());
  expect(db.write).toHaveBeenCalledOnce();
  expect(db.write).toHaveBeenCalledWith(id==="existing"?"update":"insert","booking_appointment_types",expect.objectContaining({duration_minutes:75}));
  expect(db.hours.mock.calls[0][1][0].contractor_id).toBe(id);
});
