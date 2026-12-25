// Vérification Stripe TEST (aucun débit, aucune donnée client) du contrat du 25 déc. 2026 :
// forfait payant = une seule ligne, taxes par ligne, aucune ligne 350 $, session expirée aussitôt.
import "https://deno.land/std@0.224.0/dotenv/load.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ensureQuebecTaxRates } from "../_shared/entry350Tax.ts";
import { PLAN_PRESENCE_SESSION_METADATA, PLAN_PRESENCE_STRIPE_NOTE, planFirstPaymentCents } from "../_shared/annualPresence.ts";
import { attachCheckoutSession, liveReservationDeps } from "../_shared/checkoutReservation.ts";

Deno.test("Stripe TEST : forfait 500 $/mois → 574,88 $ aujourd'hui, une ligne, Présence incluse sans frais", async () => {
  const key = Deno.env.get("STRIPE_TEST_SECRET_KEY") ?? "";
  assert(key.startsWith("sk_test_"), "STRIPE_TEST_SECRET_KEY (mode test) requis pour cette vérification");
  const stripe = new Stripe(key, { apiVersion: "2025-08-27.basil" });
  const taxRates = await ensureQuebecTaxRates(stripe);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    locale: "fr",
    customer_email: "e2e+plan-presence@unpro.ca",
    line_items: [{ price_data: { currency: "cad", recurring: { interval: "month" }, unit_amount: 50000, product_data: { name: "UNPRO Plan Croissance" } }, quantity: 1, tax_rates: taxRates }],
    metadata: { ...PLAN_PRESENCE_SESSION_METADATA, guaranteed_appointments: "3", appointment_period: "month", test_mode: "true", synthetic: "true" },
    custom_text: { submit: { message: `Forfait de rendez-vous mensuel : 3 rendez-vous qualifiés exclusifs inclus par mois. ${PLAN_PRESENCE_STRIPE_NOTE}` } },
    success_url: "https://unpro.ca/entrepreneur/plan-personnalise/test?checkout=success",
    cancel_url: "https://unpro.ca/entrepreneur/plan-personnalise/test?checkout=canceled",
  } as never);
  try {
    assertEquals(session.livemode, false);
    assertEquals(session.amount_subtotal, 50000);
    assertEquals(session.amount_total, planFirstPaymentCents(50000).total);
    assertEquals(session.amount_total, 57488);
    assertEquals(session.total_details?.amount_tax, 7488);
    const lines = await stripe.checkout.sessions.listLineItems(session.id, { limit: 10 });
    assertEquals(lines.data.length, 1);
    assertEquals(lines.data[0].price?.type, "recurring");
    assertEquals(session.metadata?.annual_presence, "bundled_with_plan");
    assertEquals(session.metadata?.annual_presence_cents, "0");
    console.log("stripe_test_session", JSON.stringify({ id_prefix: session.id.slice(0, 12), livemode: session.livemode, amount_subtotal: session.amount_subtotal, amount_total: session.amount_total, tax: session.total_details?.amount_tax, lines: lines.data.length, payment_status: session.payment_status }));
  } finally {
    const expired = await stripe.checkout.sessions.expire(session.id);
    assertEquals(expired.status, "expired");
    assertEquals(expired.payment_status, "unpaid");
  }
});

Deno.test("client réel : le rattachement ne plante plus (réponse refusée lisible, aucune écriture)", async () => {
  const url = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("VITE_SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ?? "";
  assert(url && anon, "URL et clé publique requises");
  // Clé publique : la fonction SQL est réservée au service → refus, donc aucune écriture.
  const db = createClient(url, anon);
  let expireCalls = 0;
  const deps = liveReservationDeps(db, { checkout: { sessions: {
    retrieve: () => Promise.resolve({ id: "cs_test_synthetic", status: "expired", payment_status: "unpaid" }),
    expire: () => { expireCalls++; return Promise.resolve({ id: "cs_test_synthetic", status: "expired", payment_status: "unpaid" }); },
  } } }, { contractorId: "00000000-0000-0000-0000-000000000000", stripeMode: "test", kind: "plan", includesPresence: false, quoteId: null, fingerprint: "f".repeat(64) });
  const res = await attachCheckoutSession(deps, "00000000-0000-0000-0000-000000000000", { id: "cs_test_synthetic", status: "open", url: "https://example.test" });
  assertEquals(res.ok, false);
  assertEquals(expireCalls, 1);
});
