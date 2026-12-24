// Adapt the existing visual app to UNPRO's server-side gateway. No provider secrets.
(()=>{const publicKey='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk';const original=window.fetch.bind(window);window.fetch=(input,init={})=>{
 const url=typeof input==='string'?new URL(input,location.href):null;
 if(!url||url.origin!==location.origin||!url.pathname.startsWith('/api/reno-bulles/'))return original(input,init);
 const headers=new Headers(init.headers);headers.set('apikey',publicKey);if(!headers.has('Authorization'))headers.set('Authorization','Bearer '+publicKey);
 return original("https://clmaqdnphbndvmmqvpff.supabase.co/functions/v1/reno-bulles-gateway"+'?route='+encodeURIComponent(url.pathname.split('/').pop())+ '&'+url.searchParams.toString(),{...init,headers});
};
// Public discovery reuses the existing RLS-protected published-page index and
// canonical profile projection. The security-invoker contractor view requires
// private base-table privileges and must not be queried by anonymous visitors.
// These are descriptive profiles, never a substitute for the authenticated matcher.
// Retrieve only the canonical public projection, never a private contractor column.
function publicLogo(value){
 if(typeof value!=='string'||!value.trim())return null;
 try{const parsed=new URL(value,location.origin);return (parsed.protocol==='https:'||parsed.origin===location.origin)&&!parsed.username&&!parsed.password?parsed.href:null;}catch{return null;}
}
window.loadRenoMatchLogo=async function(match,signal){
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(match?.slug||''))return null;
 const response=await original('https://clmaqdnphbndvmmqvpff.supabase.co/rest/v1/rpc/get_contractor_public_profile',{
  method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+publicKey,'Content-Type':'application/json'},
  body:JSON.stringify({_slug:match.slug}),signal,cache:'no-store',
 });
 if(!response.ok)return null;
 const data=await response.json(),c=data?.contractor;
 if(c?.id!==match.id||c.is_published!==true||c.is_discoverable!==true||c.public_status!=='verified_active'||data.public_page?.is_published!==true)return null;
 return publicLogo(c.logo_url);
};
window.loadRenoPublicProfiles=async function(serviceName,signal){
 const normalizeService=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const servicePattern=[/isol|insulat/,/toit|roof/,/plomb|plumb/,/peint|paint/,/thermopompe|heat|climat/,/cloture|fenc/,/abri|shelter/].find(rx=>rx.test(normalizeService(serviceName)));
 const query=new URLSearchParams({select:'id:contractor_id,slug,is_published',is_published:'eq.true',order:'published_at.desc,contractor_id.asc',limit:'100'});
 const headers=new Headers();
 // Use the same publishable client identity as the gateway adapter above.
 headers.set('apikey',publicKey);headers.set('Authorization','Bearer '+publicKey);headers.set('Content-Type','application/json');
 const read=async(path,init={})=>{
  const response=await original('https://clmaqdnphbndvmmqvpff.supabase.co/rest/v1/'+path,{...init,headers,signal,cache:'no-store'});
  if(!response.ok)throw Error('public_profiles_unavailable');
  return response.json();
 };
 const rows=await read('contractor_public_pages?'+query);
 if(!Array.isArray(rows))throw Error('public_profiles_unavailable');
 const unique=[...new Map(rows.filter(r=>r&&r.is_published===true&&typeof r.id==='string'&&typeof r.slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug)).map(r=>[r.id,r])).values()].slice(0,100);
 const results=[];
 // Bound concurrent public reads; never fetch private contractor table columns.
 for(let offset=0;offset<unique.length;offset+=4){
  if(signal?.aborted)throw Error('public_profiles_unavailable');
  const details=await Promise.all(unique.slice(offset,offset+4).map(row=>read('rpc/get_contractor_public_profile',{method:'POST',body:JSON.stringify({_slug:row.slug})})));
  for(let i=0;i<details.length;i++){
   const data=details[i],c=data?.contractor,row=unique[offset+i];
   if(!c||c.id!==row.id||c.is_published!==true||c.is_discoverable!==true||data.public_page?.is_published!==true||!['verified_active','published_pending_verification'].includes(c.public_status)||typeof c.business_name!=='string')continue;
   const profile={id:c.id,slug:row.slug,name:c.business_name,trade:c.specialty||'',publicStatus:c.public_status,logoUrl:publicLogo(c.logo_url),
    areas:Array.isArray(data.service_areas)?data.service_areas.map(a=>a.city_name).filter(a=>typeof a==='string'):[],
    services:Array.isArray(data.services)?data.services.filter(s=>s&&typeof s==='object'&&s.is_active!==false).map(s=>[s.category,s.service_name_fr,s.service_name_en].filter(Boolean).join(' ')):[]};
   // The public page index has no specialty column. Classify only after the
   // canonical RPC has revalidated publication and projected declared services.
   if(servicePattern&&!servicePattern.test(normalizeService([profile.trade,...profile.services].join(' '))))continue;
   results.push(profile);
  }
 }
 return results;
};})();

