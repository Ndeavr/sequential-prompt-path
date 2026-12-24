import BookingWindows from "./BookingWindows";
import { useCallback, useEffect, useState } from "react";
import { Mic } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAlexVoiceInput } from "@/hooks/useAlexVoiceInput";
import { request } from "@/lib/permissionManager";
import { supabase } from "@/integrations/supabase/client";
import { dictate, initialPolicy, publishTemplate, readTemplate, timing, validPolicy, week, type Policy } from "@/services/estimatePolicy";

const labels = {
  duration_minutes:"Durée (min)", buffer_before_minutes:"Marge avant (min)",
  buffer_after_minutes:"Marge après (min)", min_notice_hours:"Préavis (h)",
  max_daily_count:"Maximum par jour", travel_padding_minutes:"Temps de route réservé (min)",
};
const keys=Object.keys(labels) as (keyof typeof timing)[];
const days=["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];

export default function EstimateRules({contractorId}:{contractorId?:string}) {
  const [open,setOpen]=useState(false);
  const [target,setTarget]=useState("");
  const [search,setSearch]=useState("");
  const [matches,setMatches]=useState<{id:string;business_name:string|null}[]>([]);
  const id=contractorId||target;
  return <section className="rounded-xl border bg-card p-4 space-y-4 mb-5">
    <Button variant="outline" aria-expanded={open} onClick={()=>setOpen(!open)}>Règles de soumission · Clara</Button>
    {open && <>{!contractorId && <>
      <form className="flex gap-2" onSubmit={async e=>{
        e.preventDefault();
        const {data,error}=await supabase.from("contractors").select("id,business_name")
          .ilike("business_name","%"+search.trim()+"%").limit(30);
        if(error || !data?.length) toast.error("Aucun résultat disponible");
        setTarget(""); setMatches(data??[]);
      }}>
        <Input aria-label="Entreprise" placeholder="Nom de l’entreprise" required minLength={2} value={search} onChange={e=>setSearch(e.target.value)}/>
        <Button>Rechercher</Button>
      </form>
      <select className="w-full p-2 bg-background border rounded" aria-label="Portée" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="">Modèle commun · nouvelles soumissions</option>
        {matches.map(c=><option key={c.id} value={c.id}>{c.business_name} · {c.id.slice(0,6)}</option>)}
      </select>
    </>}
    <Editor key={id} id={id} pro={!!contractorId}/>
    {id&&<BookingWindows key={"dates"+id} id={id} pro={!!contractorId}/>}
    </>}
  </section>;
}

function Editor({id,pro}:{id:string;pro:boolean}) {
  const [base,setBase]=useState<Policy>();
  const [p,set]=useState<Policy>();
  const [type,setType]=useState("");
  const [title,setTitle]=useState("");
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [text,write]=useState("");
  const onTranscript=useCallback((s:string,final:boolean)=>{if(final) write(v=>[v,s].join(" ").trim());},[]);
  const voice=useAlexVoiceInput({language:"fr-CA",onTranscript,silenceTimeoutMs:2500});
  useEffect(()=>{
    let live=true;
    async function load(){
      if(!id) return readTemplate();
      const [types,hours,rules]=await Promise.all([
        supabase.from("booking_appointment_types").select("*").eq("contractor_id",id)
          .eq("is_active",true).in("category",["evaluation","estimate"]).order("sort_order"),
        supabase.from("booking_availability").select("*").eq("contractor_id",id),
        supabase.from("contractor_booking_rules").select("max_evenings_per_week,max_travel_minutes,prefer_compact_schedule").eq("contractor_id",id).maybeSingle()
      ]);
      if(types.error||hours.error||rules.error) throw Error();
      const row=types.data.find(t=>t.slug==="soumission-gratuite")??types.data[0];
      if(!row) throw Error();
      if(live){setType(row.id);setTitle(row.title);}
      const t={...timing};
      for(const k of keys) t[k]=row[k]??timing[k];
      return {timing:t,hours:week(hours.data),max_evenings_per_week:rules.data?.max_evenings_per_week??null,
        max_travel_minutes:rules.data?.max_travel_minutes??null,prefer_compact_schedule:!!rules.data?.prefer_compact_schedule};
    }
    load().then(v=>{if(live){setBase(v);set(v);}}).catch(()=>{if(live)setFailed(true);});
    return ()=>{live=false;};
  },[id]);
  if(failed) return <p role="alert">Vérifiez les accès et la présence d’un type de soumission ou d’évaluation actif.</p>;
  if(!p||!base) return <p>Chargement…</p>;
  const save=async()=>{
    if(!validPolicy(p)) return;
    setBusy(true);
    try{
      if(!id) await publishTemplate(p);
      else {
        const changes=Object.fromEntries(keys.filter(k=>p.timing[k]!==base.timing[k]).map(k=>[k,p.timing[k]]));
        if(Object.keys(changes).length) {
          const result=await supabase.from("booking_appointment_types").update(changes)
            .eq("contractor_id",id).eq("id",type).select("id").single();
          if(result.error) throw result.error;
        }
        const changed=p.hours.filter((h,i)=>JSON.stringify(h)!==JSON.stringify(base.hours[i]));
        if(changed.length){
          const result=await supabase.from("booking_availability").upsert(changed.map(h=>({...h,contractor_id:id})),{onConflict:"contractor_id,day_of_week"});
          if(result.error) throw result.error;
        }
        const fields=["max_evenings_per_week","max_travel_minutes","prefer_compact_schedule"] as const;
        const patch=Object.fromEntries(fields.filter(k=>base[k]!==p[k]).map(k=>[k,p[k]]));
        if(Object.keys(patch).length){
          const result=await supabase.from("contractor_booking_rules").upsert({contractor_id:id,...patch},{onConflict:"contractor_id"});
          if(result.error) throw result.error;
        }
      }
      setBase(p);write("");toast.success("Règles enregistrées");
      if(pro) window.location.reload();
    }catch{toast.error("Enregistrement incomplet. Rechargez et vérifiez les valeurs.");}
    finally{setBusy(false);}
  };
  return <fieldset disabled={busy} className="space-y-4 min-w-0">
    <h3 className="font-semibold">{title||"Modèle commun"}</h3>
    <p className="text-sm">{id?"Les horaires et les règles de déplacement concernent toute l’entreprise.":"Les réglages existants restent intacts."}</p>
    {id&&<Button variant="outline" onClick={()=>readTemplate().then(set).catch(()=>toast.error("Modèle indisponible"))}>Reprendre le modèle commun</Button>}
    <textarea className="border rounded-lg w-full p-3 bg-background" aria-label="Consignes pour Clara" value={text} onChange={e=>write(e.target.value)}
      placeholder="Soumission de 60 minutes, marge de 15 minutes, maximum 3 par jour, jamais le vendredi soir."/>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={async()=>{
        if(voice.isListening) return voice.stopListening();
        if(await request("mic")==="granted") voice.startListening();
        else toast.error("Micro indisponible. Écrivez vos consignes.");
      }}><Mic className="w-4 mr-2"/>{voice.isListening?"Arrêter":"Dicter à Clara"}</Button>
      <Button disabled={!text.trim()||voice.isListening} onClick={()=>{
        set(dictate(p,text));toast.info("Vérifiez les valeurs reconnues avant d’enregistrer. Le maximum quotidien reste strict.");
      }}>Prévisualiser</Button>
    </div>
    <div className="grid grid-cols-2 gap-3 text-sm">
      {keys.map(k=><label key={k}>{labels[k]}
        <Input type="number" value={Number.isNaN(p.timing[k])?"":p.timing[k]} onChange={e=>set({...p,timing:{...p.timing,[k]:e.target.valueAsNumber}})}/>
      </label>)}
      {(["max_evenings_per_week","max_travel_minutes"] as const).map(k=><label key={k}>
        {k==="max_evenings_per_week"?"Soirs / semaine":"Trajet maximal (min)"}
        <Input type="number" placeholder="Non défini" value={p[k]??""} onChange={e=>set({...p,[k]:e.target.value?e.target.valueAsNumber:null})}/>
      </label>)}
    </div>
    <label className="flex gap-2"><input type="checkbox" checked={p.prefer_compact_schedule} onChange={e=>set({...p,prefer_compact_schedule:e.target.checked})}/>Regrouper les visites</label>
    <p className="text-sm">Horaire du Québec · pause de midi à 13 h</p>
    {p.hours.map((h,i)=>{
      const edit=(patch:Partial<typeof h>)=>set({...p,hours:p.hours.map((a,j)=>j===i?{...a,...patch}:a)});
      const name=days[h.day_of_week];
      return <div className="flex gap-2 flex-wrap items-center text-sm" key={name}>
        <label className="w-24"><input type="checkbox" checked={h.is_active} onChange={e=>edit({is_active:e.target.checked})}/> {name}</label>
        {h.is_active&&(["start_time","end_time"] as const).map(k=><input className="border bg-background rounded p-1" key={k} aria-label={name+(k==="start_time"?" début":" fin")} type="time" value={h[k]} onChange={e=>edit({[k]:e.target.value})}/>)}
      </div>;
    })}
    {!validPolicy(p)&&<p role="alert">Vérifiez les heures, les durées et les limites.</p>}
    {pro&&<p className="text-sm">L’enregistrement recharge la page. Sauvegardez d’abord vos autres modifications.</p>}
    <Button disabled={!validPolicy(p)||voice.isListening} onClick={save}>{id?"Confirmer ces règles":"Enregistrer le modèle commun"}</Button>
  </fieldset>;
}
