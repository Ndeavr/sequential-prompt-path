import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { ExternalLink, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  isOfficialBrokerSource, listBrokerVerifications, normalizeBrokerLicense,
  verifyBrokerLicense, type BrokerVerificationRow,
} from "@/services/brokerVerificationService";

function dateLabel(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("fr-CA");
}

const statusLabel: Record<string, string> = {
  declared: "Permis déclaré", pending: "Vérification en attente", verified: "Permis vérifié",
  revoked: "Vérification retirée", expired: "Vérification à renouveler", unverified: "Permis à vérifier",
};

export function BrokerVerificationDecision({ row }: { row: BrokerVerificationRow }) {
  const id = useId();
  const qc = useQueryClient();
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const mutation = useMutation({
    mutationFn: (verified: boolean) => verifyBrokerLicense(row, { sourceUrl: source, note, verified }),
    onSuccess: data => {
      setReviewed(false);
      setSource("");
      setNote("");
      toast.success(data.status === "revoked" ? "Vérification retirée."
        : data.promotion?.status === "activated"
          ? `Permis vérifié. AGENT01 activé jusqu’au ${dateLabel(data.promotion.expires_at)}.`
          : data.promotion?.status === "already_used"
            ? "Permis vérifié. AGENT01 a déjà été utilisé; aucune nouvelle activation."
            : data.promotion?.status === "unavailable"
              ? "Permis vérifié. AGENT01 est indisponible; aucune activation ajoutée."
          : "Permis vérifié. Le statut AGENT01 est affiché dans la fiche.");
      void qc.invalidateQueries({ queryKey: ["admin-broker-verifications"] });
      void qc.invalidateQueries({ queryKey: ["reference-broker-search"] });
      void qc.invalidateQueries({ queryKey: ["my-reference-broker"] });
    },
    onError: () => {
      setReviewed(false);
      void qc.invalidateQueries({ queryKey: ["admin-broker-verifications"] });
    },
  });
  const ready = reviewed && /^[A-Z0-9]{4,12}$/.test(normalizeBrokerLicense(row.license_number))
    && isOfficialBrokerSource(source) && note.trim().length >= 30 && note.trim().length <= 2000
    && !mutation.isPending;

  return (
    <section className="space-y-4 rounded-[28px] border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="break-words text-lg font-semibold">{row.professional_name || row.agency_name || "Courtier immobilier"}</h2>
          {row.professional_name && row.agency_name && <p className="text-sm text-muted-foreground">{row.agency_name}</p>}
          <p className="text-sm">Permis OACIQ : <strong>{row.license_number || "Non renseigné"}</strong></p>
        </div>
        <Badge variant={row.license_verification_status === "verified" ? "default" : "secondary"} className="rounded-full">
          {statusLabel[row.license_verification_status] || "À examiner"}
        </Badge>
      </div>
      <div className="space-y-1 text-sm text-muted-foreground">
        {row.license_verified_at && <p>Dernière vérification : {dateLabel(row.license_verified_at)}</p>}
        {row.promo_activated_at ? <p>AGENT01 accordé du {dateLabel(row.promo_activated_at)} au {dateLabel(row.promo_expires_at)}.</p>
          : row.promo_pending ? <p>AGENT01 demandé : activation de 12 mois après validation du permis.</p>
            : <p>Aucune demande AGENT01 enregistrée.</p>}
      </div>
      <a href="https://registre.oaciq.com/fr" target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4">
        Consulter le registre OACIQ <ExternalLink className="size-3.5" aria-hidden />
      </a>
      <div className="space-y-2">
        <Label htmlFor={`${id}-source`}>Lien officiel du dossier consulté</Label>
        <Input id={`${id}-source`} type="url" maxLength={1000} className="rounded-full"
          value={source} onChange={e => { setSource(e.target.value); setReviewed(false); }}
          placeholder="https://registre.oaciq.com/…" disabled={mutation.isPending} />
        {source && !isOfficialBrokerSource(source) && <p className="text-xs text-destructive">Utilisez une adresse HTTPS du registre officiel registre.oaciq.com.</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-note`}>Constat et motif de la décision</Label>
        <Textarea id={`${id}-note`} value={note} maxLength={2000} className="min-h-24 rounded-2xl"
          onChange={e => { setNote(e.target.value); setReviewed(false); }} disabled={mutation.isPending}
          placeholder="Identité, statut du permis et droit d’exercice observés dans le registre (30 caractères minimum)." />
      </div>
      <div className="flex items-start gap-3">
        <Checkbox id={`${id}-reviewed`} checked={reviewed} disabled={mutation.isPending}
          onCheckedChange={value => setReviewed(value === true)} className="mt-0.5 rounded-full" />
        <Label htmlFor={`${id}-reviewed`} className="text-sm leading-relaxed">
          J’ai consulté le registre officiel et vérifié l’identité, le permis et le droit d’exercice pour cette décision.
        </Label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-full" disabled={!ready} onClick={() => mutation.mutate(true)}>
          {mutation.isPending && mutation.variables === true ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : <ShieldCheck className="mr-2 size-4" aria-hidden />}
          Confirmer le permis
        </Button>
        {row.license_verification_status === "verified" && <Button className="rounded-full" variant="outline"
          disabled={!ready} onClick={() => mutation.mutate(false)}>Retirer la vérification</Button>}
      </div>
      {mutation.isError && <p role="alert" className="text-sm text-destructive">
        La décision n’a pas pu être confirmée. La fiche est actualisée; vérifiez le permis affiché avant de réessayer.
      </p>}
    </section>
  );
}

export default function PageAdminBrokers() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["admin-broker-verifications", user?.id], queryFn: listBrokerVerifications,
    enabled: !!user, retry: false,
  });
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <Helmet><title>Vérification des courtiers | UNPRO</title><meta name="robots" content="noindex,nofollow" /></Helmet>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Courtiers : vérification OACIQ</h1>
          <Button variant="outline" className="rounded-full" onClick={() => void query.refetch()} disabled={!user || query.isFetching}>
            <RefreshCw className={`mr-2 size-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden />Actualiser
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Consultez le registre officiel, puis enregistrez votre décision. AGENT01 accorde 12 mois gratuits à un courtier vérifié,
          sans carte ni renouvellement payant. Une activation gratuite reste exclue des ventes payantes.
        </p>
      </header>
      {query.isLoading && <p role="status" className="text-sm text-muted-foreground">Chargement des fiches…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">Les fiches ne peuvent pas être chargées. Un accès administrateur valide est requis.</p>}
      {query.isSuccess && query.data.length === 0 && <p className="text-sm text-muted-foreground">Aucune fiche de courtier à examiner.</p>}
      {query.data?.map(row => <BrokerVerificationDecision key={`${row.broker_id}:${row.updated_at}`} row={row} />)}
    </main>
  );
}
