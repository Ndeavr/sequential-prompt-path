import {useEffect,useState} from "react";
import {readWindows,nextDay} from "@/services/bookingWindows";
import {zonedWallTime} from "@/services/bookingSlotEngine";
import {supabase} from "@/integrations/supabase/client";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";

const kinds={vacation:"Vacances",distance:"Trajet exceptionnel",fourth:"4ᵉ visite à proximité"};
type Kind=keyof typeof kinds;
const midnight=(s:string)=>{const [y,m,d]=s.split("-").map(Number);return zonedWallTime(y,m,d,0,0).toISOString()};
const local=(s:string)=>new Date(s).toLocaleDateString("fr-CA",{timeZone:"America/Toronto"});
export default function BookingWindows({id,pro}:{id:string;pro:boolean}){
 const [a,A]=useState(""),[b,B]=useState(""),[kind,K]=useState<Kind>("vacation"),[n,N]=useState(15);
 const [live,L]=useState(false),[waiting,W]=useState(false),[version,V]=useState(0);
 const [rows,R]=useState<{id:string;label:string;vacation:boolean}[]>([]);
 useEffect(()=>{
   let active=true;
   void (async()=>{
     if(!await readWindows(id))return;
     const [busy,rules]=await Promise.all([
       supabase.from("booking_blackouts").select("id,start_at,end_at").eq("contractor_id",id).eq("source","unpro_vacation").gt("end_at",new Date().toISOString()),
       supabase.from("booking_overrides" as never).select("*").eq("contractor_id",id).gte("ends_on",local(new Date().toISOString()))
     ]);
     if(busy.error||rules.error)throw Error();
     if(active){
       R([...busy.data.map(v=>({id:v.id,label:"Vacances · "+local(v.start_at)+" – "+local(new Date(Date.parse(v.end_at)-1).toISOString()),vacation:true})),
        ...(rules.data as unknown as {id:string;kind:Kind;starts_on:string;ends_on:string;minutes:number|null}[]).map(v=>({id:v.id,vacation:false,label:kinds[v.kind]+" · "+v.starts_on+" – "+v.ends_on+" · "+(v.minutes? v.minutes+" min":"sans limite de trajet")}))]);
       L(true);
     }
   })().catch(()=>{if(active)toast.error("Exceptions indisponibles")});
   return ()=>{active=false};
 },[version,id]);
 const valid=a&&b&&a<=b&&Date.parse(b)-Date.parse(a)<=365*86400000;
 async function save(remove?:typeof rows[number]){
   W(true);
   try{
     const table=supabase.from(((remove?.vacation??(kind==="vacation"))?"booking_blackouts":"booking_overrides") as never);
     const result=remove?await table.delete().eq("contractor_id",id).eq("id",remove.id).select("id").single():
       await table.insert((kind==="vacation"?{contractor_id:id,start_at:midnight(a),end_at:midnight(nextDay(b)),source:"unpro_vacation"}:
       {contractor_id:id,kind,starts_on:a,ends_on:b,minutes:n||null}) as never).select("id").single();
     if(result.error)throw result.error;
     V(v=>v+1);toast.success(remove?"Exception retirée":"Exception enregistrée");A("");B("");
   }catch{toast.error("Modification refusée")}finally{W(false)}
 }
 if(!live&&!pro)return null;
 return <details className="border rounded-xl p-3"><summary>{live?"Exceptions temporaires":"Préparer des vacances dans Google Agenda"}</summary>
 <div className="space-y-3 pt-4">
 {live&&<select className="w-full bg-background" value={kind} onChange={e=>{K(e.target.value as Kind);N(15)}}>
 {Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}
 <div className="flex gap-3 flex-wrap"><label>Du <input type="date" value={a} onChange={e=>A(e.target.value)}/></label>
 <label>Au inclus <input type="date" min={a} value={b} onChange={e=>B(e.target.value)}/></label></div>
 {kind!=="vacation"&&<label>Trajet maximal en minutes {kind==="distance"?"(0 pour lever la limite)":"(1 à 60)"}
 <input className="w-20 border" type="number" value={n} onChange={e=>N(Number(e.target.value))}/></label>}
 {live?<><p>Les visites déjà réservées restent en place. Une quatrième visite exige trois rendez-vous et un trajet vérifié. Les marges et le territoire restent en vigueur.</p>
 <Button disabled={waiting||!valid||kind!=="vacation"&&(!Number.isInteger(n)||n<(kind==="fourth"?1:0)||n>(kind==="fourth"?60:240))} onClick={()=>save()}>Ajouter cette exception</Button>
 {rows.map(r=><div key={r.id}>{r.label} <Button variant="outline" disabled={waiting} onClick={()=>save(r)}>Retirer</Button></div>)}</>:
 <><p>Choisissez le calendrier connecté, indiquez « Occupé » et enregistrez dans Google Agenda. Vérifiez la synchronisation avant de compter sur ce blocage.</p>
 {valid&&<a className="underline" target="_blank" rel="noopener noreferrer" href={"https://calendar.google.com/calendar/render?action=TEMPLATE&text=Indisponible&dates="+a.replace(/-/g,"")+"/"+nextDay(b).replace(/-/g,"")+"&ctz=America%2FToronto"}>Ouvrir Google Agenda</a>}</>}
 </div></details>;
}
