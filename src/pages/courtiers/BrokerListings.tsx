import { useState } from "react";
import { Link,useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import MainLayout from "@/layouts/MainLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Listing={id:string;title:string;city:string;listing:string;price:number;video:string|null;published:boolean;pending:boolean};
async function call(action:string,params:Record<string,unknown>={}){
 const {data,error}=await supabase.functions.invoke("broker-listings",{body:{action,...params}});
 if(error||data?.error) throw new Error(data?.error||"request");
 return data;
}
export default function BrokerListings(){
 const {pathname,search}=useLocation();
 const studio=pathname==="/broker/listings";
 const en=pathname.startsWith("/en/");
 const listingId=studio?null:new URLSearchParams(search).get("id");
 const landing=en?"/en/real-estate-brokers/video-listing":"/courtiers/annonce-video";
 const gallery=en?"/en/real-estate":"/immobilier";
 async function share(x:Listing){
   const url=new URL(gallery,window.location.origin);
   url.searchParams.set("id",x.id);
   try {
     if(navigator.share) await navigator.share({title:x.title,url:url.href});
     else {
       await navigator.clipboard.writeText(url.href);
       setNotice(en?"Link copied":"Lien copié");
     }
   } catch(e){
     if(e instanceof Error && e.name==="AbortError")return;
     window.prompt(en?"Copy this link":"Copiez ce lien",url.href);
   }
 }
 const {user}=useAuth();
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [city,setCity]=useState("");
 const {data=[],isLoading,isError,refetch}=useQuery<Listing[]>({
 queryKey:["broker-listings",studio?user?.id:"public",listingId],enabled:!studio||!!user,
 queryFn:()=>call(studio?"mine":"public",{id:listingId}),staleTime:30000
 });
 const messages:Record<string,string>={
 disabled:"Mirino n’est pas activé. Votre brouillon est conservé.",
 credit:"Aucun crédit vidéo autorisé. Votre brouillon est conservé.",
 expired:"Annonce expirée. Créez une nouvelle fiche.",
 pending:"Génération en cours. Vérifiez à nouveau dans quelques instants.",
 review:"Génération à vérifier avec le soutien UNPRO. Ne relancez pas la demande.",
 request:"Action impossible. Vérifiez votre profil de courtier et vos informations."
 };
 async function run(action:string,params:Record<string,unknown>,form?:HTMLFormElement){
 if(busy)return;
 setBusy(true);setNotice("");
 try{
 await call(action,{...params,consent:true});
 form?.reset();
 setNotice(action==="generate"?"Demande envoyée. Cliquez sur Vérifier la vidéo pour récupérer le résultat.":"Modification enregistrée.");
 }catch(e){setNotice(messages[e instanceof Error?e.message:"request"]||messages.request)}
 finally{await refetch();setBusy(false)}
 }
 const rows=data.filter(x=>x.city.toLowerCase().includes(city.trim().toLowerCase()));
 return <MainLayout><main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
 <h1 className="text-3xl font-bold">{studio?"Mes propriétés · Studio Mirino":en?"Real estate · Video tours":"Immobilier · Visites vidéo"}</h1>
 <Link className="inline-block text-primary underline" to={studio?"/immobilier":landing}>{studio?"Voir les annonces publiques":en?"Create a video listing":"Créer mon annonce vidéo"}</Link>
 {studio?<form className="grid gap-4 rounded-2xl border p-5 sm:grid-cols-2" onSubmit={e=>{
 e.preventDefault();const form=e.currentTarget;
 void run("save",Object.fromEntries(new FormData(form)),form);
 }}>
 <label>Titre de l’annonce<Input required name="title" maxLength={120}/></label>
 <label>Ville<Input required name="city" maxLength={80}/></label>
 <label>Prix demandé ($ CA)<Input required name="price" type="number" min={1} max={2147483647}/></label>
 <label>Annonce officielle du courtier<Input required name="listing" type="url" pattern="https://.*" placeholder="https://…"/></label>
 <label className="sm:col-span-2">Lien direct vers une photo publique (JPG, PNG ou WebP)<Input required name="photo" type="url" pattern="https://.*" placeholder="https://…/salon.jpg"/></label>
 <label className="sm:col-span-2"><input required type="checkbox"/> Je suis autorisé à diffuser cette annonce et à transmettre cette photo à Mirino pour créer une animation IA.</label>
 <Button disabled={busy}>Enregistrer le brouillon</Button>
 <p className="text-sm">Les annonces expirent 90 jours après leur création. Retirez toute propriété vendue.</p>
 </form>:listingId?<Link className="block underline" to={gallery}>{en?"All properties":"Toutes les propriétés"}</Link>:<Input aria-label={en?"City":"Ville"} placeholder={en?"Filter by city":"Filtrer par ville"} value={city} onChange={e=>setCity(e.target.value)}/>}
 <p role="status">{notice}</p>
 {isLoading?"…":isError?<Button onClick={()=>void refetch()}>{en?"Retry":"Réessayer"}</Button>:!rows.length?<p>{en?"No matching properties.":studio?"Aucune propriété enregistrée.":"Aucune propriété à afficher pour le moment."}</p>:null}
 <div className="grid gap-5 md:grid-cols-2">{rows.map(x=><article key={x.id} className="min-w-0 space-y-3 rounded-2xl border p-4">
 {x.video&&<><video className="aspect-video w-full rounded-xl bg-black" controls playsInline preload="metadata" src={x.video}/><p className="text-xs">{en?"AI animation from a photo. Verify details in the original listing.":"Animation IA à partir d’une photo. Vérifiez les détails dans l’annonce originale."}</p></>}
 <h2 className="break-words text-xl font-bold">{x.title}</h2>
 <p className="break-words">{x.city} · {x.price.toLocaleString(en?"en-CA":"fr-CA",{style:"currency",currency:"CAD",maximumFractionDigits:0})}</p>
 <a className="inline-block py-2 text-primary underline" href={x.listing} target="_blank" rel="noopener noreferrer nofollow">{en?"View original listing ↗":"Voir l’annonce originale ↗"}</a>
 {x.published&&<div><Button type="button" variant="outline" onClick={()=>void share(x)}>{en?"Share this listing":"Partager cette annonce"}</Button></div>}
 {studio&&<div><Button disabled={busy} onClick={()=>{
 const action=x.published?"withdraw":x.video?"publish":x.pending?"check":"generate";
 if(action==="generate"&&!window.confirm("Envoyer la photo à Mirino et utiliser un crédit pour 5 secondes de vidéo silencieuse ?"))return;
 if(action==="publish"&&!window.confirm("J’ai visionné la vidéo et vérifié sa fidélité au bien. Publier sur UNPRO ?"))return;
 void run(action,{id:x.id});
 }}>{x.published?"Retirer de la section Immobilier":x.video?"Publier dans Immobilier":x.pending?"Vérifier la vidéo":"Créer avec Mirino · 1 crédit"}</Button></div>}
 </article>)}</div>
 </main></MainLayout>
}