import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Received = { id: string; title: string; document_type: string; storage_path: string; accepted_at: string | null; property_id: string | null };
type Sent = { id: string; title: string; recipient_email: string; accepted_at: string | null; revoked_at: string | null; expires_at: string };
const kinds = [
  ["invoice", "Facture"], ["quote", "Soumission"], ["contract", "Contrat"], ["warranty", "Garantie"], ["inspection", "Rapport d'inspection"], ["attestation", "Attestation"], ["other", "Autre"],
];
const linkFor = (id: string) => "https://unpro.ca/documents-recus/" + id;
const bucket = "property-documents";
type RpcResult<T> = { data: T | null; error: { message: string } | null };
async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const invoke = supabase.rpc.bind(supabase) as unknown as (name: string, args: Record<string, unknown>) => Promise<RpcResult<T>>;
  const { data, error } = await invoke(name, args);
  if (error || data === null) throw new Error("Service documentaire indisponible");
  return data;
}
function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
    <Helmet><title>{title} | UNPRO</title><meta name="robots" content="noindex,nofollow" /></Helmet>
    <h1 className="text-2xl font-bold">{title}</h1>{children}
  </main>;
}
export function SendDocuments() {
  const { user } = useAuth();
  return user ? <SendDocumentsForUser key={user.id} userId={user.id} /> : null;
}
function SendDocumentsForUser({ userId }: { userId: string }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [recipient, setRecipient] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("invoice");
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ id: string; uploaded: boolean } | null>(null);
  const sent = useQuery({ queryKey: ["document-delivery-sent", userId], queryFn: () => rpc<Sent[]>("list_sent_documents"), enabled: !!userId, retry: false });
  const locked = busy || !!pending;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !confirmed || submitting.current) return;
    submitting.current = true;
    if (file.size < 5 || file.size > 20 * 1024 * 1024 || await file.slice(0,5).text() !== "%PDF-") {
      toast.error("Sélectionnez un PDF original valide (20 Mo maximum)."); submitting.current = false; return;
    }
    setBusy(true);
    const attempt = pending ?? { id: crypto.randomUUID(), uploaded: false };
    setPending(attempt);
    try {
      if (!attempt.uploaded) {
        const { error } = await supabase.storage.from(bucket).upload(userId + "/document-deliveries/" + attempt.id + ".pdf", file, { contentType: "application/pdf", upsert: false });
        if (error) throw error;
        attempt.uploaded = true; setPending({ ...attempt });
      }
      await rpc<string>("create_document_delivery", { p_id: attempt.id, p_recipient_email: recipient.trim(), p_title: title.trim(), p_document_type: kind });
      setPending(null); setRecipient(""); setTitle(""); setFile(null); setConfirmed(false); if (fileInput.current) fileInput.current.value = "";
      await sent.refetch();
      toast.success("Lien créé. Copiez-le dans votre message au client.");
    } catch {
      toast.error("Le lien n'est pas confirmé. Réessayez avec les mêmes informations ou contactez le support.");
    } finally { submitting.current = false; setBusy(false); }
  }
  return <Frame title="Transmettre un document">
    <p>Déposez le PDF original. Seul le destinataire qui confirme son adresse courriel pourra le consulter. Aucun courriel n'est envoyé automatiquement.</p>
    {sent.isError ? <p role="alert">Le service documentaire n'est pas disponible. N'envoyez aucun lien non confirmé.</p> :
      <form onSubmit={submit} className="space-y-4 rounded-xl border p-4">
        <Label htmlFor="delivery-email">Courriel du destinataire</Label><Input id="delivery-email" type="email" required maxLength={254} value={recipient} disabled={locked} onChange={e => {setRecipient(e.target.value);setConfirmed(false);}} />
        <Label htmlFor="delivery-title">Titre ou numéro de facture</Label><Input id="delivery-title" required maxLength={150} value={title} disabled={locked} onChange={e => {setTitle(e.target.value);setConfirmed(false);}} />
        <Label htmlFor="delivery-type">Type de document</Label><select id="delivery-type" className="w-full rounded border bg-background p-2" value={kind} disabled={locked} onChange={e => {setKind(e.target.value);setConfirmed(false);}}>{kinds.map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select>
        <Label htmlFor="delivery-pdf">PDF original</Label><Input ref={fileInput} id="delivery-pdf" type="file" accept="application/pdf,.pdf" required disabled={locked} onChange={e => {setFile(e.target.files?.[0] ?? null);setConfirmed(false);}} />
        {file && <p className="text-sm">{file.name}</p>}
        <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={locked} onChange={e => setConfirmed(e.target.checked)} /> Je confirme le document et l'adresse du client.</label>
        <Button type="submit" disabled={busy || !confirmed || !file || sent.isLoading}>{busy ? "Préparation…" : pending ? "Réessayer" : "Créer le lien sécurisé"}</Button>
      </form>}
    <h2 className="text-lg font-semibold">Documents transmis</h2>
    {sent.isLoading && <p>Chargement…</p>}
    {sent.data?.map(d => <section key={d.id} className="space-y-2 rounded-xl border p-4">
      <p className="font-medium">{d.title}</p><p className="text-sm">{d.recipient_email}</p>
      <p className="text-sm">{d.revoked_at ? "Révoqué" : d.accepted_at ? "Conservé par le client" : new Date(d.expires_at) <= new Date() ? "Expiré" : "Disponible pour le client"}</p>
      {!d.revoked_at && (d.accepted_at || new Date(d.expires_at) > new Date()) && <>
        <Input readOnly value={linkFor(d.id)} aria-label="Lien du document" onFocus={e => e.target.select()} />
        <Button variant="outline" onClick={async () => {try {await navigator.clipboard.writeText(linkFor(d.id));toast.success("Lien copié");} catch {toast.error("Sélectionnez le lien et copiez-le.");}}}>Copier le lien</Button>
      </>}
      {!d.accepted_at && !d.revoked_at && <Button variant="outline" onClick={async () => {if(!confirm("Révoquer l'accès à ce document non accepté ?")) return;try {await rpc("revoke_document_delivery",{p_id:d.id});await sent.refetch();} catch {toast.error("Révocation non confirmée.");}}}>Révoquer le lien</Button>}
    </section>)}
  </Frame>;
}
export function ReceivedDocuments() {
  const { user } = useAuth();
  const { id } = useParams();
  const [selections,setSelections] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState<string|null>(null);
  const received = useQuery({ queryKey: ["document-delivery-inbox", user?.id], queryFn: () => rpc<Received[]>("list_received_documents"), enabled: !!user?.id, retry: false });
  const properties = useQuery({ queryKey: ["document-delivery-properties", user?.id], enabled: !!user?.id, queryFn: async () => {
    const {data,error} = await supabase.from("properties").select("id,address,city").eq("user_id",user!.id);
    if(error) throw error; return data ?? [];
  }});
  const rows = (received.data ?? []).filter(d => !id || d.id === id);
  async function download(d: Received) {
    setBusy(d.id);
    try {
      const {data,error} = await supabase.storage.from(bucket).download(d.storage_path);
      if(error || !data) throw error ?? new Error("document unavailable");
      const objectUrl = URL.createObjectURL(data);
      const a = document.createElement("a"); a.href = objectUrl; a.download = d.title.replace(/[^a-zA-Z0-9À-ÿ ._-]/g,"_") + ".pdf"; a.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {toast.error("Le document n'est pas accessible avec ce compte.");}
    finally {setBusy(null);}
  }
  async function accept(d: Received, property: string|null) {
    setBusy(d.id);
    try {
      await rpc("accept_received_document",{p_id:d.id,p_property_id:property});
      await received.refetch();
      toast.success(property ? "Document ajouté à votre Passeport Maison." : "Document conservé dans votre compte.");
    } catch {toast.error("L'ajout n'a pas été confirmé.");}
    finally {setBusy(null);}
  }
  return <Frame title="Mes documents reçus">
    <p>Vos factures et documents originaux, disponibles gratuitement avec votre compte. Aucun abonnement requis.</p>
    {id && <Link className="text-primary underline" to="/documents-recus">Voir tous mes documents</Link>}
    {received.isLoading && <p>Chargement…</p>}
    {received.isError && <p role="alert">Impossible de charger vos documents. Réessayez plus tard.</p>}
    {!received.isLoading && !received.isError && rows.length === 0 && <p>Aucun document accessible. Utilisez le compte associé au courriel du destinataire. Si nécessaire, demandez le PDF original à votre entrepreneur.</p>}
    {rows.map(d => <section key={d.id} className="space-y-3 rounded-xl border p-4">
      <h2 className="font-semibold">{d.title}</h2>
      <Button onClick={() => download(d)} disabled={!!busy}>Télécharger le PDF original</Button>
      {!d.accepted_at && <Button variant="outline" disabled={!!busy} onClick={() => accept(d,null)}>Conserver dans mon compte</Button>}
      {d.property_id ? <p className="text-sm">Ajouté à votre Passeport Maison</p> : <div className="space-y-2">
        <Label htmlFor={"property-" + d.id}>Ajouter à mon Passeport Maison</Label>
        <select id={"property-" + d.id} className="w-full rounded border bg-background p-2" disabled={properties.isLoading || properties.isError || !!busy} value={selections[d.id] ?? ""} onChange={e => setSelections(s=>({...s,[d.id]:e.target.value}))}><option value="">Choisir une propriété</option>{properties.data?.map(p=><option key={p.id} value={p.id}>{p.address} — {p.city}</option>)}</select>
        {properties.isError && <p>Les propriétés n'ont pas pu être chargées.</p>}
        <Button variant="outline" disabled={!!busy || !selections[d.id]} onClick={()=>accept(d,selections[d.id])}>Ajouter le document</Button>
      </div>}
    </section>)}
    <Link className="text-primary underline" to="/account">Mon compte</Link>
  </Frame>;
}
