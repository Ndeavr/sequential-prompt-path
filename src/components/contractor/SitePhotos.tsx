import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type Photo = { id:string; label:string; date:string; shared?:boolean };
type Item = { id:string; name?:string; thumb?:string; ticket?:string };
type Args = { job?:string; home?:string; selection?:string[]; origin?:string };
const storage = supabase.storage.from("site-photos");
const btn = "min-h-11 rounded-lg border px-3 py-2 text-sm disabled:opacity-50";
const oauthKey = "unpro.cc.pending";

async function rpc<T>(operation:string, args:Args={}) {
  // Narrow bridge until the next Supabase schema generation.
  const {data,error} = await supabase.rpc("jobsite_photos" as never,{operation,...args} as never);
  if(error) throw new Error("Accès au chantier impossible. Actualisez la page.");
  return data as unknown as T;
}
async function company(action:string,job:string,params:Record<string,unknown>={}) {
  const {data,error}=await supabase.functions.invoke("companycam-import",{body:{action,job,...params}});
  if(error || !data || data.error) throw new Error(data?.error==="disabled"
    ? "Connexion CompanyCam non configurée. Ajoutez les photos exportées depuis votre appareil."
    : "Connexion CompanyCam expirée ou indisponible. Reconnectez-vous ou importez vos fichiers.");
  return data;
}

async function savePhoto(job:string,file:Blob,origin:string) {
  if(file.size>10485760 || (origin==="device" && !["image/jpeg","image/png","image/webp"].includes(file.type)))
    throw new Error("Choisissez une image JPEG, PNG ou WebP de 10 Mo maximum.");
  // Re-encode to remove EXIF including GPS before writing to the private bucket.
  const image=await createImageBitmap(file);
  const scale=Math.min(1,2400/Math.max(image.width,image.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  const jpeg=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",0.9));
  if(!jpeg) throw new Error("Image illisible.");
  const id=await rpc<string>("reserve",{job,origin});
  const {error}=await storage.upload(id+".jpg",jpeg,{contentType:"image/jpeg",upsert:false});
  if(error) throw new Error("Échec de l’enregistrement de la photo.");
}

function Preview({photo}:{photo:Photo}) {
  const {data,isError}=useQuery({
    queryKey:["site-photo-preview",photo.id],
    queryFn:async()=>{
      const {data,error}=await storage.createSignedUrl(photo.id+".jpg",180);
      if(error) throw error;
      return data.signedUrl;
    },refetchInterval:120000,staleTime:60000,gcTime:0
  });
  return <>{data?<a href={data} target="_blank" rel="noreferrer">
    <img className="aspect-square w-full rounded-lg object-cover" src={data} alt={"Photo du chantier · "+photo.label}/>
  </a>:isError?"Photo indisponible":"…"}
  <p className="text-xs">{new Date(photo.date).toLocaleDateString("fr-CA")} · {photo.label==="device"?"Appareil":photo.label==="companycam"?"CompanyCam":photo.label}</p></>;
}

export function PassportPhotos({home}:{home:string}) {
  const {user}=useAuth();
  const {data,isError}=useQuery({
    queryKey:["passport-site-photos",user?.id,home],enabled:!!user,
    queryFn:()=>rpc<Photo[]>("passport",{home}),refetchInterval:60000
  });
  if(isError) return <p>Photos de chantier temporairement indisponibles.</p>;
  if(!data?.length) return null;
  return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="font-semibold">Photos de chantier · Passeport Maison</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{data.map(photo=>
      <div key={photo.id}><Preview photo={photo}/></div>)}</div>
  </section>;
}

function takeCallback() {
  const url=new URL(window.location.href);
  const pending=sessionStorage.getItem(oauthKey);
  if(!pending || !url.searchParams.has("state")) return;
  const saved=JSON.parse(pending);
  if(saved.state!==url.searchParams.get("state")) return;
  sessionStorage.removeItem(oauthKey);
  const code=url.searchParams.get("code");
  for(const key of ["state","code","error","error_description"]) url.searchParams.delete(key);
  history.replaceState(history.state,"",url);
  return {job:String(saved.job),code};
}

export default function SitePhotos() {
  const {user}=useAuth();
  const [job,setJob]=useState("");
  const [connection,setConnection]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const {data:jobs=[],isError,isLoading}=useQuery({
    queryKey:["site-jobs",user?.id],enabled:!!user,queryFn:()=>rpc<Photo[]>("jobs")
  });
  useEffect(()=>{
    const cb=takeCallback();
    if(!cb) return;
    setJob(cb.job);
    if(!cb.code){setMessage("Connexion annulée.");return;}
    setBusy(true);
    company("exchange",cb.job,{code:cb.code}).then(r=>setConnection(r.session))
      .catch(e=>setMessage(e.message)).finally(()=>setBusy(false));
  },[]);
  const current=jobs.find(x=>x.id===job);
  return <details open={!!job||undefined} className="rounded-xl border p-4 space-y-3">
    <summary className="cursor-pointer font-semibold">Mes chantiers · Photos et CompanyCam</summary>
    {message&&<p role="status">{message}</p>}
    {isLoading?"…":isError?"Chantiers indisponibles.":!jobs.length?
      <p>Un rendez-vous confirmé ou terminé lié à une propriété est nécessaire.</p>:
      <label className="block">Chantier
        <select className="block w-full rounded-lg border bg-background p-3" value={job} disabled={busy}
          onChange={e=>{setJob(e.target.value);setConnection("");setMessage("");}}>
          <option value="">Choisir une propriété</option>
          {jobs.map(j=><option key={j.id} value={j.id}>{j.label}</option>)}
        </select>
      </label>}
    {current&&<Album key={job} job={job} address={current.label} session={connection}
      busy={busy} setBusy={setBusy} disconnect={()=>setConnection("")}/>}
  </details>;
}

function Album({job,address,session,busy,setBusy,disconnect}:{
  job:string;address:string;session:string;busy:boolean;setBusy:(v:boolean)=>void;disconnect:()=>void
}) {
  const [selected,select]=useState<string[]>([]);
  const [project,setProject]=useState("");
  const [page,setPage]=useState(1);
  const [notice,setNotice]=useState("");
  const {user}=useAuth();
  const {data:photos=[],refetch,isError}=useQuery({
    queryKey:["site-album",user?.id,job],queryFn:()=>rpc<Photo[]>("list",{job}),gcTime:0
  });
  const remote=useQuery<{items:Item[];more:boolean}>({
    queryKey:["cc-items",user?.id,job,project,page,!!session],enabled:!!session,gcTime:0,retry:false,
    queryFn:()=>company(project?"photos":"projects",job,{ticket:session,project,page})
  });
  async function run(task:()=>Promise<void>){
    if(busy) return;
    setBusy(true);setNotice("");
    try {await task();}
    catch(e){setNotice(e instanceof Error?e.message:"Opération impossible.");}
    finally {await refetch();setBusy(false);}
  }
  return <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm">
    <p>Photos privées par défaut. Seules les photos cochées et confirmées seront transmises au propriétaire. Aucune publication sur votre fiche.</p>
    <label className="block">Ajouter des photos ou des fichiers exportés de CompanyCam (10 Mo par image)
      <input className="block w-full py-2" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{
        const files=Array.from(e.target.files??[]);e.target.value="";
        void run(async()=>{
          for(const file of files) await savePhoto(job,file,"device");
          setNotice("Photos enregistrées en privé.");
        });
      }}/>
    </label>
    {!session?<button type="button" className={btn} onClick={()=>void run(async()=>{
      const {url,state}=await company("start",job);
      sessionStorage.setItem(oauthKey,JSON.stringify({state,job}));
      location.assign(url);
    })}>Connecter CompanyCam · lecture seule</button>:<>
      <button className={btn} type="button" onClick={()=>{disconnect();setProject("");setPage(1);}}>Fermer CompanyCam</button>
      {project&&<button type="button" className={btn} onClick={()=>{setProject("");setPage(1);}}>Changer de projet</button>}
      <p>{project?"Importer une photo en privé":"Choisir le projet CompanyCam"}</p>
      {remote.isError?"Fermez puis reconnectez CompanyCam.":remote.isLoading?"…":!remote.data?.items.length?"Aucun élément importable sur cette page.":null}
      <div className="grid grid-cols-2 gap-2">{remote.data?.items.map(item=>
        <button type="button" className={btn} key={item.id} onClick={()=>{
          if(!project){setPage(1);setProject(item.id);return;}
          void run(async()=>{
            const blob=await company("image",job,{ticket:item.ticket});
            await savePhoto(job,blob,"companycam");
            setNotice("Photo CompanyCam enregistrée en privé.");
          });
        }}>{item.thumb?<><img src={item.thumb} alt="Photo CompanyCam" referrerPolicy="no-referrer"/>Importer</>:item.name}</button>)}</div>
      {page>1&&<button type="button" className={btn} onClick={()=>setPage(page-1)}>Précédent</button>}
      {remote.data?.more&&<button type="button" className={btn} onClick={()=>setPage(page+1)}>Suivant</button>}
    </>}
    <p role="status">{busy?"En cours…":notice}</p>
    {isError&&<p>Impossible de charger les photos du chantier.</p>}
    <div className="grid grid-cols-2 gap-3">{photos.map(p=><div key={p.id}>
      <Preview photo={p}/>
      {p.shared?<p>Partagée dans le passeport</p>:<label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={selected.includes(p.id)} disabled={selected.length>=30&&!selected.includes(p.id)}
          onChange={e=>select(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>
        Partager
      </label>}
    </div>)}</div>
    <button type="button" className={btn} disabled={!selected.length} onClick={()=>{
      if(!window.confirm("Ajouter "+selected.length+" photo(s) au Passeport Maison du propriétaire de ce chantier ?\n"+address+"\nJe confirme avoir le droit de les partager."))return;
      void run(async()=>{
        await rpc("share",{job,selection:selected});
        select([]);setNotice("Photos ajoutées au Passeport Maison.");
      });
    }}>Partager la sélection ({selected.length})</button>
  </fieldset>;
}
