import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { SignatureAgenda } from "@/components/signature/SignatureProConfirmation";
import AdminLayout from "@/layouts/AdminLayout";
import { PageHeader, LoadingState, EmptyState } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAdminAppointments, useUpdateAppointmentStatus } from "@/hooks/useAppointments";
import {
  ADMIN_ASSIGNABLE_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_VARIANTS,
  type AppointmentStatus,
} from "@/types/appointment";

const localTime = new Intl.DateTimeFormat("fr-CA", {
  timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short",
});

async function pendingSignature() {
  const result = await supabase.from("smart_bookings")
    .select("id,client_name,scheduled_start,contractors(business_name),booking_appointment_types(title)")
    .eq("status", "pending")
    .order("scheduled_start", { ascending: true, nullsFirst: false })
    .order("id")
    .limit(101);
  if (result.error) throw result.error;
  return (result.data ?? []).map(row => ({
    id: row.id,
    name: row.client_name || "Client non précisé",
    company: row.contractors?.business_name || "Entreprise non précisée",
    service: row.booking_appointment_types?.title || "Visite",
    date: row.scheduled_start ? localTime.format(new Date(row.scheduled_start)) : "Date à préciser",
    test: /^joe test$/i.test(row.client_name?.trim() ?? ""),
  }));
}

const CONFIRM_ERRORS: Record<string, string> = {
  not_pending: "Cette réservation n'est plus en attente. Rien n'a été modifié.",
  slot_passed: "Ce créneau est passé. Rien n'a été modifié.",
  slot_unavailable: "Ce créneau n'est plus disponible. Rien n'a été modifié.",
  availability_unverified: "Disponibilité impossible à vérifier. Rien n'a été modifié.",
  admin_required: "Action réservée aux administrateurs.",
  not_authorized: "Action réservée aux administrateurs.",
  authentication_required: "Reconnectez-vous pour confirmer.",
};

const CLIENT_SMS_REASONS: Record<string, string> = {
  no_client_phone: "aucun téléphone valide au dossier", opted_out: "le client a demandé de ne plus recevoir de textos", blocked: "numéro bloqué ou supprimé",
  not_mobile: "le numéro n'est pas un cellulaire", already_claimed: "un texto a déjà été traité pour cette visite", admin_number_refused: "le numéro au dossier est celui de l'administration",
  exception: "résultat inconnu, à vérifier au journal des textos",
};
// Linked from the internal SMS. Opening the link never changes anything: the visit is confirmed
// only after an explicit confirmation, sent as a POST the server re-validates.
function SignatureConfirm({ id, simulate, onDone }: { id: string; simulate: boolean; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [simulated, setSimulated] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("painting-appointment-request", {
        body: { action: "signature_confirm", id, confirm: true, ...(simulate ? { simulate: true } : {}) },
      });
      let code = "";
      if (error) {
        try { code = (await (error as { context?: Response }).context?.json())?.error ?? ""; } catch { /* generic message below */ }
        setMessage({ ok: false, text: CONFIRM_ERRORS[code] ?? "Confirmation impossible. Rien n'a été modifié." });
      } else if (data?.simulated) {
        setSimulated(true);
        setMessage({ ok: true, text: "Simulation réussie : la visite serait confirmée. Rien n'a été modifié et personne n'a été contacté." });
      } else if (data?.status === "confirmed") {
        const sms = data.client_sms as { status?: string; detail?: string } | undefined;
        const told = sms?.status === "provider_accepted";
        setMessage({ ok: told, text: "Visite confirmée. " + (told ? "Texto de confirmation envoyé au client."
          : "Texto client non envoyé : " + (CLIENT_SMS_REASONS[sms?.detail ?? ""] ?? "échec chez le fournisseur") + ". Avisez le client autrement.") });
        onDone();
      } else setMessage({ ok: false, text: "Confirmation impossible. Rien n'a été modifié." });
    } catch {
      setMessage({ ok: false, text: "Confirmation impossible. Rien n'a été modifié." });
    } finally { setBusy(false); setAsking(false); }
  };
  return (
    <div className="mt-2 space-y-2">
      {message && <p role={message.ok ? "status" : "alert"} className="text-sm">{message.text}</p>}
      {simulated && <div className="max-w-md"><SignatureAgenda bookingId={id} simulated /></div>}
      {!asking ? (
        <Button type="button" size="sm" className="min-h-11" onClick={() => { setMessage(null); setAsking(true); }}>
          {simulate ? "Confirmer la visite (simulation)" : "Confirmer la visite"}
        </Button>
      ) : (
        <div role="group" aria-label="Confirmation de la visite" className="flex flex-wrap items-center gap-2">
          <span className="text-sm">{simulate ? "Simuler la confirmation ? Rien ne sera modifié." : "Confirmer cette visite ? La disponibilité sera revérifiée."}</span>
          <Button type="button" size="sm" className="min-h-11" disabled={busy} onClick={confirm}>{busy ? "Vérification…" : "Oui, confirmer"}</Button>
          <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => setAsking(false)}>Annuler</Button>
        </div>
      )}
    </div>
  );
}

// Outcome of the single client confirmation SMS, read from the server's own record (admins only).
function ClientSmsStatus({ id }: { id: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let active = true;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    void supabase.from("signature_booking_confirmations").select("sms_status,sms_detail").eq("booking_id", id).maybeSingle().then(({ data, error }) => {
      if (!active || error || !data) return;
      setText(data.sms_status === "provider_accepted" ? "Texto de confirmation envoyé au client."
        : data.sms_status === "pending" ? "Texto client : résultat inconnu, à vérifier au journal des textos."
        : "Texto client non envoyé : " + (CLIENT_SMS_REASONS[data.sms_detail ?? ""] ?? "échec chez le fournisseur") + ". Avisez le client autrement.");
    });
    return () => { active = false; };
  }, [id]);
  return text ? <p role="status" className="text-sm font-medium" data-testid="signature-client-sms">{text}</p> : null;
}

// Read Signature at its source. Its IDs must never enter the appointments mutation.
function SignatureQueue({ includeTests }: { includeTests: boolean }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof pendingSignature>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [params] = useSearchParams();
  const linked = params.get("signature") ?? "";
  const simulate = params.get("simulation") === "1";
  useEffect(() => {
    let active = true;
    let busy = false;
    const read = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await pendingSignature();
        if (active) { setRows(result); setFailed(false); }
      } catch {
        if (active) { setFailed(true); setRows(null); }
      } finally {
        busy = false;
      }
    };
    void read();
    const timer = window.setInterval(read, 60000);
    document.addEventListener("visibilitychange", read);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [refresh]);
  const visible = rows?.slice(0, 100).filter(row => includeTests || !row.test || row.id === linked);
  const hidden = !includeTests && rows?.slice(0, 100).some(row => row.test && row.id !== linked);
  const linkedGone = !!linked && !!rows && !rows.some(row => row.id === linked);
  return (
    <section aria-label="Réservation Signature" className="mb-6 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Réservation Signature · En attente</h2>
        <button type="button" className="p-2 text-sm underline" onClick={() => setRefresh(n => n + 1)}>Actualiser</button>
      </div>
      {failed ? <p role="alert">Lecture impossible. Actualisez pour réessayer.</p> :
        !visible ? <p>Chargement…</p> :
        visible.length === 0 && !hidden ? <p>Aucune réservation Signature en attente.</p> : null}
      {hidden && <p className="text-sm">Test masqué. Activez les archives de test pour le voir.</p>}
      {rows && rows.length > 100 && <p>Affichage limité aux 100 premiers créneaux.</p>}
      {linkedGone && <p role="status" className="text-sm">La réservation du lien n'est plus en attente.</p>}
      {linkedGone && <ClientSmsStatus id={linked} />}
      {linkedGone && <div className="max-w-md"><SignatureAgenda bookingId={linked} /></div>}
      <ul className="divide-y">
        {visible?.map(row => (
          <li key={row.id} className={"break-words py-3" + (row.id === linked ? " rounded-lg border border-primary px-3" : "")}>
            <strong>{row.test && <Badge variant="outline">Test</Badge>} {row.name}</strong>
            <p>{row.company} · {row.service}</p>
            <p>{row.date} (heure du Québec)</p>
            {row.id === linked && <SignatureConfirm id={row.id} simulate={simulate || row.test} onDone={() => setRefresh(n => n + 1)} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

const AdminAppointments = () => {
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data: appointments, isLoading } = useAdminAppointments(includeArchived);
  const updateStatus = useUpdateAppointmentStatus();
  const { toast } = useToast();

  const handleChange = async (id: string, status: string) => {
    try {
      await updateStatus.mutateAsync({ id, status });
      toast({
        title: "Statut mis à jour",
        description: APPOINTMENT_STATUS_LABELS[status as AppointmentStatus] ?? status,
      });
    } catch {
      toast({
        title: "Mise à jour impossible",
        description: "Le statut n'a pas pu être enregistré.",
        variant: "destructive",
      });
    }
  };

  return (
    <AdminLayout>
      <PageHeader title="Rendez-vous" description="Tous les rendez-vous de la plateforme" />

      <div className="mb-4 flex items-center gap-3">
        <Switch id="archives" checked={includeArchived} onCheckedChange={setIncludeArchived} />
        <Label htmlFor="archives" className="text-sm text-muted-foreground">
          Afficher les archives de test
        </Label>
      </div>

      <SignatureQueue includeTests={includeArchived} />

      {isLoading ? (
        <LoadingState />
      ) : !appointments?.length ? (
        <EmptyState message="Aucun rendez-vous." />
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entrepreneur</TableHead>
                <TableHead>Propriété</TableHead>
                <TableHead>Date souhaitée</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Changer le statut</TableHead>
                <TableHead>Créé le</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.map((a: any) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.contractors?.business_name || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{a.properties?.address || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {a.preferred_date ? new Date(a.preferred_date).toLocaleDateString("fr-CA") : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={APPOINTMENT_STATUS_VARIANTS[a.status as AppointmentStatus] ?? "secondary"}>
                      {APPOINTMENT_STATUS_LABELS[a.status as AppointmentStatus] ?? a.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {a.status === "archived_test" ? (
                      <span className="text-xs text-muted-foreground">Archive verrouillée</span>
                    ) : (
                      <Select value={a.status} onValueChange={(v) => handleChange(a.id, v)}>
                        <SelectTrigger className="h-8 w-[180px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ADMIN_ASSIGNABLE_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {APPOINTMENT_STATUS_LABELS[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(a.created_at).toLocaleDateString("fr-CA")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminAppointments;
