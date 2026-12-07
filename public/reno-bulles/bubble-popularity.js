// A halo reflects recent interest, independently of project compatibility.
function showBubblePopularity(data) {
 const counts=new Map((data.profiles||[]).map(row=>[row.slug,row.total]));
 buttons.forEach((button,index)=>{
  const count=counts.get(profileSlugs[index])||0;
  const level=count>=20?3:count>=8?2:count>=3?1:0;
  button.dataset.interest=String(level);
  button.title=level ? 'Souvent consulté · '+count+' consultations sur 7 jours' : (index===featuredCompany?'Entreprise en vedette':'');
  let badge=button.querySelector('.interest-label');
  if(!badge){badge=document.createElement('span');badge.className='interest-label';badge.textContent='Souvent consulté';button.append(badge);}
  badge.hidden=!level;
 });
}
async function recordBubbleClick(slug) {
 try {
  const response=await fetch('/api/reno-bulles/bubble-popularity',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug}),keepalive:true});
  if(response.ok)showBubblePopularity(await response.json());
 }catch{}
}
fetch('/api/reno-bulles/bubble-popularity',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(data=>{if(data)showBubblePopularity(data);}).catch(()=>{});
