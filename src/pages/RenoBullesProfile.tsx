import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthSession } from '@/stores/authSessionStore';
import { supabase } from '@/integrations/supabase/client';
import { saveReturnPath } from '@/lib/authReturn';

import { useCreateProperty } from '@/hooks/useProperties';

const RENO_ORIGIN = 'https://unpro-bubbles-lancement.roundlark4.chatgpt.site';
const RENO_URL = RENO_ORIGIN + '/reno-bulles.html';
export default function RenoBullesProfile() {
 const { session, loading } = useAuthSession();
 const navigate = useNavigate();
 const location = useLocation();
 const shareOrigin = new URLSearchParams(location.search).get('source') === 'unpro' ? window.location.origin : RENO_ORIGIN;
 const nonce = new URLSearchParams(location.search).get('request') ?? '';
 const params=new URLSearchParams(location.search);
 const adding=params.get('mode')==='add';
 const entering=params.get('mode')==='entry';
 const validId=(value:string)=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
 const createProperty = useCreateProperty();
 const [address,setAddress] = useState('');
 const [city,setCity] = useState('');
 const savedProperty = useRef<string | null>(null);
 const valid = validId(nonce);
 const [status,setStatus] = useState('');
 const [busy,setBusy] = useState(false);
 const sharing=useRef(false);
 const entryAttempt=useRef('');
 useEffect(() => {
  if (!valid || loading || session) return;
  const path=location.pathname+location.search;
  saveReturnPath(path,'manual');
  navigate('/login?returnTo='+encodeURIComponent(path),{replace:true});
 },[valid,loading,session,navigate,location.pathname,location.search]);
 useEffect(() => {
  if(!entering||!valid||loading||!session?.user.id||!window.opener)return;
  const key=nonce+':'+session.user.id;
  if(entryAttempt.current===key)return;
  entryAttempt.current=key;
  void shareProfile();
 },[entering,valid,loading,session?.user.id,nonce]);
 async function shareProfile(selectedPropertyId?: string) {
  if(!session?.user || !valid || sharing.current)return;
  if(!window.opener){setStatus('Retour à Réno-Bulles');return;}
  sharing.current=true;setBusy(true);setStatus('Connexion…');
  try {
   const uid=session.user.id;
   const [profile,properties]=await Promise.all([
    supabase.from('profiles').select('full_name,address_line_1,city').eq('user_id',uid).maybeSingle(),
    supabase.from('properties').select('id,address,city,property_type,is_active').eq('user_id',uid).order('created_at',{ascending:false})
   ]);
   if(profile.error || properties.error)throw Error('load');
   // Minimal display snapshot only: no session, bearer, email, documents or roles.
   window.opener.postMessage({type:'unpro:profile',request:nonce,selectedPropertyId:selectedPropertyId || undefined,profile:{name:profile.data?.full_name || '',address:profile.data?.address_line_1 || '',city:profile.data?.city || '',properties:(properties.data||[]).filter(p=>p.is_active===true).map(({id,address,city,property_type})=>({id,address,city,property_type}))}},shareOrigin);
   setStatus('Connecté');
  }catch{setStatus('Votre profil est momentanément indisponible. Réessayez.');}
  finally{sharing.current=false;setBusy(false);}
 }
 async function saveAddress(event: React.FormEvent) {
  event.preventDefault();
  if(!session?.user || !valid || busy || createProperty.isPending)return;
  setStatus('Enregistrement…');
  try {
   // Reuse the authenticated property writer and its server-enforced plan limits.
   if(!savedProperty.current){
    const property=await createProperty.mutateAsync({address:address.trim(),city:city.trim(),province:'QC'});
    savedProperty.current=property.id;
   }
   await shareProfile(savedProperty.current);
  }catch(error){setStatus(error instanceof Error && error.name==='PropertyLimitError' ? error.message : 'L’adresse n’a pas été enregistrée. Réessayez.');}
 }
 return <main className="min-h-screen flex items-center justify-center p-6" style={{background:'#10171e',color:'#f7efe5'}}>
  <section className="w-full max-w-md rounded-3xl border p-7 space-y-5" style={{borderColor:'#aa7955',background:'#1e252c'}}>
   <p style={{color:'#e9b37d'}}>Réno-Bulles par UNPRO</p>
   <h1 className="text-3xl font-semibold">{adding?'Votre adresse':'Connexion'}</h1>
   {!valid ? <p role="alert">Retour à Réno-Bulles</p> : loading || !session ? <p role="status">Connexion…</p> : !window.opener ? <a className="block underline" href={shareOrigin===window.location.origin?'/reno-bulles':RENO_URL}>Retour à Réno-Bulles</a> : !adding && (!entering || status.includes('indisponible')) ? <button type="button" onClick={()=>shareProfile()} disabled={busy} className="w-full rounded-xl p-4 font-semibold" style={{background:'#efb781',color:'#17191b'}}>{busy?'Connexion…':entering?'Réessayer':'Se connecter'}</button> : null}
   {valid && session && adding && <form onSubmit={saveAddress} className="space-y-4">
    <label className="block">Adresse<input required minLength={4} maxLength={300} autoComplete="street-address" value={address} onChange={e=>{setAddress(e.target.value);savedProperty.current=null;}} className="block w-full rounded-xl p-3 text-black" /></label>
    <label className="block">Ville<SuggestedInput kind="city" bare required minLength={2} maxLength={100} autoComplete="address-level2" value={city} onChange={e=>{setCity(e.target.value);savedProperty.current=null;}} className="block w-full rounded-xl p-3 text-black" /></label>
    <button disabled={busy||createProperty.isPending} className="w-full rounded-xl p-4 font-semibold" style={{background:'#efb781',color:'#17191b'}}>Enregistrer</button>
   </form>}
   <p role="status">{status}</p>

   
  </section>
 </main>;
}

