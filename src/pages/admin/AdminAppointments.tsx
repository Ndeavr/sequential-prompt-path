import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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

const AdminAppointments = () => {
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data: appointments, isLoading } = useAdminAppointments(includeArchived);
  const updateStatus = useUpdateAppointmentStatus();
  const { toast } = useToast();
  const [sendingSms, setSendingSms] = useState<string | null>(null);
  const ids = (appointments ?? []).map((a) => a.id);
  const smsQuery = useQuery({
    queryKey: ["admin-appointment-sms", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("appointment_contractor_notifications")
        .select("appointment_id,contractor_id,status,provider_ref,error_message")
        .eq("channel", "sms").in("appointment_id", ids);
      if (error) throw error;
      const notices = data ?? [];
      const refs = notices.map((n) => n.provider_ref).filter((ref): ref is string => !!ref);
      if (!refs.length) return notices;
      const events = await supabase.from("sms_events_v2").select("id,status").in("id", refs);
      if (events.error) return notices;
      const providerStates = new Map(events.data?.map((event) => [event.id, event.status]));
      return notices.map((n) => {
        const status = n.provider_ref ? providerStates.get(n.provider_ref) : null;
        if (status === "delivered") return { ...n, status: "delivered" };
        if (status && (["failed", "undelivered"].includes(status) || status.startsWith("blocked"))) {
          return { ...n, status: "failed", error_message: n.error_message ?? status };
        }
        return n;
      });
    },
    refetchInterval: 30_000,
  });
  const notifySms = async (id: string) => {
    if (!window.confirm("Confirmez qu’il s’agit d’une vraie demande (pas un test) à notifier à l’entrepreneur.")) return;
    setSendingSms(id);
    try {
      const { data, error } = await supabase.functions.invoke("notify-appointment-created", {
        body: { appointmentId: id, retrySms: true },
      });
      if (error || !data?.sms_status) throw new Error("Notification indisponible");
      toast({ title: data.sms_status === "sent" ? "SMS accepté par le fournisseur" :
        data.sms_status === "delivered" ? "SMS livré" : "SMS non confirmé",
        description: data.sms_status === "failed" ? "Vérifier le statut et les préférences SMS de l’entrepreneur." : undefined });
    } catch {
      toast({ title: "Envoi non confirmé", description: "Vérifiez le journal SMS avant toute relance.", variant: "destructive" });
    } finally {
      await smsQuery.refetch();
      setSendingSms(null);
    }
  };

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
                <TableHead>Avis SMS</TableHead>
                <TableHead>Changer le statut</TableHead>
                <TableHead>Créé le</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.map((a: any) => {
                const notice = smsQuery.data?.find((n) => n.appointment_id === a.id && n.contractor_id === a.contractor_id);
                const canNotify = smsQuery.isSuccess && a.status === "requested" &&
                  (!notice || (notice.status === "failed" && !notice.provider_ref && notice.error_message?.startsWith("recipient_")));
                return (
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
                    <div className="flex flex-col items-start gap-2">
                      {smsQuery.isError ? <span>Statut indisponible</span> :
                        !smsQuery.isSuccess ? <span>Vérification…</span> :
                        <Badge variant={notice?.status === "failed" ? "destructive" : "outline"}>
                          {notice?.status === "delivered" ? "Livré" :
                            notice?.status === "sent" ? "Accepté par Twilio" :
                            notice?.status === "pending" ? "À vérifier" :
                            notice?.status === "failed" ? "Non confirmé" : "Aucun envoi"}
                        </Badge>}
                      {notice?.error_message && <span className="text-xs text-muted-foreground">{notice.error_message}</span>}
                      {canNotify && <Button type="button" size="sm" variant="outline" disabled={sendingSms !== null}
                        onClick={() => void notifySms(a.id)}>
                        {sendingSms === a.id ? "Vérification…" : notice ? "Réessayer" : "Envoyer SMS"}
                      </Button>}
                    </div>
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
              ); })}
            </TableBody>
          </Table>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminAppointments;

