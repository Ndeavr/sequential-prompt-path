import { Link } from "react-router-dom";
import DashboardLayout from "@/layouts/DashboardLayout";
import { PageHeader, LoadingState, EmptyState } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAppointments } from "@/hooks/useAppointments";
import AppointmentActions from "@/components/appointments/AppointmentActions";
import AppointmentFeedbackForm from "@/components/appointments/AppointmentFeedbackForm";
import PayItForwardForm from "@/features/payItForward/PayItForwardForm";
import { Search } from "lucide-react";
import { useState } from "react";

import {
  APPOINTMENT_STATUS_LABELS as statusLabels,
  APPOINTMENT_STATUS_VARIANTS as statusVariants,
} from "@/types/appointment";


const HomeownerAppointments = () => {
  const { data: appointments, isLoading, refetch } = useAppointments();
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);

  return (
    <DashboardLayout>
      <PageHeader
        title="Rendez-vous"
        description="Vos demandes de rendez-vous"
        action={
          <Button asChild variant="outline">
            <Link to="/reno-bulles"><Search className="h-4 w-4 mr-1" /> Trouver un entrepreneur</Link>
          </Button>
        }
      />
      {isLoading ? <LoadingState /> : !appointments?.length ? (
        <EmptyState
          message="Aucun rendez-vous."
          action={<Button asChild><Link to="/reno-bulles">Trouver un entrepreneur</Link></Button>}
        />
      ) : (
        <div className="space-y-4">

          <div className="space-y-3 md:hidden" data-testid="homeowner-appointment-cards">
            {appointments.map((a: any) => (
              <article key={a.id} className="min-w-0 space-y-3 rounded-xl border bg-card p-4 shadow-sm">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Entrepreneur</p>
                    <Link to={`/contractors/${a.contractor_id}`} className="block break-words font-semibold text-primary hover:underline">
                      {a.contractors?.business_name || "—"}
                    </Link>
                  </div>
                  <Badge className="shrink-0" variant={statusVariants[a.status] ?? "secondary"}>
                    {statusLabels[a.status] ?? a.status}
                  </Badge>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Propriété</p>
                    <p className="break-words">{a.properties?.address || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Date souhaitée</p>
                    <p>{a.preferred_date ? new Date(a.preferred_date).toLocaleDateString("fr-CA") : "À convenir"}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Demandé le {new Date(a.created_at).toLocaleDateString("fr-CA")}
                </p>
                <div className="border-t pt-3">
                  <AppointmentActions
                    appointmentId={a.id}
                    status={a.status}
                    role="homeowner"
                    homeownerConfirmed={a.homeowner_confirmed}
                    contractorConfirmed={a.contractor_confirmed}
                    onDone={() => refetch()}
                  />
                  {a.status === "completed" && (
                    <Button className="mt-3" size="sm" variant="outline" onClick={() => setFeedbackFor(a.id)}>
                      Laisser un avis
                    </Button>
                  )}
                  {a.status === "completed" && <div className="mt-3"><PayItForwardForm appointmentId={a.id} /></div>}
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <Table className="min-w-[850px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Entrepreneur</TableHead>
                  <TableHead>Propriété</TableHead>
                  <TableHead>Date souhaitée</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Demandé le</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">
                      <Link to={`/contractors/${a.contractor_id}`} className="hover:underline text-primary">
                        {a.contractors?.business_name || "—"}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.properties?.address || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.preferred_date ? new Date(a.preferred_date).toLocaleDateString("fr-CA") : "—"}
                    </TableCell>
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
                          role="homeowner"
                          homeownerConfirmed={a.homeowner_confirmed}
                          contractorConfirmed={a.contractor_confirmed}
                          onDone={() => refetch()}
                        />
                        {a.status === "completed" && (
                          <Button size="sm" variant="outline" onClick={() => setFeedbackFor(a.id)}>
                            Laisser un avis
                          </Button>
                        )}
                        {a.status === "completed" && <PayItForwardForm appointmentId={a.id} />}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {feedbackFor && (
            <div className="max-w-md">
              <AppointmentFeedbackForm
                appointmentId={feedbackFor}
                onDone={() => { setFeedbackFor(null); refetch(); }}
              />
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};

export default HomeownerAppointments;
