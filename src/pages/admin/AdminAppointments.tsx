import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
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

// Read Signature at its source. Its IDs must never enter the appointments mutation.
function SignatureQueue({ includeTests }: { includeTests: boolean }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof pendingSignature>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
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
  const visible = rows?.slice(0, 100).filter(row => includeTests || !row.test);
  const hidden = !includeTests && rows?.slice(0, 100).some(row => row.test);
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
      <ul className="divide-y">
        {visible?.map(row => (
          <li key={row.id} className="break-words py-3">
            <strong>{row.test && <Badge variant="outline">Test</Badge>} {row.name}</strong>
            <p>{row.company} · {row.service}</p>
            <p>{row.date} (heure du Québec)</p>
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
