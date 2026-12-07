// Reuse UNPRO authentication; receive only an explicit, minimal display snapshot.
let unproProfile=null;
let profileConnection=null;
const unproOrigin='https://unpro.ca';
function profileLink(body,label,path){const a=document.createElement('a');a.className='action';a.textContent=label;a.href=unproOrigin+path;a.target='_blank';a.rel='noopener';body.append(a);}
function profileButton(body,label,action){const b=document.createElement('button');b.type='button';b.className='action';b.textContent=label;b.onclick=action;body.append(b);return b;}
function openUnproProfile(){
 const body=dockPanel('Mon profil UNPRO',unproProfile?.name ? 'Bonjour '+unproProfile.name : 'Votre compte UNPRO, aussi dans Réno-Bulles.');
 body.classList.add('shared-profile');
 if(unproProfile){
  const heading=document.createElement('h3');heading.textContent='Pour quelle propriété?';body.append(heading);
  if(!unproProfile.properties.length){const p=document.createElement('p');p.textContent='Ajoutez votre première propriété dans UNPRO.';body.append(p);}
  for(const property of unproProfile.properties){
   const b=profileButton(body,[property.address,property.city].filter(Boolean).join(' · ')||'Ma propriété',()=>{
    home={city:property.city,propertyId:property.id};
    dockDialog.close();
    if(get('bubblePage').hidden)location.hash='bubbles';
    runClaraTurn('Je cherche un entrepreneur pour ma propriété à '+property.city+(property.property_type?' ('+property.property_type+')':'')+'.');
   });b.classList.add('property-choice');
  }
  profileButton(body,'Actualiser mon profil',connectUnproProfile);
  profileButton(body,'Masquer mon profil sur cet appareil',()=>{unproProfile=null;profileConnection=null;home=null;openUnproProfile();});
 }else profileButton(body,'Connecter mon compte UNPRO',connectUnproProfile);
 profileLink(body,'Gérer mes propriétés dans UNPRO','/dashboard/properties');
 profileLink(body,'Modifier mon profil UNPRO','/account');
 const note=document.createElement('p');note.className='profile-purpose';note.textContent='Réno-Bulles pour trouver rapidement un entrepreneur. UNPRO pour gérer vos propriétés.';body.append(note);
}
function connectUnproProfile(){
 const request=crypto.randomUUID();
 const popup=window.open(unproOrigin+'/reno-bulles/profile?source=unpro&request='+encodeURIComponent(request),'unpro-profile','popup,width=520,height=760');
 profileConnection=popup?{popup,request,expires:Date.now()+10*60*1000}:null;
 let status=get('profileConnectionStatus');
 if(!status){status=document.createElement('p');status.id='profileConnectionStatus';status.setAttribute('role','status');get('dockBody').append(status);}
 status.textContent=popup?'Connectez-vous dans la fenêtre UNPRO, puis choisissez « Afficher mon profil dans Réno-Bulles ».':'Autorisez l’ouverture de la fenêtre UNPRO dans votre navigateur, puis réessayez.';
}
window.addEventListener('message',event=>{
 const pending=profileConnection;
 if(!pending||Date.now()>pending.expires||event.origin!==unproOrigin||event.source!==pending.popup)return;
 const data=event.data;
 if(data?.type!=='unpro:profile'||data.request!==pending.request)return;
 if(typeof data.profile?.name!=='string'||!Array.isArray(data.profile?.properties))return;
 const properties=data.profile.properties.filter(p=>p&&typeof p.id==='string'&&typeof p.address==='string'&&(p.city==null||typeof p.city==='string')).map(p=>({id:p.id,address:p.address.slice(0,300),city:(p.city||'').slice(0,100),property_type:typeof p.property_type==='string'?p.property_type.slice(0,80):''}));
 unproProfile={name:data.profile.name.slice(0,120),properties};profileConnection=null;
 pending.popup.close();
 if(dockDialog.open)dockDialog.close();
 openUnproProfile();
});
