import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthSession } from '@/stores/authSessionStore';
import { supabase } from '@/integrations/supabase/client';
import { saveReturnPath } from '@/lib/authReturn';
import { saveAuthIntent } from '@/services/auth/authIntentService';
import { useCreateProperty } from '@/hooks/useProperties';
import { NATIVE_RENO_RETURN, returnToRenoAddress } from '@/lib/renoBullesNavigation';

const RENO_ORIGIN = 'https://unpro-bubbles-lancement.roundlark4.chatgpt.site';
const RENO_URL = RENO_ORIGIN + '/reno-bulles.html';
const HANDOFF = 'reno-address-handoff-v1';
type Handoff = { request: string; mode: 'choose' | 'add'; ownerId?: string | null; expires: number; address?: string; city?: string; selectedPropertyId?: string };

function readHandoff(request: string, mode: string): Handoff | null {
 try {
  const saved = JSON.parse(sessionStorage.getItem(HANDOFF) || 'null') as Handoff | null;
  return saved?.request === request && saved.mode === mode && saved.expires > Date.now() ? saved : null;
 } catch { return null; }
}

export default function RenoBullesProfile() {
 const { session, loading } = useAuthSession();
 const navigate = useNavigate();
 const location = useLocation();
 const params = new URLSearchParams(location.search);
 const shareOrigin = params.get('source') === 'unpro' ? window.location.origin : RENO_ORIGIN;
 const nonce = params.get('request') ?? '';
 const adding = params.get('mode') === 'add';
 const native = params.get('source') === 'unpro' && params.get('flow') === 'address';
 const handoff = native ? readHandoff(nonce, adding ? 'add' : 'choose') : null;
 const matchingOwner = !native || !!handoff && (!adding || handoff.ownerId === session?.user?.id);
 const createProperty = useCreateProperty();
 const [address,setAddress] = useState(() => handoff?.address ?? '');
 const [city,setCity] = useState(() => handoff?.city ?? '');
 const [postal,setPostal] = useState('');
 const savedProperty = useRef<string | null>(handoff?.selectedPropertyId ?? null);
 const submitting = useRef(false);
 const valid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(nonce);
 const [status,setStatus] = useState('');
 const [busy,setBusy] = useState(false);
 useEffect(() => {
  if (!valid || loading || session || (native && !handoff)) return;
  const path=location.pathname+location.search;
  saveReturnPath(path,'manual');
  // Canonical OTP, OAuth and magic-link callbacks read this intent.
  // No client-side role assignment: signup creates the homeowner identity.
  saveAuthIntent({returnPath:path,action:'reno_bulles_address',roleHint:'homeowner'});
  navigate('/login?returnTo='+encodeURIComponent(path),{replace:true});
 },[valid,loading,session,navigate,location.pathname,location.search,native,!!handoff]);
 useEffect(() => {
  if (valid && native && handoff && !adding && session?.user && !loading) {
   returnToRenoAddress();
  }
 },[valid,native,!!handoff,adding,session?.user?.id,loading]);

 async function shareProfile(selectedPropertyId?: string) {
  if(!session?.user || !valid)return;
  if(!window.opener || window.opener.closed){setStatus('Retournez dans Réno-Bulles, puis touchez à nouveau « Connecter mon compte UNPRO ». Votre connexion UNPRO est prête.');return;}
  setBusy(true);setStatus('Chargement de votre profil…');
  try {
   const uid=session.user.id;
   const [profile,properties]=await Promise.all([
    supabase.from('profiles').select('full_name,address_line_1,city').eq('user_id',uid).maybeSingle(),
    supabase.from('properties').select('id,address,city,property_type').eq('user_id',uid).order('created_at',{ascending:false})
   ]);
   if(profile.error || properties.error)throw Error('load');
   if(selectedPropertyId && !properties.data?.some(p=>p.id===selectedPropertyId))throw Error('missing_property');
   // Minimal display snapshot only: no session, bearer, email, documents or roles.
   window.opener.postMessage({type:'unpro:profile',request:nonce,selectedPropertyId:selectedPropertyId || undefined,profile:{name:profile.data?.full_name || '',address:profile.data?.address_line_1 || '',city:profile.data?.city || '',properties:properties.data || []}},shareOrigin);
   setStatus('Profil envoyé à Réno-Bulles. Vous pouvez fermer cette fenêtre.');
  }catch{setStatus('Votre profil est momentanément indisponible. Réessayez.');}
  finally{setBusy(false);}
 }
 async function saveAddress(event: React.FormEvent) {
  event.preventDefault();
  if(!session?.user || !valid || !matchingOwner || busy || createProperty.isPending || submitting.current)return;
  const addr=address.trim(), locality=city.trim(), code=postal.trim().toUpperCase().replace(/\s+/g,'');
  if(!savedProperty.current && (!/^\d+[A-Za-z]?\s+\S.{2,}/.test(addr) || locality.length<2)){
   setStatus('Indiquez le numéro civique, la rue et la ville.');return;
  }
  if(!savedProperty.current && (native || code) && !/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(code)){
   setStatus('Indiquez un code postal canadien valide.');return;
  }
  submitting.current=true;setBusy(true);setStatus('Enregistrement de votre adresse…');
  try {
   // Reuse the authenticated property writer and its server-enforced plan limits.
   if(!savedProperty.current){
    const property=await createProperty.mutateAsync({address:addr,city:locality,province:'QC',...(code?{postal_code:code.slice(0,3)+' '+code.slice(3)}:{})});
    savedProperty.current=property.id;
   }
   if(native && handoff){
    try {
     sessionStorage.setItem(HANDOFF,JSON.stringify({request:nonce,mode:'add',ownerId:session.user.id,expires:Date.now()+60*60*1000,selectedPropertyId:savedProperty.current}));
    } catch {
     setStatus('Adresse enregistrée. Le retour automatique a échoué; réessayez ou revenez aux bulles et sélectionnez votre propriété.');return;
    }
    returnToRenoAddress();
   }else await shareProfile(savedProperty.current);
  }catch(error){setStatus(error instanceof Error && error.name==='PropertyLimitError' ? error.message : savedProperty.current ? 'Adresse enregistrée. Réessayez le retour aux bulles.' : 'L’adresse n’a pas été enregistrée. Réessayez.');}
  finally{submitting.current=false;setBusy(false);}
 }
 const unavailable = native && (!handoff || (session?.user && !matchingOwner));
 return <main className="min-h-screen flex items-center justify-center p-6" style={{background:'#10171e',color:'#f7efe5'}}>
  <section className="w-full max-w-md rounded-3xl border p-7 space-y-5" style={{borderColor:'#aa7955',background:'#1e252c'}}>
   <p style={{color:'#e9b37d'}}>Réno-Bulles par UNPRO</p>
   <h1 className="text-3xl font-semibold">Un compte, vos propriétés.</h1>
   <p>Retrouvez votre profil UNPRO dans Réno-Bulles pour choisir la propriété où vous cherchez un entrepreneur.</p>
   {!valid ? <p role="alert">Ouvrez votre profil depuis Réno-Bulles pour continuer.</p> : unavailable ? <p role="alert">Revenez dans l’onglet où vous avez commencé votre recherche. Votre connexion UNPRO y sera disponible.</p> : loading || !session ? <p role="status">Connexion à votre compte UNPRO…</p> : native && !adding ? <p role="status">Retour à votre recherche…</p> : !adding ? <button type="button" onClick={()=>shareProfile()} disabled={busy} className="w-full rounded-xl p-4 font-semibold" style={{background:'#efb781',color:'#17191b'}}>{busy?'Chargement…':'Afficher mon profil dans Réno-Bulles'}</button> : null}
   {valid && !unavailable && !loading && session && adding && <form onSubmit={saveAddress} className="space-y-4">
    <h2 className="text-xl font-semibold">Ajouter une adresse à mon dossier</h2>
    <label className="block">Adresse<input required minLength={4} maxLength={300} autoComplete="street-address" disabled={busy||!!savedProperty.current} value={address} onChange={e=>setAddress(e.target.value)} className="block w-full rounded-xl p-3 text-black" /></label>
    <label className="block">Ville<input required minLength={2} maxLength={100} autoComplete="address-level2" disabled={busy||!!savedProperty.current} value={city} onChange={e=>setCity(e.target.value)} className="block w-full rounded-xl p-3 text-black" /></label>
    <label className="block">Code postal<input required={native} maxLength={8} autoComplete="postal-code" disabled={busy||!!savedProperty.current} value={postal} onChange={e=>setPostal(e.target.value)} className="block w-full rounded-xl p-3 text-black" /></label>
    <button disabled={busy||createProperty.isPending} className="w-full rounded-xl p-4 font-semibold" style={{background:'#efb781',color:'#17191b'}}>Enregistrer et revenir aux bulles</button>
   </form>}
   <p role="status">{status}</p>
   <a className="block underline" href={shareOrigin === window.location.origin ? NATIVE_RENO_RETURN : RENO_URL}>Retour à Réno-Bulles</a>
   <a className="block underline" href="/dashboard/properties">Gérer mes propriétés dans UNPRO</a>
  </section>
 </main>;
}
