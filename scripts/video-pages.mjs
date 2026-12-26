import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const base='https://unpro.ca'
const read=p=>readFileSync(p,'utf8')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const items=[]
const seo=JSON.parse(read('scripts/video-seo.json'))
for(const slug of ['peintre-interieur-montreal','find-a-plumber-toronto']){
 const path='/reno-bulles/'+slug+'.html'
 const data=[...read('public'+path).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(x=>x['@type']==='VideoObject')
 if(!data) throw Error(path)
 items.push({...data,url:base+path})
}
function add(id,name,description,duration,date,src,poster,cta='/entrepreneurs',lang='fr',guide=null){
 const copy=Object.hasOwn(seo,id)?seo[id]:null
 if(copy){
  name=copy.title
  description=copy.description
 }
 const url=base+'/videos/'+id+'.html'
 const video={'@context':'https://schema.org','@type':'VideoObject',name,description,url,thumbnailUrl:base+poster,contentUrl:base+src,uploadDate:date,duration:'PT'+duration+'S',inLanguage:lang+'-CA',publisher:{'@type':'Organization',name:'UNPRO',url:base}}
 if(copy) video.keywords=copy.keywords
 // These clips already display open captions. Offer the timed text separately
 // so the native player never overlays the same captions twice.
 const captions='/videos/captions/'+id+'.vtt'
 const hasCaptions=existsSync('public'+captions)
 if(hasCaptions){
  const cues=read('public'+captions).trim().split(/\r?\n\r?\n/).slice(1)
  if(!cues.length) throw Error('Missing captions for '+id)
  video.transcript=cues.map(cue=>cue.split(/\r?\n/).slice(1).join(' ')).join(' ')
 }else if(guide?.release) video.transcript=guide.trans.join('\n')
 items.push(video)
 const en=lang==='en'
 const track=src.replace('.mp4','.vtt')
 writeFileSync('public/videos/'+id+'.html',`<!doctype html>
<html lang="${lang}-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} | UNPRO</title><link rel="canonical" href="${url}"><meta name="description" content="${esc(description)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${video.thumbnailUrl}"><meta property="og:title" content="${esc(name)}"><meta property="og:type" content="video.other"><meta property="og:url" content="${url}">
<link rel="stylesheet" href="/videos/watch.css"><script type="application/ld+json">${JSON.stringify(video).replaceAll('<','\\u003c')}</script></head>
<body><header><a href="/">UNPRO.CA</a><a href="/videos/catalogue.html">${en?'All videos':'Toutes les vidéos'} ↗</a></header>
<main><h1>${esc(name)}</h1><video controls playsinline preload="metadata" aria-label="${esc(name)}" poster="${poster}" src="${src}">${existsSync('public'+track)?`<track kind="captions" src="${track}" srclang="${lang}" default>`:''}<a href="${src}">MP4</a></video>
<p>${esc(guide?guide.answer:description)}</p><a class="cta" href="${cta}">${guide?esc(guide.label):cta.startsWith('/entrepreneur/')?'Voir La Boîte à Outils':en?'Explore UNPRO':'En savoir plus'} →</a>${hasCaptions?`<details><summary>${en?'Read transcript':'Lire la transcription'}</summary><p>${esc(video.transcript)}</p><a href="${captions}" download>${en?'Download captions (VTT)':'Télécharger les sous-titres (VTT)'}</a></details>`:''}${guide?`${hasCaptions?'':`<details><summary>${en?'Read transcript':'Lire la transcription'}</summary>${guide.trans.map(line=>`<p>${esc(line)}</p>`).join('')}</details>`}<h2>${en?'Related video':'À voir aussi'}</h2><a href="/videos/${guide.next.id}.html">${esc(seo[guide.next.id]?.title??guide.next.title)}</a>`:''}</main></body></html>\n`)
}
for(const l of ['FR','EN']){
 const fr=l==='FR'
 add('clara-agenda-'+l.toLowerCase(),fr?'Réserver un rendez-vous avec Clara':'Booking an appointment with Clara',fr?'Clara propose des plages horaires pour un projet de peinture à Montréal. Voyez comment choisir et confirmer le rendez-vous.':'See how Clara offers appointment times for a Montréal painting project and confirms the selected time.',18,'2026-12-20T18:02:45-05:00','/UNPRO-Agenda-'+l+'.mp4','/videos/UNPRO-Agenda-'+l+'.jpg',fr?'/prise-rendez-vous-ia-entrepreneurs.html':'/ai-appointment-setter-contractors.html',l.toLowerCase())
 add('performance-'+l.toLowerCase(),fr?'Comment fonctionne UNPRO Performance ?':'How UNPRO Performance works',fr?'Du premier échange avec Clara au dépôt, découvrez les étapes du partenariat et le fonctionnement des commissions.':'Explore contractor onboarding with Clara, agreement approval, deposits and commissions under UNPRO Performance.',26,'2026-12-23T10:29:44-05:00','/performance/'+l+'.mp4','/performance/'+l+'.jpg','/partenariat-performance'+(fr?'':'?lang=en'),l.toLowerCase())
}
for(const [id,title,desc,seconds] of [
 ['accote-accote','Quand les appels arrivent en plein chantier','Comment rester disponible pour les demandes de clients quand les travaux occupent déjà toute la journée ?',45],
 ['bons-projets','Choisir les bons projets de rénovation','Découvrez comment préciser les projets recherchés pour recevoir des demandes qui correspondent à votre entreprise.',44],
 ['competence','Le savoir-faire et la visibilité en ligne','Pourquoi les compétences d’un entrepreneur ne suffisent pas toujours pour que les propriétaires le trouvent en ligne.',33],
 ['presentation','Découvrir UNPRO en 32 secondes','Une présentation du rôle d’UNPRO dans la rencontre entre propriétaires et professionnels de la rénovation.',32]
]) add('unpro-'+id,title,desc,seconds,'2026-11-18T22:18:52Z','/videos/unpro/unpro-'+id+'.mp4','/videos/unpro/unpro-'+id+'.jpg')
add('peinture-la-boite-a-outils','Avant et après les travaux de peinture','La Boîte à Outils présente la transformation d’une pièce, du plafond avant les travaux au résultat après peinture.',21,'2026-12-03T14:23:28-05:00','/portfolio/painting/La-Boite-a-Outils-peinture.mp4','/videos/La-Boite-a-Outils-peinture.jpg','/entrepreneur/la-boite-a-outils')
for(const [id,file,title,desc,seconds] of [
 ['services-locaux','founder-video','UNPRO pour les entreprises de services','Découvrez à qui s’adresse UNPRO et comment les entreprises de services locaux peuvent présenter leur expertise.',36],
 ['audit-ia','unpro-audit-ia-final-16x9','Comprendre l’audit de visibilité IA','Découvrez comment un audit aide à repérer les informations qui manquent pour présenter votre entreprise en ligne.',20]
]){
 const asset=JSON.parse(read('src/assets/'+file+'.mp4.asset.json'))
 add(id,title,desc,seconds,asset.created_at,asset.url,'/videos/'+file+'.jpg')
}
const unique=new Set()
const guides=JSON.parse(read('scripts/guides-video.json'))
const releases=JSON.parse(read('scripts/video-releases.json'))
const ids=new Set(), hashes=new Set(), texts=new Set()
const validSlug=s=>typeof s==='string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const normalize=lines=>lines.join(' ').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
for(const g of releases){
 const media=g.media??g.id
 if(!validSlug(g.id)||!validSlug(media)||ids.has(g.id)||g.id==='catalogue'||
    ![g.title,g.label,g.answer].every(s=>typeof s==='string'&&s.trim())||
    !/^\/(?:[a-zA-Z0-9_-]+\/?)*$/.test(g.cta)||!Array.isArray(g.trans)||!g.trans.length||
    !g.trans.every(s=>typeof s==='string' && s.trim())||!Number.isInteger(g.duration)||
    g.duration<1||g.duration>28800||!Number.isFinite(Date.parse(g.date))||
    !['fr','en'].includes(g.lang??'fr')) throw Error('Invalid release '+g.id)
 ids.add(g.id)
 const path='/videos/'+media
 const hash=digest('public'+path+'.mp4')
 const transcript=normalize(g.trans)
 if(hashes.has(hash)||!transcript||texts.has(transcript)) throw Error('Duplicate video '+g.id)
 hashes.add(hash)
 texts.add(transcript)
 const next=[...releases,...guides].find(v=>v.id===g.related&&v.id!==g.id)
 if(!next) throw Error('Missing related video '+g.id)
 add(g.id,g.title,g.answer,g.duration,g.date,path+'.mp4',path+'.jpg',g.cta,g.lang??'fr',{...g,next,release:true})
}
for (const [i,g] of guides.entries()) {
 if(ids.has(g.id)) continue
 if(texts.has(normalize(g.trans))) throw Error('Duplicate transcript '+g.id)
 const path='/videos/'+g.id
 if(!existsSync('public'+path+'.mp4')) throw Error('Missing '+path)
 add(g.id,g.title,g.answer,30,'2026-12-24T19:40:00-05:00',path+'.mp4',path+'.jpg',g.cta,'fr',{...g,next:guides[[1,5,6,4,3,9,2,8,7,0][i]]})
}
const urls=new Set()
for(const v of items){
 if(urls.has(v.url)) throw Error('Duplicate page '+v.url)
 urls.add(v.url)
 const file='public'+new URL(v.contentUrl).pathname
 if(!v.transcript && existsSync(file) && hashes.has(digest(file))) throw Error('Duplicate media '+file)
}
items.sort((a,b)=>Date.parse(b.uploadDate)-Date.parse(a.uploadDate))
const nodes=items.map(v=>{
 if(unique.has(v.contentUrl)||!existsSync('public'+new URL(v.thumbnailUrl).pathname)||!Number.isFinite(Date.parse(v.uploadDate)))throw Error(v.url)
 unique.add(v.contentUrl)
 return `  <url><loc>${v.url}</loc><video:video>
    <video:thumbnail_loc>${v.thumbnailUrl}</video:thumbnail_loc>
    <video:title>${esc(v.name)}</video:title>
    <video:description>${esc(v.description)}</video:description>
    <video:content_loc>${v.contentUrl}</video:content_loc>
    <video:duration>${Number(v.duration.slice(2,-1))}</video:duration>
    <video:publication_date>${v.uploadDate}</video:publication_date>
  </video:video></url>`
})
writeFileSync('public/sitemap-videos.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${nodes.join('\n')}
</urlset>\n`)
writeFileSync('public/videos/catalogue.html',`<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vidéos de rénovation au Québec et conseils aux entrepreneurs | UNPRO</title><link rel="canonical" href="${base}/videos/catalogue.html"><meta name="description" content="Explorez les vidéos UNPRO sur la peinture, l’isolation, le choix d’un entrepreneur et la prise de rendez-vous avec Clara."><link rel="stylesheet" href="/videos/watch.css"></head><body><header><a href="/">UNPRO.CA</a></header><main><h1>Rénovation et conseils aux entrepreneurs en vidéo</h1><section>${items.map(v=>`<a lang="${v.inLanguage}" href="${v.url}"><img loading="lazy" src="${v.thumbnailUrl}" alt="">▶ ${esc(v.name)}</a>`).join('\n')}</section></main></body></html>\n`)
