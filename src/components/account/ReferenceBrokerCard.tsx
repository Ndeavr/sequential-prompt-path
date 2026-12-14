import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Search, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  getMyReferenceBroker, searchReferenceBrokers, setMyReferenceBroker,
  type ReferenceBroker,
} from "@/services/referenceBrokerService";

const copy = {
  fr: {
    title: "Mon courtier de référence",
    intro: "Gardez le courtier de votre choix à portée de main dans votre dossier UNPRO.",
    privacy: "Ce choix s’applique à votre compte. Vos coordonnées et les données de vos propriétés restent privées; rien n’est transmis au courtier.",
    none: "Vous n’avez pas encore choisi de courtier de référence.",
    searchLabel: "Nom, agence ou numéro de permis",
    search: "Rechercher", searching: "Recherche…", loading: "Chargement de votre choix…",
    noResults: "Aucun courtier dont le permis est vérifié ne correspond à cette recherche.",
    loadError: "Votre choix n’a pas pu être chargé. Réessayez pour le consulter ou le modifier.",
    searchError: "La recherche est momentanément indisponible.",
    retry: "Réessayer", results: "Courtiers trouvés", license: "Permis OACIQ",
    verifiedOn: "Vérification enregistrée le", unverified: "Vérification à renouveler",
    consent: "Je choisis ce courtier comme professionnel de référence dans mon dossier UNPRO.",
    withdraw: "Vous pouvez retirer ce choix à tout moment.",
    save: "Enregistrer mon choix", saving: "Enregistrement…",
    remove: "Retirer mon choix", removing: "Retrait…",
    saved: "Votre courtier de référence a été enregistré.", removed: "Votre choix a été retiré.",
    saveError: "Votre changement n’a pas pu être confirmé. Réessayez.",
    unnamed: "Courtier immobilier",
  },
  en: {
    title: "My reference broker",
    intro: "Keep the broker you choose close at hand in your UNPRO account.",
    privacy: "This choice applies to your account. Your contact details and property information stay private; nothing is sent to the broker.",
    none: "You haven’t chosen a reference broker yet.",
    searchLabel: "Name, agency or licence number",
    search: "Search", searching: "Searching…", loading: "Loading your choice…",
    noResults: "No broker with a verified licence matches this search.",
    loadError: "Your choice could not be loaded. Try again to view or change it.",
    searchError: "Search is temporarily unavailable.",
    retry: "Try again", results: "Matching brokers", license: "OACIQ licence",
    verifiedOn: "Verification recorded on", unverified: "Verification needs renewal",
    consent: "I choose this broker as the reference professional in my UNPRO account.",
    withdraw: "You can remove this choice at any time.",
    save: "Save my choice", saving: "Saving…",
    remove: "Remove my choice", removing: "Removing…",
    saved: "Your reference broker has been saved.", removed: "Your choice has been removed.",
    saveError: "Your change could not be confirmed. Please try again.",
    unnamed: "Real estate broker",
  },
} as const;

export default function ReferenceBrokerCard() {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const t = copy[lang];
  const id = useId();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReferenceBroker | null>(null);
  const [consent, setConsent] = useState(false);
  const stateKey = ["my-reference-broker", user?.id];
  const state = useQuery({
    queryKey: stateKey, queryFn: getMyReferenceBroker, enabled: !!user, retry: false,
  });
  const search = useQuery({
    queryKey: ["reference-broker-search", user?.id, query],
    queryFn: () => searchReferenceBrokers(query),
    enabled: !!user && query.length >= 2 && !state.isError && !!state.data,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: ({ brokerId, approved }: { brokerId: string | null; approved: boolean }) =>
      setMyReferenceBroker(brokerId, approved),
    onSuccess: (data, variables) => {
      qc.setQueryData(stateKey, data);
      setSelected(null);
      setConsent(false);
      setQuery("");
      setDraft("");
      toast.success(variables.brokerId ? t.saved : t.removed);
    },
    onError: () => toast.error(t.saveError),
  });
  const name = (broker: ReferenceBroker) => broker.professional_name || broker.agency_name || t.unnamed;
  const date = (value: string | null) => {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toLocaleDateString(lang === "en" ? "en-CA" : "fr-CA");
  };

  if (!user) return null;

  return (
    <Card className="rounded-[28px]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><UserRound className="size-4 text-primary" aria-hidden />{t.title}</CardTitle>
        <p className="text-sm text-muted-foreground">{t.intro}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">{t.privacy}</p>
        {state.isLoading ? (
          <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden />{t.loading}</p>
        ) : state.isError ? (
          <div role="alert" className="space-y-2 text-sm">
            <p>{t.loadError}</p>
            <Button className="rounded-full" variant="outline" onClick={() => void state.refetch()}>{t.retry}</Button>
          </div>
        ) : state.data ? (
          <>
            {state.data.broker ? (
              <div className="space-y-2 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                <p className="font-medium">{name(state.data.broker)}</p>
                {state.data.broker.agency_name && state.data.broker.professional_name && <p className="text-sm text-muted-foreground">{state.data.broker.agency_name}</p>}
                <p className="text-xs text-muted-foreground">{t.license} {state.data.broker.license_number || "—"}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {state.data.eligible && date(state.data.broker.license_verified_at)
                    ? `${t.verifiedOn} ${date(state.data.broker.license_verified_at)}` : t.unverified}
                </p>
                <Button className="rounded-full" variant="outline" size="sm" disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ brokerId: null, approved: false })}>
                  {mutation.isPending && mutation.variables?.brokerId === null ? t.removing : t.remove}
                </Button>
              </div>
            ) : <p className="text-sm text-muted-foreground">{t.none}</p>}

            <form className="space-y-2" onSubmit={e => {
              e.preventDefault();
              if (draft.trim().length < 2) return;
              setSelected(null);
              setConsent(false);
              const next = draft.trim().slice(0, 80);
              if (next === query) void search.refetch();
              setQuery(next);
            }}>
              <Label htmlFor={`${id}-search`}>{t.searchLabel}</Label>
              <div className="flex flex-wrap gap-2">
                <Input id={`${id}-search`} value={draft} maxLength={80} className="min-w-0 flex-1 basis-48 rounded-full"
                  onChange={e => setDraft(e.target.value)} disabled={mutation.isPending} />
                <Button className="rounded-full" type="submit" disabled={draft.trim().length < 2 || search.isFetching || mutation.isPending}>
                  <Search className="mr-1.5 size-4" aria-hidden />{search.isFetching ? t.searching : t.search}
                </Button>
              </div>
            </form>

            {query && search.isError && <p role="alert" className="text-sm">{t.searchError}</p>}
            {query && search.isSuccess && search.data.length === 0 && <p role="status" className="text-sm text-muted-foreground">{t.noResults}</p>}
            {query && search.isSuccess && search.data.length > 0 && (
              <fieldset className="space-y-2" disabled={mutation.isPending}>
                <legend className="mb-2 text-sm font-medium">{t.results}</legend>
                {search.data.map(broker => (
                  <label key={broker.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                    <input type="radio" name={`${id}-broker`} className="mt-1 size-4 shrink-0 accent-primary" checked={selected?.id === broker.id}
                      onChange={() => { setSelected(broker); setConsent(false); }} />
                    <span className="min-w-0 text-sm">
                      <span className="block font-medium">{name(broker)}</span>
                      <span className="block text-xs text-muted-foreground">{[broker.agency_name, broker.city].filter(Boolean).join(" · ")}</span>
                      <span className="block text-xs text-muted-foreground">{t.license} {broker.license_number || "—"}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {selected && (
              <div className="space-y-3 rounded-2xl border p-4">
                <div className="flex items-start gap-3">
                  <Checkbox id={`${id}-consent`} checked={consent} disabled={mutation.isPending} onCheckedChange={value => setConsent(value === true)} className="mt-0.5 rounded-full" />
                  <Label htmlFor={`${id}-consent`} className="text-sm leading-relaxed">{t.consent}</Label>
                </div>
                <p className="text-xs text-muted-foreground">{t.withdraw}</p>
                <Button className="w-full rounded-full" disabled={!consent || mutation.isPending}
                  onClick={() => mutation.mutate({ brokerId: selected.id, approved: consent })}>
                  {mutation.isPending ? t.saving : t.save}
                </Button>
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
