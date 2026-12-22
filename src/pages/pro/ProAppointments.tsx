import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import ContractorLayout from "@/layouts/ContractorLayout";
import { PageHeader, LoadingState, EmptyState } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useContractorAppointments } from "@/hooks/useAppointments";
import AppointmentActions from "@/components/appointments/AppointmentActions";
import OnTheWayButton from "@/components/contractor/OnTheWayButton";
import PayItForwardForm from "@/features/payItForward/PayItForwardForm";

import {
  APPOINTMENT_STATUS_LABELS as statusLabels,
  APPOINTMENT_STATUS_VARIANTS as statusVariants,
} from "@/types/appointment";


function BookingPhotos({ bookingId, userId }: { bookingId: string; userId: string }) {
  const [open, setOpen] = useState(false);
  const photos = useQuery({
    queryKey: ["booking-photos", userId, bookingId],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("booking_files")
        .select("id,file_url").eq("booking_id", bookingId).eq("file_type", "photo")
        .order("created_at").limit(4);
      if (error) throw error;
      return data.filter(f => f.file_url.length < 540000 && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(f.file_url));
    },
  });
  return <div>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-primary underline">
      {open ? "Masquer les photos" : "Voir les photos"}
    </button>
    {open && (photos.isLoading ? <LoadingState /> : photos.isError || !photos.data?.length ?
      <p role="alert">Photos indisponibles.</p> :
      <div className="grid gap-2 sm:grid-cols-2">{photos.data.map((f, i) =>
        <img key={f.id} className="w-full rounded-xl" alt={`Photo du projet ${i+1}`} src={f.file_url} />
      )}</div>)}
  </div>;
}

function PhotoRequests() {
  const { user } = useAuth();
  const requests = useQuery({
    queryKey: ["booking-photo-requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const owners = await supabase.from("contractors").select("id").eq("user_id", user!.id);
      if (owners.error) throw owners.error;
      if (!owners.data.length) return [];
      const {data, error} = await supabase.from("smart_bookings")
        .select("id,client_name,scheduled_start,booking_files!inner(id)")
        .in("contractor_id", owners.data.map(c => c.id)).eq("booking_files.file_type","photo")
        .order("created_at", {ascending:false});
      if (error) throw error;
      return data;
    }
  });
  if (!user) return null;
  if (requests.isError) return <p role="alert">Impossible de charger les demandes avec photos.</p>;
  if (!requests.data?.length) return null;
  return <section className="mb-5 space-y-3">
    <h2 className="text-lg font-semibold">Demandes avec photos</h2>
    {requests.data.map(r => <article key={r.id} className="rounded-xl border p-3">
      <h3 className="break-words font-semibold">{r.client_name}</h3>
      <p>{new Date(r.scheduled_start).toLocaleString("fr-CA", { timeZone:"America/Toronto", dateStyle:"long", timeStyle:"short" })}</p>
      <BookingPhotos userId={user.id} bookingId={r.id} />
    </article>)}
  </section>;
}

const ProAppointments = () => {
  const { data: appointments, isLoading, refetch } = useContractorAppointments();

  return (
    <ContractorLayout>
      <PageHeader title="Rendez-vous" description="Demandes de rendez-vous reçues" />
      <PhotoRequests />
      {isLoading ? <LoadingState /> : !appointments?.length ? (
        <EmptyState message="Aucune demande dans ce tableau." />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table className="min-w-[850px]">
            <TableHeader>
              <TableRow>
                <TableHead>Propriété</TableHead>
                <TableHead>Date souhaitée</TableHead>
                <TableHead>Plage</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Reçu le</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.map((a: any) => (
                <TableRow key={a.id}>
                  <TableCell className="text-muted-foreground">{a.properties?.address || "Non précisée"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {a.preferred_date ? new Date(a.preferred_date).toLocaleDateString("fr-CA") : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{a.preferred_time_window || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{a.contact_preference || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariants[a.status] ?? "secondary"}>
                      {statusLabels[a.status] ?? a.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(a.created_at).toLocaleDateString("fr-CA")}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-2">
                      <AppointmentActions
                        appointmentId={a.id}
                        status={a.status}
                        role="contractor"
                        contractorConfirmed={a.contractor_confirmed}
                        onDone={() => refetch()}
                      />
                      {["confirmed", "scheduled"].includes(a.status) && (
                        <OnTheWayButton
                          appointmentId={a.id}
                          alreadyEnRoute={!!a.contractor_en_route_at}
                          onDone={() => refetch()}
                        />
                      )}
                      {a.status === "completed" && <PayItForwardForm appointmentId={a.id} />}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </ContractorLayout>
  );
};

export default ProAppointments;
