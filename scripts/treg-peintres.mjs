// Offline bridge. Pipe reviewed Treg evidence JSON array to stdin.
// Pass each batches[] object to UNPRO add_prospects. Never sends or buys data.
import {readFileSync} from 'node:fs';
const cities = ['Laval','Montréal','Longueuil','Brossard'];
const batches=[], evidence=[], seen=new Set();
const https=s=>URL.canParse(s)&&new URL(s).protocol==='https:';
for(const r of JSON.parse(readFileSync(0,'utf8'))){
  const age=Date.now()-Date.parse(r.checked_at);
  if(!cities.includes(r.city)||r.active!==true||r.painting_verified!==true||
    r.advertiser_verified!==true||!(age>=0&&age<86400000)||
    !https(r.ad_url)||!https(r.source_url)||!r.company?.trim()) continue;
  const ad=new URL(r.ad_url);
  if(!(['www.facebook.com','facebook.com'].includes(ad.hostname)&&
    ad.pathname.startsWith('/ads/library/')&&/^\d+$/.test(ad.searchParams.get('id'))||
    ad.hostname==='adstransparency.google.com'&&ad.pathname.includes('/creative/'))) continue;
  const {company,city,email,phone,source_url,website}=r;
  const key=company.trim().toLowerCase()+'|'+city;
  if(seen.has(key)||!(email||phone||https(website))) continue;
  seen.add(key);
  if(evidence.length%25===0) batches.push({segment:'treg-peintres-qc-pilot',rows:[]});
  batches.at(-1).rows.push({company,city,email,phone,source_url,website,category:'peintre'});
  evidence.push({company,city,ad_url:r.ad_url,checked_at:r.checked_at});
}
console.log(JSON.stringify({batches,evidence},null,2));
