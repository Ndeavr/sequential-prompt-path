// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("docs/migrations-staged/20261214_private_document_delivery_pilot.sql", "utf8");
const ui = readFileSync("src/pages/documents/DocumentDeliveryPages.tsx", "utf8");
const router = readFileSync("src/app/router.tsx", "utf8");
describe("private document delivery release contract", () => {
  it("keeps delivery metadata private and never grants anonymous RPC access", () => {
    expect(sql).toContain("ALTER TABLE public.document_deliveries ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON TABLE public.document_deliveries FROM PUBLIC, anon, authenticated");
    expect(sql).not.toMatch(/GRANT EXECUTE[^;]+TO anon/i);
    expect(sql).not.toMatch(/DISABLE ROW LEVEL SECURITY/i);
  });
  it("requires an administrator and verifies the exact owned private PDF", () => {
    expect(sql).toContain("public.has_role(actor, 'admin'::public.app_role)");
    expect(sql).toContain("o.owner_id = actor::text");
    expect(sql).toContain("o.name = object_path");
    expect(sql).toContain("application/pdf");
    expect(sql).toContain("ON CONFLICT (id) DO NOTHING");
  });
  it("requires a verified matching email before acceptance and binds the accepted account", () => {
    expect(sql).toContain("u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL");
    expect(sql).toContain("d.recipient_email = public.document_delivery_verified_email()");
    expect(sql).toContain("d.accepted_by = auth.uid()");
    expect(sql).toContain("d.expires_at > now()");
    expect(sql).toContain("d.revoked_at IS NULL");
    expect(sql).toContain("FOR UPDATE");
  });
  it("attaches to an owned property without creating a public file URL", () => {
    expect(sql).toContain("p.id = p_property_id AND p.user_id = actor");
    expect(sql).toContain("INSERT INTO public.property_documents");
    expect(sql).toContain("internal_link := '/documents-recus/'");
    expect(sql).toContain("attached.user_id IS DISTINCT FROM actor");
    expect(sql).toContain("public.can_read_document_delivery_object(name)");
    expect(sql).toContain("AS RESTRICTIVE FOR DELETE TO authenticated");
    expect(ui).toContain('.from(bucket).download(d.storage_path)');
    expect(ui).not.toContain("getPublicUrl");
  });
  it("protects routes and leaves invoice transmission manual", () => {
    expect(router).toMatch(/path="\/admin\/documents\/transmettre" element=\{<AdminProtectedRoute>/);
    expect(router).toMatch(/path="\/documents-recus\/:id" element=\{<ProtectedRoute anyRole>/);
    expect(ui).toContain("Aucun courriel n'est envoyé automatiquement");
    expect(ui).toContain('https://unpro.ca/documents-recus/');
    expect(ui).not.toMatch(/functions\.invoke|sendEmail|sendSMS/);
  });
});
