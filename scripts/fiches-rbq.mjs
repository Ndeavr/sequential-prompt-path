import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'

const esc = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const site='https://unpro.ca'
const categories={
 '9':['Peinture','Quelles surfaces faut-il préparer et combien de couches sont prévues ?'],
 '7':['Isolation','Quelle partie du bâtiment faut-il isoler et avec quel matériau ?'],
 courtage:['Courtage immobilier','Quel secteur et quel type de transaction couvrez-vous ?'],
 ramonage:['Ramonage','Quels types de conduits et d’appareils entretenez-vous ?'],
 conduits:['Nettoyage de conduits','Le nettoyage inclut-il les grilles, le ventilateur et les retours d’air ?'],
 toiture:['Toiture','Quel revêtement convient à la pente du toit ?'],
 pavage:['Pavage','Quelle préparation de la fondation est comprise ?'],
 paysage:['Aménagement paysager','Quelles étapes du chantier sont incluses ?']
}
export function generate(root,out){
 const keys=new Set(),links=[]
 const put=(file,body)=>writeFileSync(join(out,file),body)
 mkdirSync(join(out,'fiches'),{recursive:true})
 put('fiches/apercu.js',`document.getElementById('preview').addEventListener('click',function(){try{sessionStorage.setItem('unpro_scan_ia_preview_draft',this.dataset.profile)}catch{}})`)
 for(const batch of JSON.parse(readFileSync(join(root,'scripts/fiches-publications.json'),'utf8'))){
 const {date,rows}=batch
 if(!/^20\d\d-\d\d-\d\d$/.test(date))throw Error('Date invalide')
 for(const [id,name,city,region,issued,key,codes,external] of rows){
 const rbq=!external
 if(!categories[key]||!name||!city||!region||!Array.isArray(codes)||!madeValid())throw Error('Fiche invalide '+id)
 function madeValid(){return rbq?/^\d{4}-\d{4}-\d{2}$/.test(id)&&codes.every(c=>/^\d+(\.\d+)*$/.test(c))&&(!['7','9'].includes(key)||codes.includes(key)): /^(courtage|ramonage|conduits)-[a-z0-9-]+$/.test(id)&&id.startsWith(key+'-')&&/^https:\/\//.test(external)}
 for(const value of [id,name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')]){
 if(keys.has(value))throw Error('Doublon '+value)
 keys.add(value)}
 const [trade,question]=categories[key]
 const path='/fiches/'+id+'.html',url=site+path
 const source=rbq?'https://www.donneesquebec.ca/recherche/dataset/licencesactives':external
 const north=['Repentigny','Mirabel','Boisbriand','Blainville','Terrebonne','Saint-Eustache','Saint-Jérôme','Mascouche',"L'Assomption"]
 const south=['Longueuil','Brossard','Boucherville','Varennes','Saint-Lambert','Saint-Bruno-de-Montarville']
 const area=north.includes(city)?'sur la Rive-Nord':south.includes(city)?'sur la Rive-Sud':'à '+city
 const service={'9':'peintre','7':'isolation',paysage:'paysagiste',toiture:'couvreur'}[key]
 const pro={'9':'un peintre','7':'un spécialiste en isolation',paysage:'un paysagiste',toiture:'un couvreur'}[key]
 const owner=service?`<section class="owner"><h2>Cherchez-vous ${pro} ${esc(area)} ?</h2>
 <p>Clara vous aide à trouver un professionnel pour votre projet, parmi les entreprises validées sur UNPRO.</p>
 <form action="/conversation" method="get">
 <input type="hidden" name="ab" value="clara"><input type="hidden" name="start" value="chat"><input type="hidden" name="lang" value="fr"><input type="hidden" name="service" value="${service}">
 <input type="hidden" name="source" value="fiche_entreprise">
 <label for="city">Ville de votre projet · modifiable</label>
 <input id="city" autocomplete="address-level2" name="ville" value="${esc(city)}" maxlength="50" pattern="[\\p{L}][\\p{L} .’'\\-]{1,49}" title="Indiquez une municipalité, sans code postal." required>
 <button type="submit">Discutez avec Clara →</button></form></section>`:''
 const title=name+' à '+city+' | '+(rbq?'Licence RBQ '+id:trade)+' | UNPRO'
 const desc=rbq?name+' figure au registre des licences actives du '+date+' sous le numéro '+id+'. Municipalité inscrite : '+city+'.':name+' · '+trade+' · '+city+'. Source consultée le '+date+'.'
 const faq=[[rbq?'Quel est le numéro de licence de '+name+' ?':'Où se situe '+name+' ?',desc],['Cette fiche est-elle une recommandation de Clara ?','Non. Il s’agit d’un aperçu documentaire. Les disponibilités, les services et le territoire restent à confirmer.']]
 const schema={'@context':'https://schema.org','@type':'FAQPage',url,name:title,description:desc,dateModified:date,citation:source,mainEntity:faq.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}
 const draft={name,city,rbq:rbq?id:'',specialties:[],territory:[],projects:'',source:rbq?'rbq_registry':'manual',sourceDate:date,provenance:{name:'public',city:'public',...(rbq?{rbq:'public'}:{})}}
 put('fiches/'+id+'.json',JSON.stringify(draft))
 put(path.slice(1),`<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="canonical" href="${url}"><meta name="description" content="${esc(desc)}"><script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script><link rel="stylesheet" href="/fiches/style.css"></head>
<body><main><nav><a href="/">UNPRO<span>.CA</span></a><small>FICHE ENTREPRISE</small></nav>
<article><aside>Cette fiche n’a pas encore été validée par l’entreprise sur UNPRO.</aside><section><small>${esc(region)} · ${esc(city)}</small><h1>${esc(name)}</h1>
${rbq?`<b>Licence RBQ ${id}</b><p>Délivrée le ${esc(issued)} · Active au ${date}</p>`:''}</section>
${owner}
<section>${rbq?`<p>Sous-catégories inscrites<br><strong>${codes.join(' · ')}</strong></p>`:''}
<h2>${trade} · à confirmer</h2><p>Question à poser à l’entreprise</p><blockquote>${question}</blockquote>
<p>La municipalité indiquée ne détermine pas le territoire desservi.</p></section>
<section><h2>Vous représentez cette entreprise ?</h2><p>Complétez votre aperçu gratuit et voyez comment Clara présenterait vos services.</p>
<a id="preview" data-profile="${esc(JSON.stringify(draft))}" href="/scan-ia?lang=fr#fiche=${id}">Valider ma fiche avec Clara →</a>
<p>Activation facultative · 350 $ CA + taxes en un paiement pour le profil et 12 mois de présence IA sur UNPRO. Aucun rendez-vous inclus.</p></section></article>
${faq.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')}
<footer><a href="${esc(source)}">${rbq?'RBQ · Données Québec':'Source professionnelle'}</a> · ${date} ${rbq?'· Extrait adapté sous <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>':''}<br><a href="/contact">Demander une correction ou un retrait</a></footer>
</main><script src="/fiches/apercu.js"></script></body></html>`)
 links.push('<url><loc>'+url+'</loc><lastmod>'+date+'</lastmod></url>')
 }}
 if(!links.length||links.length>50000)throw Error('Volume sitemap invalide')
 put('sitemap-fiches.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+links.join('\n')+'</urlset>')
 const index=readFileSync(join(out,'sitemap.xml'),'utf8')
 if(!index.includes('</sitemapindex>'))throw Error('Index absent')
 if(!index.includes('/sitemap-fiches.xml'))put('sitemap.xml',index.replace('</sitemapindex>','<sitemap><loc>'+site+'/sitemap-fiches.xml</loc></sitemap>\n</sitemapindex>'))
}
