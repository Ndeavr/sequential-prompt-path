/**
 * Suivi commercial — exclusion, dedupe, conversion and "prepared ≠ sent" rules.
 * Synthetic data only (public repository: no real contact details).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildFollowupPatch, buildRegistry, buildSalesDataset, classifyDelivery, computeKpis, contactExclusion,
  myDay, phoneKey, workList,
  type ContractorLeadRow, type HomeownerLeadRow, type SalesInput,
} from "@/lib/salesFollowup/model";

const lead = (o: Partial<ContractorLeadRow> & { id: string }): ContractorLeadRow => ({
  source_type: "verified_import", source_label: null, company_name: `Entreprise ${o.id}`, business_name: null,
  full_name: null, first_name: null, last_name: null, email: null, email_normalized: null, phone: null,
  mobile_phone: null, phone_e164: null, phone_normalized: null, phone_original: null, website_normalized: null,
  official_domain: null, company_name_normalized: null, city: null, category_primary: null, trade: null,
  lead_status: "new", contact_status: null, pipeline_status: null, data_status: "needs_enrichment",
  priority_level: "LOW", payment_status: "none", profile_status: null, paid_at: null, profile_active_at: null,
  assigned_admin_id: null, assigned_affiliate_id: null, next_follow_up_at: null, last_contacted_at: null,
  do_not_contact: false, unsubscribed_at: null, archived_at: null, archived_reason: null, contractor_id: null,
  source_prospect_id: null, created_by: null, metadata_json: {}, created_at: "2026-11-01T10:00:00Z", updated_at: null,
  ...o,
});

const home = (o: Partial<HomeownerLeadRow> & { id: string }): HomeownerLeadRow => ({
  owner_profile_id: "owner-1", property_id: "prop-1", lead_type: "contractor", city: "Laval", intent: "improve_home",
  project_category: "peinture", specialty_needed: null, urgency: null, status: "matched", matching_status: "matched",
  assigned_contractor_id: null, booked_at: null, payload: { source: "reno_bulles" }, created_at: "2026-12-01T10:00:00Z", ...o,
});

const input = (o: Partial<SalesInput>): SalesInput => ({
  contractorLeads: [], homeownerLeads: [], projectRequests: [], adminUserIds: [], profiles: [], contractors: [],
  appointments: [], contactEvidence: [], verifiedPayments: {},
  actors: [
    { user_id: null, email: "Interne.Test@Example.com ", phone: null, company_name: null, is_active: true },
    { user_id: null, email: null, phone: "15145550101", company_name: null, is_active: true },
    { user_id: null, email: "ancien@example.com", phone: null, company_name: null, is_active: false },
  ],
  ...o,
});

describe("exclusions internes", () => {
  const reg = buildRegistry(input({}).actors);

  it.each(["514-555-0101", "+1 (514) 555-0101", "1 514 555 0101", "5145550101", "+15145550101", "514.555.0101"])(
    "reconnaît le téléphone interne écrit « %s »", (p) => {
      expect(phoneKey(p)).toBe("5145550101");
      expect(contactExclusion(reg, { phones: [p] })).toBe("internal_actor");
    });

  it.each(["interne.test@example.com", "INTERNE.TEST@EXAMPLE.COM", "  Interne.Test@example.com"])(
    "reconnaît le courriel interne « %s » sans tenir compte de la casse", (e) => {
      expect(contactExclusion(reg, { emails: [e] })).toBe("internal_actor");
    });

  it("ignore un acteur désactivé et un numéro voisin", () => {
    expect(contactExclusion(reg, { emails: ["ancien@example.com"] })).toBeNull();
    expect(contactExclusion(reg, { phones: ["514-555-0102"] })).toBeNull();
  });

  it("retire tests, comptes d'essai, fiches fictives et coordonnées internes des listes ET des indicateurs", () => {
    const { records, audit } = buildSalesDataset(input({
      contractorLeads: [
        lead({ id: "real", email: "client@exemple.ca", contractor_id: "c-real" }),
        lead({ id: "phone", mobile_phone: "(514) 555-0101", contractor_id: "c-int" }),
        lead({ id: "mail", email_normalized: "interne.test@example.com" }),
        lead({ id: "flag", metadata_json: { is_test: true } }),
        lead({ id: "status", lead_status: "internal_test" }),
        lead({ id: "qa", email: "e2e+abc@unpro.ca" }),
        lead({ id: "seed", data_status: "archived_placeholder", archived_at: "2026-10-01T00:00:00Z" }),
      ],
      contractors: [
        { id: "c-real", user_id: null, business_name: "A", account_status: "active", activation_status: "active", is_published: true, published_at: "2026-11-05T00:00:00Z", created_at: "2026-11-02T00:00:00Z" },
        { id: "c-int", user_id: null, business_name: "B", account_status: "active", activation_status: "active", is_published: true, published_at: "2026-11-05T00:00:00Z", created_at: "2026-11-02T00:00:00Z" },
      ],
      verifiedPayments: { "c-int": { date: "2026-11-06", cents: 35000 } },
    }));
    expect(records.map((r) => r.source.id)).toEqual(["real"]);
    expect(audit.excluded).toEqual({ internal_actor: 2, test_flag: 2, qa_account: 1, placeholder: 1, internal_account: 0 });
    expect(audit.excludedTotal).toBe(6);
    const k = computeKpis(records);
    expect(k.entrepreneurs).toBe(1);
    expect(k.payments).toBe(0); // le paiement de la fiche interne ne compte jamais
    expect(k.profiles).toBe(1);
  });

  it("exclut les demandes d'un compte administrateur et les demandes synthétiques", () => {
    const { records, audit } = buildSalesDataset(input({
      adminUserIds: ["admin-1"],
      homeownerLeads: [
        home({ id: "h-admin", owner_profile_id: "admin-1" }),
        home({ id: "h-synth", owner_profile_id: "owner-2", payload: { source: "audit_synthetic", test: "true" } }),
        home({ id: "h-real", owner_profile_id: "owner-3" }),
      ],
    }));
    expect(records.map((r) => r.source.id)).toEqual(["h-real"]);
    expect(audit.excluded.internal_account).toBe(1);
    expect(audit.excluded.test_flag).toBe(1);
  });
});

describe("doublons", () => {
  it("regroupe par identifiant lié, courriel, téléphone, domaine et entreprise + ville, en gardant les fiches d'origine", () => {
    const { records, audit } = buildSalesDataset(input({
      contractorLeads: [
        lead({ id: "a1", email: "Info@Toiture.ca", updated_at: "2026-11-02T00:00:00Z" }),
        lead({ id: "a2", email_normalized: "info@toiture.ca", phone: "450 555 0199" }),
        lead({ id: "a3", phone_e164: "+14505550199", source_prospect_id: "p-9" }),
        lead({ id: "a4", metadata_json: { contractor_prospect_id: "p-9" }, official_domain: "https://www.toiture.ca/contact" }),
        lead({ id: "a5", website_normalized: "toiture.ca" }),
        lead({ id: "b1", company_name: "Plomberie Été", city: "Québec" }),
        lead({ id: "b2", company_name: "PLOMBERIE ETE", city: "quebec" }),
        lead({ id: "c1", company_name: "Plomberie Été", city: "Laval" }),
        lead({ id: "d1", website_normalized: "facebook.com" }),
        lead({ id: "d2", website_normalized: "facebook.com" }),
      ],
    }));
    expect(records).toHaveLength(5);
    const merged = records.find((r) => r.sources.length === 5)!;
    expect(merged.sources.map((s) => s.id).sort()).toEqual(["a1", "a2", "a3", "a4", "a5"]);
    expect(merged.prospectIds).toEqual(["p-9"]);
    expect(audit.duplicatesMerged).toBe(5);
    expect(audit.duplicateGroups).toBe(2);
  });

  it("ne regroupe pas des entreprises différentes qui partagent le courriel ou le téléphone d'un intermédiaire", () => {
    const { records, audit } = buildSalesDataset(input({
      contractorLeads: ["Toiture Nord", "Peinture Sud", "Plomberie Est", "Fenêtres Ouest"].map((n, i) =>
        lead({ id: `s${i}`, company_name: n, city: `Ville ${i}`, email: "contact@courtier.example", phone: "438-555-0142", website_normalized: "courtier.example" })),
    }));
    expect(records).toHaveLength(4);
    expect(audit.duplicatesMerged).toBe(0);
    expect(audit.sharedContactsIgnored).toBe(3);
  });

  it("préserve deux demandes à la même adresse et pour le même métier sans lien explicite", () => {
    const { records, audit } = buildSalesDataset(input({ homeownerLeads: [home({ id: "a" }), home({ id: "b" })] }));
    expect(records).toHaveLength(2);
    expect(audit.duplicatesMerged).toBe(0);
  });

  it("ne fusionne jamais deux projets distincts d'un même propriétaire", () => {
    const { records, audit } = buildSalesDataset(input({
      homeownerLeads: [
        home({ id: "p1" }),
        home({ id: "p1-bis", payload: { duplicate_of: "p1" }, created_at: "2026-12-02T10:00:00Z" }), // même projet soumis de nouveau
        home({ id: "p2", project_category: "toiture" }),             // autre projet, même adresse
        home({ id: "p3", property_id: "prop-2" }),                   // même service, autre adresse
        home({ id: "p4", property_id: null }),                       // adresse inconnue : jamais fusionné
        home({ id: "p5", property_id: null }),
      ],
    }));
    expect(records).toHaveLength(5);
    expect(audit.duplicatesMerged).toBe(1);
    const first = records.find((r) => r.sources.length === 2)!;
    expect(first.sources.map((s) => s.id)).toEqual(["p1-bis", "p1"]);
    expect(first.siblingProjects).toBe(4);
  });
});

describe("conversions", () => {
  const contractor = (id: string, o = {}) => ({ id, user_id: null, business_name: id, account_status: "active", activation_status: "not_ready", is_published: false, published_at: null, created_at: "2026-11-02T00:00:00Z", ...o });

  it("ne compte que les preuves du serveur ; le reste est « à vérifier » sans date ni montant", () => {
    const { records } = buildSalesDataset(input({
      contractorLeads: [
        lead({ id: "discovered" }),
        lead({ id: "checkout", payment_status: "abandoned", metadata_json: { resume_url: "x", abandon_step: "checkout" } }),
        lead({ id: "declared", payment_status: "paid", paid_at: "2026-11-09T00:00:00Z", profile_status: "active" }),
        lead({ id: "testpay", contractor_id: "c-test" }),
        lead({ id: "live", contractor_id: "c-live" }),
        lead({ id: "old", contractor_id: "c-old", archived_at: "2026-09-01T00:00:00Z", archived_reason: "closed" }),
      ],
      contractors: [contractor("c-test"), contractor("c-live", { is_published: true, published_at: "2026-11-10T00:00:00Z" }), contractor("c-old")],
      verifiedPayments: { "c-live": { date: "2026-11-11", cents: 35000 }, "c-old": { date: "2026-08-01", cents: 35000 } },
      appointments: [
        { id: "ap1", status: "confirmed", contractor_id: "c-live", homeowner_user_id: "u1", lead_id: null, scheduled_at: null, created_at: "2026-11-12T00:00:00Z" },
        { id: "ap2", status: "requested", contractor_id: "c-live", homeowner_user_id: "u1", lead_id: null, scheduled_at: null, created_at: "2026-11-12T00:00:00Z" },
        { id: "ap3", status: "archived_test", contractor_id: "c-live", homeowner_user_id: "u1", lead_id: null, scheduled_at: null, created_at: "2026-11-12T00:00:00Z" },
      ],
    }));
    const by = (id: string) => records.find((r) => r.source.id === id)!;
    expect(by("discovered").conversions).toEqual({ profile: { state: "none", at: null }, appointment: { state: "none", at: null }, payment: { state: "none", at: null } });
    expect(by("checkout").conversions.payment.state).toBe("none");
    expect(by("declared").conversions.payment).toEqual({ state: "to_verify", at: null });
    expect(by("declared").conversions.profile).toEqual({ state: "to_verify", at: null });
    expect(by("testpay").conversions.payment.state).toBe("none");
    expect(by("live").conversions.payment).toEqual({ state: "verified", at: "2026-11-11", cents: 35000 });
    expect(by("live").conversions.profile).toEqual({ state: "verified", at: "2026-11-10T00:00:00Z" });
    // Rendez-vous confirmé sans date enregistrée : compté, date jamais inventée.
    expect(by("live").conversions.appointment).toEqual({ state: "verified", at: null, count: 1 });

    const k = computeKpis(records);
    expect(k.payments).toBe(2);          // l'archivée non exclue garde sa conversion
    expect(k.paymentsCents).toBe(70000);
    expect(k.appointments).toBe(1);
    expect(k.toVerify).toBe(2);
    expect(workList(records).some((r) => r.source.id === "old")).toBe(false); // mais sort des listes de travail
  });

  it("écarte les rendez-vous d'un profil d'essai ou d'un compte interne", () => {
    const { records } = buildSalesDataset(input({
      adminUserIds: ["admin-1"],
      contractorLeads: [lead({ id: "x", contractor_id: "c1" })],
      contractors: [contractor("c1")],
      appointments: [{ id: "ap", status: "confirmed", contractor_id: "c1", homeowner_user_id: "admin-1", lead_id: null, scheduled_at: "2026-12-01T15:00:00Z", created_at: "2026-11-30T00:00:00Z" }],
    }));
    expect(records[0].conversions.appointment.state).toBe("none");
  });
});

describe("préparé n'est jamais envoyé", () => {
  it("classe chaque trace selon la preuve du fournisseur", () => {
    expect(classifyDelivery({ status: "pending" })).toBe("prepared");
    expect(classifyDelivery({ status: "draft" })).toBe("prepared");
    expect(classifyDelivery({ status: "scheduled", sentAt: null })).toBe("prepared");
    expect(classifyDelivery({ status: "sent", sentAt: "2026-11-01T00:00:00Z", dryRun: true })).toBe("prepared");
    expect(classifyDelivery({ status: "sent" })).toBe("to_verify");
    expect(classifyDelivery({ status: "queued", sentAt: "2026-11-01T00:00:00Z", providerId: "SMxxx" })).toBe("to_verify");
    expect(classifyDelivery({ status: "sent", sentAt: "2026-11-01T00:00:00Z" })).toBe("executed");
    expect(classifyDelivery({ status: "delivered", providerId: "SMxxx" })).toBe("executed");
    for (const s of ["failed", "undelivered", "invalid_phone", "retry_scheduled", "contact_required"]) {
      expect(classifyDelivery({ status: s, sentAt: "2026-11-01T00:00:00Z", providerId: "SMxxx" })).toBe("failed");
    }
  });

  it("ne compte comme contact effectué que l'envoi prouvé", () => {
    const { records } = buildSalesDataset(input({
      contractorLeads: [lead({ id: "l1" })],
      contactEvidence: [
        { lead_id: "l1", channel: "sms", status: "pending", sent_at: null },
        { lead_id: "l1", channel: "email", status: "failed", sent_at: null },
        { lead_id: "l1", channel: "sms", status: "delivered", sent_at: "2026-11-03T00:00:00Z", provider_id: "SMxxx" },
      ],
    }));
    expect(records[0].contacts).toEqual({ executed: 1, prepared: 1, failed: 1, unverified: 0 });
    expect(records[0].status).toBe("contacted");
    const k = computeKpis(records);
    expect([k.contactsExecuted, k.contactsPrepared]).toEqual([1, 1]);
  });
});

describe("ma journée et persistance sûre", () => {
  const now = new Date("2026-12-29T15:00:00");

  it("liste les échéances en retard puis du jour, sans les convertis ni les archivés", () => {
    const { records } = buildSalesDataset(input({
      contractorLeads: [
        lead({ id: "late", next_follow_up_at: "2026-12-20T12:00:00" }),
        lead({ id: "today", next_follow_up_at: "2026-12-29T17:00:00" }),
        lead({ id: "later", next_follow_up_at: "2027-01-15T12:00:00" }),
        lead({ id: "gone", next_follow_up_at: "2026-12-20T12:00:00", archived_at: "2026-12-21T00:00:00Z", archived_reason: "closed" }),
        lead({ id: "stop", next_follow_up_at: "2026-12-20T12:00:00", do_not_contact: true }),
      ],
    }));
    expect(myDay(records, now).map((r) => r.source.id)).toEqual(["late", "today"]);
    const k = computeKpis(records, now);
    expect([k.overdue, k.today]).toEqual([1, 1]);
  });

  it("n'écrit que le responsable, la date et la prochaine action, sans toucher aux statuts", () => {
    const meta = { campaign: "x", is_test: false };
    const patch = buildFollowupPatch("contractor_leads", meta, { ownerId: "admin-1", nextAction: "call", dueAt: "2026-12-30T17:00:00.000Z" }, "admin-1", "2026-12-29T20:00:00.000Z");
    expect(Object.keys(patch).sort()).toEqual(["assigned_admin_id", "metadata_json", "next_follow_up_at"]);
    expect("metadata_json" in patch && patch.metadata_json).toEqual({ ...meta, suivi_commercial: { next_action: "call", updated_at: "2026-12-29T20:00:00.000Z", updated_by: "admin-1" } });

    const homePatch = buildFollowupPatch("leads", { source: "reno_bulles" }, { ownerId: null, nextAction: "none", dueAt: null }, "admin-1", "2026-12-29T20:00:00.000Z");
    expect(Object.keys(homePatch)).toEqual(["payload"]);
    expect("payload" in homePatch && homePatch.payload.source).toBe("reno_bulles");
    expect("payload" in homePatch && homePatch.payload.suivi_commercial.next_action).toBeNull();
    expect(() => buildFollowupPatch("project_requests", {}, { ownerId: null, nextAction: null, dueAt: null }, null, "x")).toThrow("read_only_source");
  });

  it("la vue n'appelle aucune fonction d'envoi ni action CRM", () => {
    for (const f of [
      "src/services/salesFollowupService.ts", "src/pages/admin/PageAdminSuiviCommercial.tsx",
      "src/components/admin/sales/SalesRecordDrawer.tsx", "src/lib/salesFollowup/model.ts",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src).not.toMatch(/functions\s*\.\s*invoke|runCrmAction|crm-recovery-action|\.insert\((?![^)]*prospect_id)|tel:|mailto:|sms:/);
      expect(src).not.toMatch(/\.update\(\s*\{[^}]*(lead_status|contact_status|pipeline_status|outreach_status)/);
    }
    const service = readFileSync("src/services/salesFollowupService.ts", "utf8");
    expect([...service.matchAll(/\.rpc\("([a-z_]+)"/g)].map((m) => m[1]).sort()).toEqual(["crm_prospect_timeline", "has_role"]);
    expect([...service.matchAll(/\.insert\(/g)]).toHaveLength(1);
  });
});

describe("garde-fou des séquences automatiques", () => {
  it("limite la sauvegarde aux colonnes de suivi et rejette toute autre colonne", async () => {
    const { assertSafeFollowupPatch, buildFollowupPatch, isAutomationQueued } = await import("@/lib/salesFollowup/model");
    const edit = { ownerId: "a", nextAction: "call", dueAt: "2027-01-05T17:00:00.000Z" };
    expect(() => assertSafeFollowupPatch("contractor_leads", buildFollowupPatch("contractor_leads", null, edit, "a", "2027-01-01T00:00:00.000Z"))).not.toThrow();
    expect(() => assertSafeFollowupPatch("leads", buildFollowupPatch("leads", null, edit, "a", "2027-01-01T00:00:00.000Z"))).not.toThrow();
    expect(() => assertSafeFollowupPatch("contractor_leads", { assigned_admin_id: "a", pipeline_status: "ready_for_outreach" })).toThrow("unsafe_followup_column:pipeline_status");
    expect(() => assertSafeFollowupPatch("project_requests", {})).toThrow("read_only_source");
    expect(isAutomationQueued("ready_for_outreach")).toBe(true);
    expect(isAutomationQueued("READY_FOR_OUTREACH ")).toBe(true);
    expect(isAutomationQueued("new")).toBe(false);
    expect(isAutomationQueued(null)).toBe(false);
  });
  it("le déclencheur d'enrôlement reste limité aux changements de pipeline_status", async () => {
    const fs = await import("node:fs"); const path = await import("node:path");
    const dir = path.resolve(process.cwd(), "supabase/migrations");
    const defs = fs.readdirSync(dir).sort().flatMap((f) =>
      [...fs.readFileSync(path.join(dir, f), "utf8").matchAll(/CREATE TRIGGER\s+trg_enroll_contractor_onboarding[\s\S]*?;/gi)].map((x) => x[0]));
    expect(defs.length).toBeGreaterThan(0);
    expect(defs[defs.length - 1]).toMatch(/AFTER INSERT OR UPDATE OF pipeline_status ON public\.contractor_leads/i);
  });
});
