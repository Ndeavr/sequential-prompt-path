
const trades = [
 ['Isolation','#c5e88b','#475d2e','◈'],
 ['Toiture','#A9BCDF','#101C30','⌂'],
 ['Plomberie','#83d3ed','#2c5362','◉'],
 ['Peinture','#e4a7df','#5c3b5d','✦'],
 ['Thermopompe','#b8b0f9','#484269','✳'],
 ['Clôtures','#F5F8FF','#101C30','▥'],
 ['Abris d’auto','#9bdce7','#234d57','⌂']
];
const cities = ['Laval','Montréal','Terrebonne','Longueuil'];
const companies = [
 ['Isolation Solution Royal',0,0,1800,6500,6],['Nord Toits',1,0,5500,22000,27],
 ['Aqua Local',2,0,300,4000,3],['Les Tons Justes',3,0,1000,8500,12],
 ['Air Rang Nord',4,0,3400,11000,19],['Ligne de Cour',5,0,2800,12000,36],
 ['Combles Urbains',0,1,2500,9000,15],['Toits du Canal',1,1,7000,26000,30],
 ['Plomberie Carré',2,1,200,5000,4],['Atelier Teinte',3,1,1500,12000,8],
 ['Climat Bloc',4,1,3800,14000,24],['Cour & Poteaux',5,1,1700,6400,18],
 ['Nord Isolant',0,2,1300,4500,5],['Couverture Horizon',1,2,6500,24000,22],
 ['Eau de Rive',2,2,350,2500,7],['Peinture Boréale',3,2,900,5800,25],
 ['Vent des Pins',4,2,4000,14000,28],['Clôtures du Rang',5,2,2200,9000,12],
 ['Combles du Sud',0,3,2100,7400,16],['Altitude Toiture',1,3,4800,18000,32],
 ['Plomberie Escale',2,3,450,6200,5],['Peinture Tandem',3,3,2000,9000,14],
 ['Climat Courant',4,3,4100,15500,30],['Contour Sud',5,3,3200,16000,24],
 ['Abris Express',6,2,95,150,6]
];
const get = id => document.getElementById(id);
const [map, filters, service, city, budget, delay, empty] =
 ['map','filters','service','city','budget','delay','empty'].map(get);
const money = new Intl.NumberFormat('fr-CA',{style:'currency',currency:'CAD',maximumFractionDigits:0});
const compatibilityLevels = [
 {minimum:85,tone:'#9ee7a8',fill:'#285d3a',label:'Forte · 85–100'},
 {minimum:70,tone:'#8bd8f5',fill:'#23536a',label:'Bonne · 70–84'},
 {minimum:0,tone:'#A9BCDF',fill:'#101C30',label:'Modérée · moins de 70'}
];
const neutral = {tone:'#bac5be',fill:'#35463e',label:'À préciser'};
trades.forEach(([name],index) => service.add(new Option(name,index)));
[...compatibilityLevels,neutral].forEach(({tone,label}) => {
 const item = document.createElement('span');
 item.style.setProperty('--tone',tone);
 item.textContent = label;
 get('legend').append(item);
});
cities.forEach((name,index) => city.add(new Option(name,index)));
const catRestriction = new Set([6,12]);
let matchCount = 0;
let catAnswer = null;
let showPop = false;
const featuredCompany = companies.findIndex(([name]) => name === 'Isolation Solution Royal');
const contractorLogos = new Map([['Isolation Solution Royal','/reno-bulles/isr-embleme.webp']]);
function contractorLogo(name) {
 const image = document.createElement('img');
 image.src = contractorLogos.get(name);
 image.alt = '';
 image.className = 'contractor-logo';
 return image;
}

const buttons = companies.map(([name,trade,area,low,high,days],index) => {
 const [label,,,icon] = trades[trade];
 const button = document.createElement('button');
 button.type = 'button';
 button.className = 'bubble';
 button.innerHTML = '<i aria-hidden="true">'+icon+'</i><b>'+name+'</b><span class="compatibility" hidden></span>';
 if (contractorLogos.has(name)) {
  const logo = contractorLogo(name);
  const fallback = button.querySelector('b');
  button.classList.add('with-contractor-logo');
  fallback.hidden = true;
  logo.addEventListener('error',() => {
   logo.remove();
   fallback.hidden = false;
   button.classList.remove('with-contractor-logo');
  },{once:true});
  button.prepend(logo);
 }
 const indicator = button.querySelector('.compatibility');
 button.compatibilityIndicator = indicator;
 button.addEventListener('click', () => chooseBubble(index));
 map.append(button);
 return button;
});
const distance = [[0,19,25,38],[19,0,32,12],[25,32,0,42],[38,12,42,0]];
const reached = [[0,1,2],[1,0,3],[2,0,1],[3,1]];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motions = new Map();
const featured = featuredCompany;
let activeAd = null;
let playedAd = null;
const creativeDemo = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAjRbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAE4gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAB/x0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAE4gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAPAAAADwAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAABOIAAAEAAABAAAAAAd0bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAwAAAA8ABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAAHH21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAABt9zdGJsAAAAv3N0c2QAAAAAAAAAAQAAAK9hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAPAA8ABIAAAASAAAAAAAAAABFUxhdmM2MS4xOS4xMDEgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANWF2Y0MBZAAM/+EAGGdkAAys2UPH7ARAAAADAEAAAAwDxQplgAEABmjr48siwP34+AAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAp0QAAAAAAAAAYc3R0cwAAAAAAAAABAAAAeAAAAgAAAAAUc3RzcwAAAAAAAAABAAAAAQAAA8hjdHRzAAAAAAAAAHcAAAACAAAEAAAAAAEAAAYAAAAAAQAAAgAAAAABAAAGAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAABgAAAAABAAACAAAAAAEAAAYAAAAAAQAAAgAAAAABAAAGAAAAAAEAAAIAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAB4AAAAAQAAAfRzdHN6AAAAAAAAAAAAAAB4AAAC7QAACIwAAAOQAAAADQAAAc8AAAANAAAA7gAAABIAAAAQAAAADQAAACcAAAASAAAAEAAAAA0AAAAWAAAADwAAAA0AAAANAAAAFgAAAA8AAAANAAAADQAAABYAAAAPAAAADQAAAA0AAAAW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';
function stopFeaturedAd() {
 if (!activeAd) return;
 const video = activeAd;
 activeAd = null;
 video.pause();
 video.remove();
}
const adObserver = new IntersectionObserver(entries => {
 for (const entry of entries) {
  const button = entry.target;
  if (button !== buttons[featured]) continue;
  if (entry.intersectionRatio < .6) {
   stopFeaturedAd();
   continue;
  }
  if (paused || reduced.matches || button.inert || playedAd === featured || activeAd) continue;
  const video = document.createElement('video');
  video.className = 'bubble-ad';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden','true');
  video.src = creativeDemo;
  video.addEventListener('ended',stopFeaturedAd,{once:true});
  activeAd = video;
  playedAd = featured;
  button.append(video);
  video.play().catch(() => { if (activeAd === video) stopFeaturedAd(); });
 }
},{threshold:.6});
function observeFeaturedAd() {
 adObserver.disconnect();
 const button = buttons[featured];
 if (!button || button.inert || paused || reduced.matches || document.hidden) {
  stopFeaturedAd();
  return;
 }
 adObserver.observe(button);
}
function markFeatured() {
 const button = buttons[featured];
 button.classList.add('featured');
 button.title = 'Entreprise en vedette';
}
const drift = [];
let paused = false;
let frame = null;
get('pauseMotion').onclick = () => {
 paused = !paused;
 get('pauseMotion').textContent = paused ? 'Reprendre le mouvement' : 'Mettre en pause';
 syncMotion();
};
function syncMotion() {
 get('pauseMotion').hidden = reduced.matches;
 observeFeaturedAd();
 if (paused || reduced.matches || document.hidden) {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  lastMotionTime = null;
 } else if (frame === null) {
  frame = requestAnimationFrame(animateMap);
 }
}
let lastMotionTime = null;
function animateMap(time) {
 const elapsed = lastMotionTime === null ? 16.67 : Math.min(32,Math.max(0,time-lastMotionTime));
 lastMotionTime = time;
 const blend = 1-Math.exp(-elapsed/700);
 const pointer = document.activeElement;
 for (const item of drift) {
  if (pointer === item.button || item.button.matches(':hover')) continue;
  const phase = item.index * 2.39;
  item.x += (Math.sin(time / 2600 + phase) * item.range - item.x) * blend;
  item.y += (Math.cos(time / 3200 + phase) * item.range - item.y) * blend;
  item.button.style.translate = item.x + 'px ' + item.y + 'px';
  item.lastX = item.x;
  item.lastY = item.y;
 }
 frame = requestAnimationFrame(animateMap);
}
// Allocate safe motion envelopes once per layout, including the stationary pro entry.
function limitDrift(width,height,obstacle) {
 for (const item of drift) {
  let clearance = Math.max(0,Math.min(item.cx-item.radius-3,width-item.cx-item.radius-3,
   item.cy-item.radius-3,height-item.cy-item.radius-3));
  for (const other of obstacle ? [...drift,obstacle] : drift) {
   if (other === item) continue;
   clearance = Math.min(clearance,Math.max(0,(Math.hypot(item.cx-other.cx,item.cy-other.cy)-item.radius-other.radius-6)/2));
  }
  item.range = Math.min(7,clearance/Math.SQRT2);
 }
}
reduced.addEventListener('change',syncMotion);
document.addEventListener('visibilitychange',syncMotion);
function compatibility(base,low,high,days,area,min,max) {
 const factors = [];
 if (area !== null) factors.push([55,1 - .65 * distance[area][base] / 48]);
 if (service.value !== '') factors.push([20,1]);
 if (budget.value) {
  const overlap = max === 9999999 ? 1 : Math.max(0,Math.min(high,max) - Math.max(low,min) + 1) / (max - min + 1);
  factors.push([15,.55 + .45 * overlap]);
 }
 if (delay.value) factors.push([10,1 - .45 * days / +delay.value]);
 if (catAnswer === 'yes' || catAnswer === 'no') factors.push([10,1]);
 if (!factors.length) return null;
 const totalWeight = factors.reduce((total,[weight]) => total + weight,0);
 return Math.round(100 * factors.reduce((total,[weight,value]) => total + weight * value,0) / totalWeight);
}
let homeownerSearch = false;
function render() {
 const [min,max] = budget.value.split(',').map(Number);
 const area = city.value === '' ? null : Number(city.value);
 const visible = companies.map(([,trade,base,low,high,days],index) => {
  return {index,score:null,
   matches:index===0 && !/mur|sous.sol|plancher|urethane|cellulose|giclee|flat|wall|basement/i.test(window.renoProjectConstraints||'') &&(service.value === '' || trade === +service.value) &&
   (area === null || reached[base].includes(area)) &&
   true};
 }).filter(item => item.matches).sort((a,b) => b.score - a.score);
 const canAskAboutCats = visible.length >= 2 && visible.length <= 3 &&
  visible.some(item => catRestriction.has(item.index)) &&
  visible.some(item => !catRestriction.has(item.index));
 if (catAnswer === 'yes') {
  for (let i = visible.length - 1; i >= 0; i--) {
   if (catRestriction.has(visible[i].index)) visible.splice(i,1);
  }
 }
 const showProEntry = !homeownerSearch;
 const entry = get('proEntry');
 entry.hidden = !showProEntry;
 const count = visible.length + Number(showProEntry);
 matchCount = visible.length;
 const first = visible[0];
 const leader = homeownerSearch && step >= 2 && first?.score != null &&
  (visible.length === 1 || first.score > visible[1].score) ? first.index : -1;
 empty.hidden = visible.length !== 0;
 const width = map.clientWidth;
 const columns = Math.max(1, Math.min(count, Math.floor(width / (width < 600 ? 108 : 139))));
 const cell = Math.min(156, width / columns);
 const rows = Math.ceil(count / columns);
 const height = Math.max(310,rows * cell + 26);
 map.style.height = height + 'px';
 const slots = Array.from({length:count},(_, slot) => {
  const row = Math.floor(slot / columns);
  const col = slot % columns;
  const rowSize = Math.min(columns,count - row * columns);
  return {x:(width - rowSize * cell) / 2 + (col + .5) * cell, y:(height - rows * cell) / 2 + (row + .5) * cell + (col % 2 ? 5 : -5)};
 }).sort((a,b) => Math.hypot(a.x - width / 2,a.y - height / 2) - Math.hypot(b.x - width / 2,b.y - height / 2));
 drift.length = 0;
 if (showProEntry) {
  const {x,y} = slots[0];
  const size = cell * .89;
  entry.style.width = entry.style.height = size + 'px';
  entry.style.left = x - size / 2 + 'px';
  entry.style.top = y - size / 2 + 'px';
 }
 buttons.forEach((button,index) => {
  const match = visible.findIndex(item => item.index === index);
  const slot = match < 0 ? -1 : match + Number(showProEntry);
  const wasVisible = button.getAttribute('aria-hidden') === 'false';
  button.setAttribute('aria-hidden',slot < 0);
  button.inert = slot < 0;
  button.classList.toggle('bubble-leader',index === leader);
  if (slot < 0) {
   if (showPop && wasVisible && catRestriction.has(index) && !reduced.matches) {
    motions.get(button)?.cancel();
    motions.set(button,button.animate([
     {opacity:1,transform:'scale(1)'},
     {opacity:1,transform:'scale(1.17)',offset:.3},
     {opacity:0,transform:'scale(.2)'}
    ],{duration:430,easing:'ease-out'}));
   }
   return;
  }
  const old = button.getBoundingClientRect();
  button.style.translate = '0px 0px';
  motions.get(button)?.cancel();
  const score = window.bubbleView==='home' ? null : visible[match].score;
  const colors = score === null ? neutral : compatibilityLevels.find(level => score >= level.minimum);
  button.style.setProperty('--tone',colors.tone);
  button.style.setProperty('--fill',colors.fill);
  button.dataset.scored = score !== null;
  button.dataset.compatibility = score ?? '';
  button.compatibilityIndicator.hidden = score === null;
  button.compatibilityIndicator.textContent = score ?? '';
  button.setAttribute('aria-label',companies[index][0]);
  const diameter = Math.max(72,cell * (score === null ? .78 : .53 + score / 230));
  button.style.width = button.style.height = diameter + 'px';
  button.style.left = slots[slot].x - diameter / 2 + 'px';
  button.style.top = slots[slot].y - diameter / 2 + 'px';
  drift.push({button,index,cx:slots[slot].x,cy:slots[slot].y,radius:diameter / 2,
   range:count === 1 ? 11 : Math.min(40,cell * .29),x:0,y:0,lastX:0,lastY:0});
  if (wasVisible && old.width && !reduced.matches) {
   const next = button.getBoundingClientRect();
   motions.set(button,button.animate([
    {transform:'translate('+(old.left-next.left)+'px,'+(old.top-next.top)+'px) scale('+(old.width/next.width)+')',transformOrigin:'top left'},
    {transform:'translate(0,0) scale(1)',transformOrigin:'top left'}
   ],{duration:670,easing:'cubic-bezier(.2,.75,.25,1)'}));
  }
 });
 limitDrift(width,height,showProEntry ? {cx:slots[0].x,cy:slots[0].y,radius:cell*.89/2} : null);
 observeFeaturedAd();
 return canAskAboutCats;
}
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const residenceKey = 'unpro-bubbles-demo-residence';
const homeKey = 'unpro-bubbles-demo-home';
const budgetOptions = Array.from(budget.options).slice(1).map(option => [option.text,option.value]);
const stepFields = [city,service,budget,delay];
const findOption = (value,options) => options.find(([label]) => normalize(value).includes(normalize(label)))?.[1];
let home = null;
try {
 const saved = JSON.parse(localStorage.getItem(homeKey));
 const cityName = saved?.city ?? localStorage.getItem(residenceKey);
 if (cities.includes(cityName)) {
  home = {city:cityName,cat:['yes','no'].includes(saved?.cat) ? saved.cat : null};
 }
} catch {}
function showHome() {
 get('homeCard').hidden = home === null;
 if (!home) return;
 const pet = home.cat === 'yes' ? 'Chat présent' : home.cat === 'no' ? 'Aucun chat indiqué' : 'Présence d’un chat à préciser';
 get('homeSummary').textContent = home.city + ' · ' + pet;
}
let step = -2;
let useHome = false;
showHome();
let spoken = false;
const questions = [
 ['Dans quelle ville se trouve votre projet?',cities.map((name,index) => [name,String(index)])],
 ['Qu’est-ce que vous aimeriez faire chez vous?', ['Isoler','Réparer ou refaire mon toit','Faire des travaux de plomberie','Faire des travaux de peinture','Installer une thermopompe','Installer une clôture','Installer un abri d’auto'].map((action,index) => [action,String(index)])],
 ['Vous avez une idée du budget pour ces travaux?', [...budgetOptions,['À déterminer','']]],
 ['Et idéalement, vous aimeriez commencer quand?', [['Cette semaine','7'],['Dans les 30 jours','30'],['Flexible','']]],
 ['Petite question avant de choisir : est-ce qu’il y aura un chat à la maison pendant les travaux?', [['Oui, un chat','yes'],['Non','no'],['Je préfère passer','skip']]],
 ['Voici les pros qui cadrent le mieux avec ce que vous m’avez dit. Touchez une bulle pour voir sa fiche.',[]]
];
const workOrder = ['0','4','2','6','1','3','5'];
const popularChoiceCount = 4;
let expandWorkChoices = false;
let searchId = crypto.randomUUID();
let selectedPopularZone = null;
let popularRows = [];
function popularWorkForZone() {
 const zone = city.value !== '' ? city.value : home ? String(cities.indexOf(home.city)) : '';
 if (zone === selectedPopularZone) return;
 selectedPopularZone = zone;
 popularRows = [];
 if (zone === '') return;
 fetch('/api/reno-bulles/popular-work?zone='+encodeURIComponent(zone))
  .then(response => response.ok ? response.json() : [])
  .then(rows => {
   if (selectedPopularZone !== zone || !Array.isArray(rows)) return;
   popularRows = rows;
   if (step === 1 || step === -2) ask('',false);
  }).catch(() => {});
}
function recordWork() {
 if (city.value === '' || service.value === '' || !homeownerSearch) return;
 fetch('/api/reno-bulles/popular-work',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({zone:city.value,service:service.value,searchId})
 }).catch(() => {});
}
function orderWorkChoices(choices,rows) {
 const counts = new Map(rows.map(({id,total}) => [id,total]));
 return [...choices].sort((a,b) => (counts.get(b[1]) ?? 0) - (counts.get(a[1]) ?? 0) ||
  workOrder.indexOf(a[1]) - workOrder.indexOf(b[1]));
}
const questionHistory = [];

let projectContext = {};
let answerTrail = [];
let selectingAnswer = false;
let selectionTimer = null;
let selectionAudio = null;
let choiceSound = true;
try { choiceSound = localStorage.getItem('unpro-choice-sound') !== 'off'; } catch {}
function updateSoundControl() {
 get('choiceSound').textContent = choiceSound ? 'Son activé' : 'Son coupé';
 get('choiceSound').setAttribute('aria-pressed',String(choiceSound));
}
get('choiceSound').onclick = () => {
 choiceSound = !choiceSound; updateSoundControl();
 try { localStorage.setItem('unpro-choice-sound',choiceSound ? 'on' : 'off'); } catch {}
};
updateSoundControl();
get('explainClara').onclick = () => window.location.assign(claraHandoffUrl());
function selectionTone() {
 if (!choiceSound || window.claraVoicePaused) return;
 try {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  selectionAudio ||= new Audio();
  selectionAudio.resume().then(() => {
   const t=selectionAudio.currentTime, osc=selectionAudio.createOscillator(), gain=selectionAudio.createGain();
   osc.type='sine'; osc.frequency.setValueAtTime(880,t);
   gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(.09,t+.012); gain.gain.exponentialRampToValueAtTime(.0001,t+.3);
   osc.connect(gain);gain.connect(selectionAudio.destination);osc.start(t);osc.stop(t+.32);
   osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }).catch(()=>{});
 } catch {}
}
function cancelSelection() {
 clearTimeout(selectionTimer); selectingAnswer=false;
 get('answers').classList.remove('is-selecting');get('answers').removeAttribute('aria-busy');
}
function chooseAnswer(button,value) {
 if (selectingAnswer) return;
 if(currentRecognition){const previous=currentRecognition;currentRecognition=null;try{previous.abort();}catch{}}
 if(recording){recording.discard=true;recording.stop();}
 stopClaraSpeech();
 selectingAnswer=true; selectionTone();
 const container=get('answers'), a=button.getBoundingClientRect(), b=container.getBoundingClientRect();
 button.style.setProperty('--gather-x',(b.left+b.width/2-a.left-a.width/2)+'px');
 button.style.setProperty('--gather-y',(b.top+b.height/2-a.top-a.height/2)+'px');
 button.classList.add('is-chosen');container.classList.add('is-selecting');container.setAttribute('aria-busy','true');
 container.querySelectorAll('button').forEach(el=>el.disabled=true);
 const label=button.textContent;
 selectionTimer=setTimeout(()=>{cancelSelection();applyAnswer(value,label);get('question').setAttribute('tabindex','-1');get('question').focus({preventScroll:true});},reduced.matches ? 0 : 420);
}
const detailQuestions = {
 insulationSurface:['Quelle partie voulez-vous isoler?', [['L’entretoit','attic'],['Les murs','walls'],['Le sous-sol','basement'],['Autre / je ne sais pas','unknown']]],
 insulationProblem:['Quel problème rencontrez-vous surtout?', [['Des pièces froides','cold'],['De l’humidité','humidity'],['Des glaçons au toit','ice'],['Améliorer l’isolation','upgrade']]],
 insulationMaterial:['Avez-vous une préférence de matériau?', [['Laine de verre','fiberglass'],['Cellulose','cellulose'],['Aucune préférence','any'],['Je veux être conseillé','advice']]],
 insulationWallMaterial:['Avez-vous une préférence de matériau?', [['Laine minérale','mineral'],['Uréthane giclé','foam'],['Aucune préférence','any'],['Je veux être conseillé','advice']]],
 floor:['Où ressentez-vous surtout le froid?', [['Dernier étage','top'],['Rez-de-chaussée','ground'],['Partout','all'],['Je ne sais pas','unknown']]],
 inspection:['L’isolation de votre entretoit a-t-elle déjà été vérifiée?', [['Jamais','never'],['Il y a longtemps','old'],['Récemment','recent'],['Je ne sais pas','unknown']]],
 coldNeed:['Qu’aimeriez-vous faire en premier?', [['Faire évaluer le problème','evaluate'],['Améliorer l’isolation','insulate'],['Je veux être conseillé','advice']]],
 '0':['Qu’aimeriez-vous améliorer dans votre entretoit?', [['Le confort','comfort'],['L’isolation existante','insulation'],['Un problème d’humidité','humidity'],['Je veux être conseillé','advice']]],
 '1':['Que se passe-t-il avec votre toiture?', [['Une fuite','leak'],['Elle est vieillissante','age'],['Des glaçons au toit','ice'],['Je veux une inspection','inspect']]],
 '2':['Quel est votre besoin en plomberie?', [['Une fuite','leak'],['Un drain bouché','drain'],['Un remplacement','replace'],['Un projet de rénovation','renovate']]],
 '3':['Où voulez-vous faire peindre?', [['À l’intérieur','inside'],['À l’extérieur','outside'],['Les deux','both']]],
 '4':['Quel est votre besoin pour la thermopompe?', [['Une installation','install'],['Un remplacement','replace'],['Une réparation','repair'],['De l’entretien','care']]],
 '5':['Quel projet de clôture avez-vous en tête?', [['Une nouvelle clôture','new'],['Une réparation','repair'],['Un remplacement','replace']]],
 '6':['Quel type d’abri faut-il installer?', [['Un abri simple','single'],['Un abri double','double'],['Je ne sais pas','unknown']]]
};
function pendingDetail() {
 if (step !== 2) return null;
 if (service.value === '0') {
  if (!projectContext.insulationSurface) return 'insulationSurface';
  if (!projectContext.insulationProblem) return 'insulationProblem';
  if (!projectContext.insulationMaterial && !projectContext.insulationWallMaterial)
   return projectContext.insulationSurface === 'attic' ? 'insulationMaterial' : 'insulationWallMaterial';
  return null;
 }
 const key=service.value;
 return detailQuestions[key] && !projectContext['detail'+key] ? key : null;
}
function skipUnnecessaryQuestions() {
 // An inspection request does not establish a renovation budget or work date.
 if (service.value === '1' && projectContext.detail1 === 'inspect' && city.value !== '' && (step === 2 || step === 3)) {
  budget.value = ''; delay.value = ''; step = 5;
 }
}
function needsClaraHandoff() {
 const unsupportedIsolation = service.value === '0' && step === 5 && (projectContext.insulationSurface !== 'attic' || projectContext.insulationMaterial === 'cellulose' || projectContext.insulationWallMaterial);
 // Continue essential qualification regardless of answer count; hand over only
 // when the existing matcher cannot represent this insulation requirement.
 return Boolean(unsupportedIsolation);
}
function claraHandoffUrl() {
 const summary = 'Je poursuis mon projet depuis Réno-Bulles. Mes réponses déclarées : '+answerTrail.join(' ; ')+'. '+
 'Clara, reprends ces réponses sans les redemander. Utilise le projet déjà décrit pour rechercher le professionnel adapté. Ne demande des précisions que si une information essentielle manque. Une préférence de matériau n’est pas une recommandation technique.';
 const url=new URL('https://unpro.ca/conversation');url.searchParams.set('q',summary);return url.href;
}
function showClaraHandoff() {
 get('question').textContent='Votre demande est précisée. Ce type de projet demande un spécialiste qui reste à trouver.';
 get('popularQueries').hidden=true;get('projectProgress').hidden=true;
 const link=document.createElement('a');link.href=claraHandoffUrl();link.className='clara-handoff';
 link.textContent='Continuer avec mes réponses';
 const text=document.createElement('p');text.className='handoff-note';
 text.textContent='Clara reprend les renseignements déjà donnés. Vous n’avez pas à tout réexpliquer.';
 get('answers').replaceChildren(link,text);
}
function currentQuestion() {
 const detail=pendingDetail();
 return detail ? detailQuestions[detail] : questions[step];
}
function renderTrail() {
 get('answerTrail').replaceChildren(...answerTrail.map((label,index)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.title='Modifier cette réponse';
  b.onclick=()=>restoreAnswer(index);return b;
 }));
}
function restoreAnswer(index) {
 if (currentRecognition) return;
 const previous=questionHistory[index];if(!previous)return;
 cancelSelection();questionHistory.splice(index);
 ({step,homeownerSearch,useHome,catAnswer}=previous);
 projectContext={...previous.projectContext};answerTrail=[...previous.answerTrail];
 stepFields.forEach((field,i)=>field.value=previous.values[i]);
 get('answer').value='';get('feedback').textContent='';get('transcript').hidden=true;
 render();ask();
}

function ask(opening = "",readAloud = true) {
 if (selectingAnswer) return;
 skipUnnecessaryQuestions();
 renderTrail();
 const revealingResults = map.hidden && step === 5 && !needsClaraHandoff();
 map.hidden = step !== 5 || needsClaraHandoff();
 if (revealingResults) render();
 get('legend').hidden = map.hidden;
 if (step !== 1 && step !== -2) expandWorkChoices = false;
 get('previousQuestion').disabled = questionHistory.length === 0;
 if (needsClaraHandoff()) {showClaraHandoff();return;}
 const progress = get('projectProgress');
 progress.value = Math.max(0,Math.min(step,4));
 progress.textContent = progress.value + ' sur 4';
 progress.hidden = step >= 5;
 const [prompt,choices] = step === -2
  ? ['Qu’est-ce qu’on règle chez vous?',[]]
  : step === -1
  ? ['C’est pour votre résidence à ' + home.city + ', c’est ça?', [['Oui','yes'],['Autre adresse','no']]]
  : currentQuestion();
 let question = prompt;
 if (step === 5 && matchCount === 0) question = 'On peut élargir un peu la recherche. Vous pouvez revenir à la question précédente pour changer un critère.';
 if (step === 5 && matchCount === 1) question = 'Ce pro ressort avec vos critères. Touchez sa bulle pour découvrir sa fiche.';
 if (opening) question = opening + ' ' + question;
 get('question').textContent = question;
 const starting = step === -2;
 const workStage = starting || step === 1;
 if (workStage) popularWorkForZone();
 const label = get('popularQueries');
 label.hidden = !workStage;
 label.textContent = popularRows.length >= popularChoiceCount
  ? 'Requêtes populaires à ' + cities[Number(selectedPopularZone)] + ' · 7 derniers jours'
  : 'Suggestions de recherche';
 const ordered = starting && !expandWorkChoices ? [['Isoler','Isoler'],['Chambres froides','Chambres froides'],['Une fuite de plomberie','Une fuite de plomberie'],['Refaire mon toit','Refaire mon toit']] : workStage ? orderWorkChoices(starting ? questions[1][1] : choices,popularRows) : choices;
 const shown = workStage && !expandWorkChoices ? ordered.slice(0,popularChoiceCount) : ordered;
 const answerButtons = shown.map(([label,value],index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className='answer-orb';button.style.setProperty('--i',index);
  button.dataset.answerValue=String(starting ? label : value);
  button.onclick = () => chooseAnswer(button,starting ? label : value);
  return button;
 });
 if (shown.length < ordered.length || (starting && !expandWorkChoices)) {
  const expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'more-answers';
  expand.textContent = 'Tous les travaux';
  expand.onclick = () => {
   expandWorkChoices = true;
   ask(opening,false);
   get('answers').children[shown.length]?.focus();
  };
  answerButtons.push(expand);
 }
 get('answers').replaceChildren(...answerButtons);
 if (readAloud && spoken && introduced) speakClara(question,listen);
}
function applyAnswer(value,label) {
 if (selectingAnswer || needsClaraHandoff()) return;
 const detail=pendingDetail();
 const available=step===-2 ? [] : step===-1 ? [['Oui','yes'],['Autre adresse','no']] : currentQuestion()?.[1] ?? [];
 questionHistory.push({step,homeownerSearch,useHome,catAnswer,values:stepFields.map(field => field.value),projectContext:{...projectContext},answerTrail:[...answerTrail]});
 answerTrail.push(label || available.find(item=>item[1]===value)?.[0] || String(value));
 if (detail) {
  projectContext[detail.startsWith('insulation') ? detail : 'detail'+detail]=value;
  if (service.value === '0' && !pendingDetail()) step = city.value === '' ? 0 : 3;
  skipUnnecessaryQuestions();render();ask();return;
 }
 homeownerSearch = true;
 let opening = '';
 get('feedback').textContent = '';
 if (step === -2) {
  const normalized = normalize(value);
  if (/froid|chambre.*froide/.test(normalized)) projectContext.insulationProblem = 'cold';
  if (/entretoit|grenier/.test(normalized)) projectContext.insulationSurface = 'attic';
  const citiesMentioned = cities.map((name,index) => [normalize(name),index])
   .filter(([name]) => (' ' + normalized + ' ').includes(' ' + name + ' '));
  const tradePatterns = [/entretoit|isol[ae]|froid/,/toiture|\btoit\b/,/plomb|robinet/,/peint/,/thermopompe|chauffage/,/cloture/,/abri|tempo/];
  const tradesMentioned = tradePatterns.flatMap((pattern,index) => pattern.test(normalized) ? [index] : []);
  if (citiesMentioned.length === 1) city.value = String(citiesMentioned[0][1]);
  if (tradesMentioned.length === 1) {
   service.value = String(tradesMentioned[0]);
  }
  opening = 'Merci pour les détails.';
  step = service.value === '0' ? 2 : city.value !== '' ? 1 : home ? -1 : 0;
 } else if (step === -1) {
  useHome = value === 'yes';
  if (useHome) {
   city.value = String(cities.indexOf(home.city));
   catAnswer = home.cat;
  }
  if(!useHome){city.value='';catAnswer=null;}
  opening = useHome ? 'Parfait.' : 'D’accord, je sélectionne Autre adresse.';
  step = value === 'yes' ? 1 : 0;
 } else if (step < 4) {
  stepFields[step].value = value;
  if (step === 0) opening = 'D’accord, à ' + cities[Number(value)] + '.';
  if (step === 1) {
   opening = 'Je vois.';
  }
  if (step === 2 && !value) opening = 'On peut préciser le budget plus tard.';
  step++;
 } else if (step === 4) {
  catAnswer = value;
  showPop = value === 'yes';
  step = 5;
 }
 if (step === 1 && service.value !== '') step = 2;
 if (step === 2 && service.value === '0' && !pendingDetail()) step = 3;
 skipUnnecessaryQuestions();
 recordWork();
 const canAsk = render();
 showPop = false;
 if (step === 4 && (!canAsk || catAnswer !== null)) step = 5;
 ask(opening);
}
get('previousQuestion').onclick = () => restoreAnswer(questionHistory.length-1);
function answerClarification(value) {
 let key=null;
 if(/repete|repeter|pas compris|quelle question/.test(value)){
 get('answer').value='';if(spoken)speakClara(get('question').textContent,listen);return true;
 }
 if(/pourquoi|a quoi|comment|est ce que|c est quoi|combien/.test(value)){
 if(/budget|prix|cout/.test(value))key='explainBudget';
 else if(/adresse|ville|secteur|terrebonne|montreal|laval/.test(value))key='explainLocation';
 else if(/chat|animal/.test(value))key='explainPet';
 else key='explainLimits';
 }
 if(!key)return false;
 get('answer').value='';get('feedback').textContent=MAUDE_LINES[key];
 if(spoken)speakClara(MAUDE_LINES[key],()=>speakClara(get('question').textContent,listen));
 return true;
}
function submitClaraAnswer() {
 const input = get('answer');
 if(step===5 || !get('publicProfile').hidden){guideFollowup(input.value);input.value='';return;}
 if (needsClaraHandoff()) {window.location.assign(claraHandoffUrl());return;}
 if (step === -2) {
  const description = input.value.trim();
  if (!description) return;
  input.value = '';
  applyAnswer(description);
  return;
 }
 const value = normalize(input.value);
 if(answerClarification(value))return;
 const choices = currentQuestion()?.[1] ?? [];
 const detail = pendingDetail();
 let match = findOption(value,choices);
 if (step === -1) {
 const replies=[...value.matchAll(/\b(non|oui|autre adresse|pas cette adresse|exact)\b/g)];
 const last=replies.at(-1)?.[1];match=last ? /non|autre|pas/.test(last)?'no':'yes' : undefined;
}
 if (step === 4) match = /^(non|aucun|pas de chat)/.test(value) ? 'no' : /^(oui|un chat|j ai un chat)/.test(value) ? 'yes' : /^(passer|je prefere passer)/.test(value) ? 'skip' : undefined;
 if (step === 1 && match === undefined) {
  match = findOption(value,trades.map(([name],index) => [name,String(index)]));
 }
 if (step === 1 && match === undefined) {
  match = findOption(value,[['entretoit','0'],['isoler','0'],['toit','1'],['plombier','2'],['peinturer','3'],['chauffage','4'],['cloture','5'],['abri','6'],['tempo','6']]);
 }
 if (step === 2 && !detail && match === undefined) {
  const amount = Number(input.value.replace(/[^0-9]/g,''));
  if (amount > 0) match = budgetOptions.find(([,range]) => {
   const [low,high] = range.split(',').map(Number);
   return amount >= low && amount <= high;
  })?.[1];
 }
 if (detail && match === undefined && input.value.trim()) {
  const typed=input.value.trim();input.value='';applyAnswer(typed,typed);return;
 }
 if (match === undefined) {
  get('feedback').textContent='J’ai bien reçu votre réponse. Pour continuer, précisez ce point ou touchez une bulle.';
  if(spoken)speakClara(MAUDE_LINES.clarify,()=>speakClara(get('question').textContent));
  return;
 }
 input.value = '';
 const selected=Array.from(get('answers').querySelectorAll('button')).find(button=>button.dataset.answerValue===String(match));
 if(selected)chooseAnswer(selected,match);else applyAnswer(match);
}
get('composer').addEventListener('submit',event => {event.preventDefault();submitClaraAnswer();});
get('remember').onclick = () => {
 if (city.value === '') {
  get('feedback').textContent = 'Choisissez d’abord votre secteur.';
  return;
 }
 try {
  const cityName = cities[+city.value];
  const pet = ['yes','no'].includes(catAnswer) ? catAnswer : useHome ? home?.cat ?? null : null;
  const nextHome = {city:cityName,cat:pet};
  localStorage.setItem(homeKey,JSON.stringify(nextHome));
  home = nextHome;
  useHome = true;
  showHome();
  get('feedback').textContent = 'Fiche maison mise à jour.';
 } catch {
  get('feedback').textContent = 'Le navigateur ne peut pas mémoriser ce secteur.';
 }
};
let introduced = false;
let currentLine = null;
let currentRecognition = null;
const intro = get('claraIntro').textContent;
function crystalState(state) {
 const orb = get('crystal');
 orb.dataset.state = state;
 if (state !== 'listening') orb.style.setProperty('--level',0);
 get('voiceLabel').textContent = state === 'starting' ? 'Ouverture du micro…' : state === 'listening' ? 'Je vous écoute · terminer' : state === 'speaking' ? 'Clara vous répond…' : 'Parler à Clara';
}
// Maude — one fixed ElevenLabs voice, never substituted by browser TTS.
const MAUDE_LINES = {"0": "Dans quelle ville se trouve votre projet?", "1": "Qu’est-ce que vous aimeriez faire chez vous?", "2": "Vous avez une idée du budget pour ces travaux?", "3": "Et idéalement, vous aimeriez commencer quand?", "4": "Petite question avant de choisir : est-ce qu’il y aura un chat à la maison pendant les travaux?", "5": "Voici les pros qui cadrent le mieux avec ce que vous m’avez dit. Touchez une bulle pour voir sa fiche.", "6": "Quelle partie voulez-vous isoler?", "7": "Quel problème rencontrez-vous surtout?", "8": "Avez-vous une préférence de matériau?", "9": "Où ressentez-vous surtout le froid?", "10": "L’isolation de votre entretoit a-t-elle déjà été vérifiée?", "11": "Qu’aimeriez-vous faire en premier?", "12": "Qu’aimeriez-vous améliorer dans votre entretoit?", "13": "Que se passe-t-il avec votre toiture?", "14": "Quel est votre besoin en plomberie?", "15": "Où voulez-vous faire peindre?", "16": "Quel est votre besoin pour la thermopompe?", "17": "Quel projet de clôture avez-vous en tête?", "18": "Quel type d’abri faut-il installer?", "19": "Qu’est-ce qu’on règle chez vous?", "20": "Ce pro ressort avec vos critères. Touchez sa bulle pour découvrir sa fiche.", "21": "On peut élargir un peu la recherche. Vous pouvez revenir à la question précédente pour changer un critère.", "22": "C’est pour votre résidence à Laval, c’est ça?", "23": "C’est pour votre résidence à Montréal, c’est ça?", "24": "C’est pour votre résidence à Terrebonne, c’est ça?", "25": "C’est pour votre résidence à Longueuil, c’est ça?", "intro": "Bonjour, moi c’est Clara. Parlez-moi de votre projet, je vais vous aider à trouver le bon pro.", "profile": "Je reste avec vous. Souhaitez-vous prendre rendez-vous, demander une soumission ou appeler ce professionnel?", "followup": "Je suis toujours là. Quel professionnel souhaitez-vous regarder ensemble? Vous pouvez toucher sa bulle ou dire son nom.", "demoProfile": "Cette fiche est une démonstration. Que souhaitez-vous faire? Je vous aiderai à poursuivre avec un professionnel réel.", "demoNext": "Vous souhaitez poursuivre avec un professionnel. Cette fiche de démonstration ne permet pas de réserver. Touchez Trouver un professionnel avec Clara pour continuer avec votre projet.", "bookingNext": "Vous souhaitez prendre rendez-vous. Touchez Ouvrir la prise de rendez-vous pour choisir votre disponibilité sur le site du professionnel.", "quoteNext": "Vous souhaitez une soumission. Touchez Ouvrir la demande de soumission pour poursuivre avec ce professionnel.", "callNext": "Vous souhaitez appeler ce professionnel. Touchez Appeler maintenant pour lancer l’appel.", "clarify": "J’ai bien reçu votre réponse. J’ai besoin de préciser le point suivant.", "explainBudget": "Le budget aide à orienter la recherche. Une estimation suffit, et vous pouvez choisir de le préciser plus tard.", "explainLocation": "La ville sert à trouver les professionnels qui desservent votre secteur. Vous pouvez confirmer la résidence mémorisée ou choisir une autre adresse.", "explainPet": "Cette information sert à préparer une visite adaptée à votre maison. Vous pouvez passer cette question.", "explainLimits": "Je peux vous guider dans les choix de ce parcours. Pour une question technique détaillée, le bouton Expliquer à Clara permet de poursuivre avec le contexte de votre projet.", "otherAddress": "D’accord, je sélectionne Autre adresse. Dans quelle ville se trouve votre projet?"};
let maudeRequest = null;
let maudeAudio = null;
let pendingClaraPlayback = null;
function stopClaraSpeech() {
 currentLine = null;
 pendingClaraPlayback?.cancel();pendingClaraPlayback=null;
 get('claraAutoplay')?.remove();
 maudeRequest?.abort();maudeRequest=null;
 if(maudeAudio){maudeAudio.pause();maudeAudio=null;}
 if('speechSynthesis' in window) speechSynthesis.cancel();
}
function retryClaraSpeech() {
 if(!pendingClaraPlayback||window.claraVoicePaused||document.hidden)return false;
 pendingClaraPlayback.retry();
 return true;
}
function fixedClaraSpeechKey(text) {
 return Object.keys(MAUDE_LINES).find(k=>k!=='intro' && text===MAUDE_LINES[k]) || Object.keys(MAUDE_LINES).find(k=>k!=='intro' && text.endsWith(MAUDE_LINES[k]));
}
// Bound the download as well as the request. A stalled transport must return a
// usable start control; it must never leave Clara looking active indefinitely.
async function requestClaraAudio(path,body,controller) {
 let timedOut=false;
 const timeout=setTimeout(()=>{timedOut=true;controller.abort();},30000);
 try{
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  if(!response.ok)throw new Error(response.status===503?'not_configured':'unavailable');
  const voice=response.headers.get('X-Clara-Voice');
  if(voice&&voice!=='2CjvGoUw3yLswYUbWLpH')throw new Error('wrong_voice');
  if(!response.headers.get('Content-Type')?.startsWith('audio/'))throw new Error('invalid_audio');
  const blob=await response.blob();if(!blob.size)throw new Error('empty_audio');
  return blob;
 }catch(error){if(timedOut)throw new Error('audio_timeout');throw error;}
 finally{clearTimeout(timeout);}
}
// Keep a blocked response in memory until a gesture retries the same audio.
// A new turn, pause or hidden page cancels it through the existing speech owner.
function playClaraAudio(blob,controller,token,onPlaying=()=>{}) {
 const url=URL.createObjectURL(blob),audio=new Audio(url);maudeAudio=audio;
 return new Promise((resolve,reject)=>{
  let finished=false;
  function finish(error){
   if(finished)return;finished=true;
   controller.signal.removeEventListener('abort',cancel);
   if(pendingClaraPlayback?.token===token){pendingClaraPlayback=null;get('claraAutoplay')?.remove();}
   audio.onended=null;audio.onerror=null;audio.onplaying=null;
   if(error)audio.pause();
   URL.revokeObjectURL(url);
   if(error)reject(error);else resolve();
  }
  function cancel(){finish(new DOMException('Aborted','AbortError'));}
  function blocked(error){
   if(finished||controller.signal.aborted)return;
   if(error.name!=='NotAllowedError'){finish(error);return;}
   if(currentLine!==token){cancel();return;}
   currentLine=null;maudeRequest=null;crystalState('idle');
   get('feedback').textContent='Touchez Écouter Clara pour entendre sa réponse.';
   get('voiceLabel').textContent='Écouter Clara';
   pendingClaraPlayback={token,retry:play,cancel:()=>controller.abort()};
   let retry=get('claraAutoplay');
   if(!retry){retry=document.createElement('button');retry.id='claraAutoplay';retry.type='button';retry.className='voice-session-control';get('feedback').before(retry);}
   retry.textContent='Écouter Clara';
   retry.onclick=()=>{window.setClaraVoicePaused?.(false);spoken=true;retryClaraSpeech();};
  }
  function play(){
   if(finished||controller.signal.aborted)return;
   if(pendingClaraPlayback?.token===token){pendingClaraPlayback=null;get('claraAutoplay')?.remove();}
   currentLine=token;maudeRequest=controller;maudeAudio=audio;
   get('feedback').textContent='';get('voiceLabel').textContent='Clara prépare sa réponse…';
   try{Promise.resolve(audio.play()).catch(blocked);}catch(error){blocked(error);}
  }
  audio.onplaying=()=>{if(!finished&&currentLine===token){crystalState('speaking');onPlaying();}};
  audio.onended=()=>finish();audio.onerror=()=>finish(new Error('audio'));
  controller.signal.addEventListener('abort',cancel,{once:true});
  if(controller.signal.aborted)cancel();else play();
 });
}
async function speakClara(text, callback = () => {}, isIntro = false) {
 if(window.claraVoicePaused)return;
 stopClaraSpeech();
 const token={};currentLine=token;
 const key=fixedClaraSpeechKey(text);
 if(!key&&!isIntro){currentLine=null;crystalState('idle');return;}
 const controller=new AbortController();maudeRequest=controller;
 get('feedback').textContent='';get('voiceLabel').textContent='Clara prépare sa réponse…';
 try {
  for(const id of (isIntro ? ['intro',...(key?[key]:[])] : [key])) {
   const blob=await requestClaraAudio('/api/reno-bulles/clara-speech',{key:id},controller);if(currentLine!==token)return;
   await playClaraAudio(blob,controller,token,()=>{introduced=true;});
  }
  if(currentLine===token){currentLine=null;maudeAudio=null;maudeRequest=null;if(isIntro)introduced=true;crystalState('idle');callback();}
 } catch(error) {
  if(currentLine!==token)return;
  currentLine=null;maudeAudio=null;maudeRequest=null;crystalState('idle');
  if(error.name!=='AbortError')get('feedback').textContent=error.message==='not_configured'
   ? 'La voix de Clara est en cours d’activation. Les réponses écrites restent disponibles.'
   : 'La voix est momentanément indisponible. Vous pouvez répondre par écrit ou toucher le micro pour réessayer.';
 }
}
function introduce(listenAfter) {
 spoken = true;
 return speakClara(MAUDE_LINES.intro,listenAfter ? listen : undefined,true);
}
function voiceFallback(message) {
 get('feedback').textContent = message;
 get('writeAnswer').open = true;
 get('micCheck').hidden = false;
}
get('micCheck').onclick = async () => {
 if (currentRecognition) return;
 const status = get('micStatus');
 const button = get('micCheck');
 if (!navigator.mediaDevices?.getUserMedia) {
  status.textContent = 'Cet environnement ne permet pas de tester le micro.';
  return;
 }
 button.disabled = true;
 let stream, audio;
 try {
  stream = await navigator.mediaDevices.getUserMedia({audio:true});
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) {
   status.textContent = 'Micro autorisé. Ce navigateur ne permet pas de mesurer son niveau sonore.';
   return;
  }
  audio = new Audio();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 512;
  audio.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  status.textContent = 'Parlez maintenant pendant trois secondes…';
  let peak = 0;
  for (let i = 0; i < 30; i++) {
   analyser.getFloatTimeDomainData(samples);
   for (const sample of samples) peak = Math.max(peak,Math.abs(sample));
   if (peak > .035) break;
   await new Promise(resolve => setTimeout(resolve,100));
  }
  status.textContent = peak > .035 ? 'Le micro capte du son. Si Clara ne transcrit toujours rien, utilisez la dictée du clavier ou essayez Chrome directement.' : 'Micro autorisé, mais aucun signal sonore net n’a été capté.';
 } catch (error) {
  status.textContent = error.name === 'NotAllowedError' ? 'L’accès au micro est bloqué dans les réglages du navigateur.' : 'Impossible de démarrer le test du micro.';
 } finally {
  stream?.getTracks().forEach(track => track.stop());
  if (audio) audio.close().catch(() => {});
  button.disabled = false;
 }
};
let recording = null;
let transcribing = false;
let openingMicrophone=false;
async function listen(useRecorder=false) {
 if(currentLine||pendingClaraPlayback||currentRecognition||recording||transcribing||openingMicrophone||window.claraVoicePaused||document.hidden)return;
 const listenVersion=typeof turnVersion==='number'?turnVersion:0;const voiceEpoch=window.claraVoiceEpoch;
 openingMicrophone=true;crystalState('starting');
 let permitted=false;
 try{permitted=!window.ensureMicrophoneAccess||await window.ensureMicrophoneAccess();}
 catch{voiceFallback('Le micro est indisponible. Réessayez ou écrivez votre réponse.');}
 finally{openingMicrophone=false;}
 if(!permitted||currentLine||pendingClaraPlayback||window.claraVoicePaused||document.hidden||voiceEpoch!==window.claraVoiceEpoch||listenVersion!==(typeof turnVersion==='number'?turnVersion:0)){crystalState('idle');return;}
 if(!useRecorder && (window.SpeechRecognition||window.webkitSpeechRecognition)){browserListen();return;}
 if(recording || transcribing || openingMicrophone)return;
 if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){browserListen();return;}
 openingMicrophone=true;stopClaraSpeech();crystalState('starting');
 try {
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
 if(window.claraVoicePaused||document.hidden||voiceEpoch!==window.claraVoiceEpoch||listenVersion!==turnVersion){stream.getTracks().forEach(t=>t.stop());openingMicrophone=false;return;}
 const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
 const rec=new MediaRecorder(stream,type?{mimeType:type}:{});const chunks=[];
 recording=rec;openingMicrophone=false;let timeout,levelTimer,audioContext;
 let heardAt=0,voiceFrames=0;const captureVersion=typeof turnVersion==='number'?turnVersion:0;
 rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 rec.onerror=()=>{get('feedback').textContent='Le micro a rencontré un problème. Réessayez.';};
 rec.onstop=async()=>{
 clearTimeout(timeout);clearInterval(levelTimer);audioContext?.close().catch(()=>{});stream.getTracks().forEach(t=>t.stop());recording=null;if(rec.discard){crystalState('idle');return;}transcribing=true;
 crystalState('idle');get('voiceLabel').textContent='Clara vous comprend…';get('voice').disabled=true;
 try{
 const blob=new Blob(chunks,{type:rec.mimeType});if(blob.size<100)throw Error('empty');
 const res=await fetch('/api/reno-bulles/clara-transcribe',{method:'POST',headers:{'Content-Type':blob.type},body:blob,signal:AbortSignal.timeout(50000)});
 const data=await res.json();if(!res.ok)throw Error(data.error);
 if(captureVersion!==turnVersion||voiceEpoch!==window.claraVoiceEpoch||window.claraVoicePaused)return;
 if(!data.text?.trim())throw Error('empty');
 get('transcript').hidden=false;get('transcript').textContent='Vous · '+data.text;
 get('answer').value=data.text;spoken=true;
 transcribing=false;get('voice').disabled=false;
 try{submitClaraAnswer();}catch(error){get('writeAnswer').open=true;get('feedback').textContent='Votre réponse a été transcrite. Touchez Envoyer pour reprendre.';}
 }catch(e){if(captureVersion!==turnVersion||voiceEpoch!==window.claraVoiceEpoch||window.claraVoicePaused)return;if(e.message==='empty'&&window.resumeClaraListening?.())return;voiceFallback(e.message==='transcription_permission'?'La transcription est indisponible. Vous pouvez continuer par écrit.':'Je n’ai pas pu transcrire cette réponse. Réessayez ou écrivez-la.');}
 finally{transcribing=false;get('voice').disabled=false;if(!currentLine)crystalState('idle');}
 };
 rec.start();crystalState('listening');get('transcript').hidden=false;get('transcript').textContent='Vous · Je vous écoute…';
 get('feedback').textContent='Je vous écoute…';
 const AudioContextClass=window.AudioContext||window.webkitAudioContext;
 if(AudioContextClass){
 try{audioContext=new AudioContextClass();await audioContext.resume();const meter=audioContext.createAnalyser();meter.fftSize=1024;audioContext.createMediaStreamSource(stream).connect(meter);const samples=new Float32Array(meter.fftSize);
 levelTimer=setInterval(()=>{if(rec.state!=='recording')return;meter.getFloatTimeDomainData(samples);let sum=0;for(const x of samples)sum+=x*x;const rms=Math.sqrt(sum/samples.length);
 if(rms>.018){heardAt=Date.now();voiceFrames++;get('transcript').textContent='Vous · Réponse en cours…';}
 if(voiceFrames>=8 && Date.now()-heardAt>3500)rec.stop();
 },100);
 }catch{/* The explicit finish button remains available. */}
 }

 get('voiceLabel').textContent='Terminer ma réponse';
 timeout=setTimeout(()=>{if(rec.state==='recording')rec.stop();},90000);
 }catch(e){openingMicrophone=false;crystalState('idle');voiceFallback('Autorisez le micro pour répondre à Clara, ou écrivez votre réponse.');window.showMicrophoneHelp?.('Le micro n’a pas pu être ouvert. Vérifiez les autorisations, puis réessayez.');}
}
function browserListen() {
 const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
 const feedback = get('feedback');
 if (!Recognition) {
  voiceFallback('La transcription vocale est indisponible dans ce navigateur. Essayez Chrome directement ou utilisez la dictée du clavier.');
  return;
 }
 if (currentRecognition) return;
 const voice = get('voice');
 const recognition = new Recognition();
 const captureVersion=turnVersion,voiceEpoch=window.claraVoiceEpoch;
 currentRecognition = recognition;
 const ownsCapture=()=>currentRecognition===recognition&&captureVersion===turnVersion&&voiceEpoch===window.claraVoiceEpoch&&!window.claraVoicePaused&&!document.hidden;
 recognition.lang = 'fr-CA';
 recognition.interimResults = true;
 const fullProject = true;
 recognition.continuous = fullProject;
 let heard = '';
 let audioStarted = false;
 let soundDetected = false;
 let finished = false;
 let timer,pauseTimer;
 function complete(answer, message = '') {
  if (finished) return;
  finished = true;
  clearTimeout(timer);clearTimeout(pauseTimer);
  if (!ownsCapture()) return;
  currentRecognition = null;
  voice.disabled = false;
  crystalState('idle');
  if (!answer) {
   if(!message&&window.resumeClaraListening?.())return;
   voiceFallback(message || (soundDetected
    ? 'J’ai détecté du son, mais le navigateur n’a rien transcrit. Essayez la dictée du clavier.'
    : audioStarted ? 'Le micro s’est ouvert, mais aucun son n’a été détecté. Essayez le test du micro.'
    : 'Le navigateur n’a pas confirmé l’ouverture du micro. Essayez le test du micro.'));
   return;
  }
  get('answer').value = answer;
  spoken = true;
  submitClaraAnswer();
 }
 recognition.onaudiostart = () => { if (!finished&&ownsCapture()) { audioStarted = true; crystalState('listening'); } };
 recognition.onsoundstart = () => { if (!finished&&ownsCapture()) { soundDetected = true; get('crystal').style.setProperty('--level',.6); } };
 recognition.onsoundend = () => {if(ownsCapture())get('crystal').style.setProperty('--level',0);};
 recognition.onresult = event => {
  if (finished||!ownsCapture()) return;
  const result = event.results[event.resultIndex];
  heard = fullProject
   ? Array.from(event.results,item => item[0].transcript.trim()).filter(Boolean).join(' ')
   : result[0].transcript.trim();
  const transcript = get('transcript');
  transcript.hidden = false;
  transcript.textContent = 'Vous · ' + heard;
  clearTimeout(pauseTimer);
  pauseTimer=setTimeout(()=>{try{recognition.stop();}catch{}complete(heard);},3500);
  if (fullProject) return;
  if (result.isFinal) {
   complete(heard);
   try { recognition.stop(); } catch {}
  }
 };
 recognition.onerror = event => {
  if(finished||!ownsCapture())return;
  if(event.error==='not-allowed')window.showMicrophoneHelp?.('Le micro n’est pas autorisé dans cette fenêtre. Suivez les étapes ci-dessous, puis réessayez.');
  if(!heard && ['network','service-not-allowed'].includes(event.error)){finished=true;clearTimeout(timer);clearTimeout(pauseTimer);currentRecognition=null;try{recognition.abort();}catch{}listen(true);return;}
  const messages = {
   'not-allowed':'L’accès au micro a été refusé. Autorisez le micro dans les réglages de ce site, puis réessayez.',
   'service-not-allowed':'Ce navigateur bloque le service de transcription. Essayez Chrome directement ou utilisez la dictée du clavier.',
   'audio-capture':'Aucun micro n’a pu être ouvert par ce navigateur.',
   'network':'Le service de transcription du navigateur est inaccessible. Vous pouvez utiliser la dictée du clavier.'
  };
  complete(heard,messages[event.error] || (event.error==='no-speech'?'':'Le micro a été interrompu. Touchez le micro pour reprendre.'));
 };
 recognition.onend = () => complete(heard);
 feedback.textContent = '';
 get('transcript').hidden = true;
 get('micCheck').hidden = true;
 get('micStatus').textContent = '';
 crystalState('starting');
 timer = setTimeout(() => {
  complete(heard);
  try { recognition.abort(); } catch {}
 },90000);
 try { recognition.start(); } catch {
  complete('', 'Le micro est indisponible ici. Vous pouvez écrire votre réponse.');
 }
}
get('voice').onclick = () => {
 if(recording){recording.stop();return;}
 if(transcribing)return;
 if (needsClaraHandoff()) {window.location.assign(claraHandoffUrl());return;}
 if (currentRecognition) {
  try { currentRecognition.stop(); } catch {}
  return;
 }
 if (!introduced) {
  introduce(true);
  return;
 }
 stopClaraSpeech();
 listen();
};
const shareFields = new Map([['secteur',city],['travaux',service],['budget',budget],['delai',delay]]);
function shareUrl() {
 const url = new URL(window.location.pathname,window.location.origin);
 url.searchParams.set('resultats','1');
 for (const [key,field] of shareFields) {
  if (field.value !== '') url.searchParams.set(key,field.value);
 }
 if (catAnswer === 'yes' || catAnswer === 'no') url.searchParams.set('chat',catAnswer);
 url.hash = 'map';
 return url;
}
function restoreShare() {
 const params = new URLSearchParams(window.location.search);
 if (params.get('resultats') !== '1') return;
 homeownerSearch = true;
 for (const [key,field] of shareFields) {
  const value = params.get(key);
  if (value !== null && Array.from(field.options).some(option => option.value === value)) field.value = value;
 }
 const pet = params.get('chat');
 catAnswer = pet === 'yes' || pet === 'no' ? pet : null;
 step = 5;
 get('sharedResults').hidden = false;
}
get('shareResults').onclick = async () => {
 const url = shareUrl();
 const status = get('shareCopied');
 const input = get('shareLink');
 status.textContent = '';
 input.hidden = true;
 if (navigator.share) {
  try {
   await navigator.share({title:'Réno-Bulles par UNPRO',text:'Voici ma recherche de pros. Explore les résultats et rejoins UNPRO pour ton projet.',url:url.href});
   return;
  } catch (error) {
   if (error.name === 'AbortError') return;
  }
 }
 try {
  await navigator.clipboard.writeText(url.href);
  status.textContent = 'Lien des résultats copié.';
 } catch {
  input.value = url.href;
  input.hidden = false;
  input.select();
  status.textContent = 'Copiez ce lien pour partager les résultats.';
 }
};
filters.addEventListener('change',event => {
 if(window.bubbleView==='home'){homeownerSearch=!!(service.value||city.value||budget.value||delay.value);render();return;}
 cancelSelection();projectContext={};answerTrail=[];
 questionHistory.length = 0;
 homeownerSearch = true;
 if (event.target === city && city.value !== '' && cities[+city.value] !== home?.city) {
  catAnswer = null;
  useHome = false;
 }
 if (step === -1 && city.value !== '') step = 1;
 if (step >= 0 && step < 4 && stepFields[step].value !== '') step++;
 const canAsk = render();
 if (step === 4 && (!canAsk || catAnswer !== null)) step = 5;
 ask();
});
filters.addEventListener('reset',() => requestAnimationFrame(() => {
 cancelSelection();projectContext={};answerTrail=[];
 questionHistory.length = 0;
 searchId = crypto.randomUUID();
 selectedPopularZone = null;
 homeownerSearch = false;
 step = -2;
 if (!get('sharedResults').hidden) {
  get('sharedResults').hidden = true;
  history.replaceState(null,'',window.location.pathname);
 }
 get('shareCopied').textContent = '';
 get('shareLink').hidden = true;
 get('answer').value = '';
 get('transcript').hidden = true;
 stopClaraSpeech();
 if (currentRecognition) {
  const active = currentRecognition;
  currentRecognition = null;
  try { active.abort(); } catch {}
 }
 crystalState('idle');
 if ('speechSynthesis' in window) speechSynthesis.cancel();
 spoken = false;
 introduced = false;
 useHome = false;
 catAnswer = null;
 get('feedback').textContent = '';
 render();
 ask();
}));
const profileSlugs = companies.map(([name]) => normalize(name).replaceAll(' ','-'));
let choosingBubble = false;
async function chooseBubble(index) {
 if (choosingBubble || index!==0) return;
 recordBubbleClick(profileSlugs[index]);
 const next = 'pro/' + profileSlugs[index];
 const others = buttons.filter((button,i) => i !== index && !button.inert);
 if (!homeownerSearch || others.length < 1 || others.length > 2 || paused || reduced.matches) {
  window.location.hash = next;
  return;
 }
 choosingBubble = true;
 const selected = buttons[index];
 const animations = [];
 const bump = [{transform:'translateX(0) rotate(0)'},{transform:'translateX(-3px) rotate(-1deg)',offset:.23},{transform:'translateX(3px) rotate(1deg)',offset:.52},{transform:'translateX(0) rotate(0)'}];
 animations.push(get('crystal').animate(bump,{duration:470,easing:'ease-in-out'}));
 animations.push(selected.animate(bump,{duration:470,easing:'ease-in-out'}));
 others.forEach((button,i) => {
  const direction = i === 0 ? -1 : 1;
  animations.push(button.animate([
   {transform:'translateX(0) rotate(0)',opacity:1},
   {transform:'translateX('+(-direction * 8)+'px) rotate('+(-direction * 8)+'deg)',opacity:1,offset:.21},
   {transform:'translateX('+(direction * 4)+'px) rotate('+(direction * 1)+'deg)',opacity:0}
  ],{duration:340,delay:90 + i * 90,easing:'cubic-bezier(.35,0,.75,.55)',fill:'forwards'}));
 });
 await Promise.allSettled(animations.map(animation => animation.finished));
 animations.forEach(animation => animation.cancel());
 choosingBubble = false;
 window.location.hash = next;
}
const servicePlans = {
 single:{price:95,minutes:45},
 double:{price:150,minutes:75}
};
const serviceBuffer = 30;
const actionsByProfile = {
 'isolation-solution-royal':{bookPro:'/book/isolation-solution-royal',quotePro:'https://isroyal.ca/about/isolation-solution-royal',callPro:'#address'}
};
function scheduleLabel(minutes) {
 return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + String(minutes % 60).padStart(2,'0') : '');
}
function showDirectSelection() {
 const variant = get('serviceVariants').querySelector(':checked')?.value;
 const plan = servicePlans[variant];
 get('directSlot').hidden = !plan;
 get('confirmDirect').hidden = !plan;
 get('directStatus').textContent = '';
 let summary = '';
 if (variant === 'unknown') summary = 'Ajoutez une photo de l’abri ou ses dimensions pour faire confirmer le modèle. Le prix et la durée seront fixés avant de choisir un créneau.';
 if (plan) {
  const start = Number(get('slotStart').value);
  const end = start + plan.minutes;
  summary = 'Installation de ' + scheduleLabel(start) + ' à ' + scheduleLabel(end) + ' · ' + money.format(plan.price);
 }
 get('directSummary').textContent = summary;
}
get('serviceVariants').addEventListener('change',showDirectSelection);
get('slotStart').addEventListener('change',showDirectSelection);
get('confirmDirect').onclick = () => {
 const variant = get('serviceVariants').querySelector(':checked')?.value;
 const plan = servicePlans[variant];
 if (!plan) return;
 get('directStatus').textContent = 'Simulation · installation à ' + money.format(plan.price) + '. Aucun rendez-vous réservé.';
};
const favoriteKey = 'reno-bulles-favorite-pros';
const favorites = new Set();
try {
 const stored = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]');
 if (Array.isArray(stored)) stored.filter(slug => slug==='isolation-solution-royal').forEach(slug => favorites.add(slug));
} catch {}
let lastProfile = null;
function saveLabel(slug) {
 const saved = favorites.has(slug);
 get('profileSave').setAttribute('aria-pressed',String(saved));
 const label = saved ? 'Retirer des favoris' : 'Ajouter aux favoris';
 get('profileSave').setAttribute('aria-label',label);
 get('profileSave').title = label;
}
get('profileSave').onclick = () => {
 if (!lastProfile) return;
 if (favorites.has(lastProfile)) favorites.delete(lastProfile);
 else favorites.add(lastProfile);
 try { localStorage.setItem(favoriteKey,JSON.stringify([...favorites])); } catch {}
 saveLabel(lastProfile);
};
const dock = document.querySelector('.forge-dock');
function dockCurrent(key) {
 for (const button of dock.querySelectorAll('[data-dock]')) {
  if (button.dataset.dock === key) button.setAttribute('aria-current','true');
  else button.removeAttribute('aria-current');
 }
}
const dockDialog = get('dockDialog');
function dockPanel(title,message) {
 const body = get('dockBody');
 body.replaceChildren();
 body.classList.remove('shared-profile');
 get('dockTitle').textContent = title;
 if (message) {
  const p = document.createElement('p');
  p.textContent = message;
  body.append(p);
 }
 dockDialog.showModal();
 return body;
}
function dockLink(body,label,hash) {
 const link = document.createElement('a');
 link.className = 'action';
 link.href = '#'+hash;
 link.textContent = label;
 link.addEventListener('click',() => dockDialog.close());
 body.append(link);
}
dock.addEventListener('click',event => {
 const button = event.target.closest('[data-dock]');
 if (!button) return;
 const key = button.dataset.dock;
 dockCurrent(key);
 if (key === 'home' || key === 'search') {
  if (typeof setBubbleView === 'function') { setBubbleView(key); return; }
  if (get('bubblePage').hidden) window.location.hash = 'bubbles';
  requestAnimationFrame(() => {
   get(key === 'home' ? 'bubblePage' : 'voice').scrollIntoView({block:'start'});
   if (key === 'search') get('voice').focus({preventScroll:true});
  });
  return;
 }
 if (key === 'calendar') {
  const body = dockPanel('Rendez-vous',lastProfile ? 'Consultez les options de réservation sur la fiche du pro.' : 'Choisissez un pro pour voir ses options de rendez-vous.');
  if (lastProfile) dockLink(body,companies[profileSlugs.indexOf(lastProfile)][0],'pro/'+lastProfile);
  else dockLink(body,'Voir les bulles','map');
 } else if (key === 'heart') {
  const body = dockPanel('Favoris',favorites.size ? '' : 'Touchez le cœur sur une fiche pour retrouver ce pro ici.');
  for (const slug of favorites) dockLink(body,companies[profileSlugs.indexOf(slug)][0],'pro/'+slug);
 } else {
  openUnproProfile();
 }
});
dockDialog.addEventListener('close',() => dockCurrent(get('bubblePage').hidden ? null : (window.bubbleView || 'home')));
function profileChoice(label,action) {
 const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;get('answers').append(b);
}
function profileRequest(id) {
 if(!get(id).hidden&&get(id).hasAttribute('href')){get(id).click();return;}
 if(recording){recording.discard=true;recording.stop();}
 stopClaraSpeech();
 const available=!get(id).hidden && get(id).hasAttribute('href');
 const key=available ? ({bookPro:'bookingNext',quotePro:'quoteNext',callPro:'callNext'}[id]) : 'demoNext';
 get('question').textContent=MAUDE_LINES[key];get('answers').replaceChildren();
 get('feedback').textContent='';get('answerTrail').hidden=true;
 if(available)profileChoice({bookPro:'Ouvrir la prise de rendez-vous',quotePro:'Ouvrir la demande de soumission',callPro:'Appeler maintenant'}[id],()=>get(id).click());
 else profileChoice('Trouver un professionnel avec Clara',()=>{
 const url=new URL(claraHandoffUrl());url.searchParams.set('q',url.searchParams.get('q')+' Je souhaite '+({bookPro:'prendre rendez-vous',quotePro:'demander une soumission',callPro:'appeler un professionnel'}[id])+'. La fiche consultée est une démonstration : cherche une entreprise réelle adaptée à mon projet.');window.location.assign(url.href);
 });
 profileChoice('Revenir aux choix',()=>showProfileGuide(false));
 if(spoken&&introduced)speakClara(MAUDE_LINES[key]);
 get('answers').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function showProfileGuide(readAloud=true) {
 const available=['bookPro','quotePro','callPro'].some(id=>!get(id).hidden);
 const question=MAUDE_LINES[available?'profile':'demoProfile'];
 get('question').textContent=question;get('answers').replaceChildren();get('answerTrail').hidden=true;
 for(const [id,label] of [['bookPro','Prendre rendez-vous'],['quotePro','Consulter la fiche'],['callPro','Appeler']]){
 profileChoice(label,()=>profileRequest(id));
 }
 get('feedback').textContent='';
 if(readAloud&&spoken&&introduced)speakClara(question,listen);
}
function guideFollowup(text) {
 const v=normalize(text);
 if(!get('publicProfile').hidden){
 const id=/rendez|reservation|reserver/.test(v)?'bookPro':/fiche|soumission|devis/.test(v)?'quotePro':/appel|telephone/.test(v)?'callPro':null;
 if(id){profileRequest(id);return;}
 if(/retour|autre pro|bulles/.test(v)){location.hash='bubbles';return;}
 showProfileGuide();return;
 }
 const eligible=buttons.map((b,i)=>!b.inert&&!b.hidden?i:-1).filter(i=>i>=0);
 const named=eligible.find(i=>v.includes(normalize(companies[i][0])));
 if(named!==undefined || eligible.length===1 && /oui|voir|fiche|rendez|soumission|royal/.test(v)){location.hash='pro/'+profileSlugs[named??eligible[0]];return;}
 get('question').textContent=MAUDE_LINES.followup;
 if(spoken)speakClara(MAUDE_LINES.followup,listen);
 get('feedback').textContent='Touchez la bulle du pro pour continuer avec Clara, ou modifiez vos réponses ci-dessus.';
}
function showPage() {
 const slug = window.location.hash.startsWith('#pro/') ? window.location.hash.slice(5) : '';
 const index = profileSlugs.indexOf(slug);
 const isProfile = index === 0;
 const page = get('publicProfile');
 page.hidden = !isProfile;
 get('bubblePage').hidden = isProfile;
 if (isProfile) {
  const [name,trade,area,low,high,days] = companies[index];
  stopClaraSpeech();
  if (currentRecognition) {
   try { currentRecognition.abort(); } catch {}
  }
  crystalState('idle');
  lastProfile = slug;
  page.prepend(get('claraPanel'));
  saveLabel(slug);
  dockCurrent(null);
  get('publicName').textContent = name;
  get('publicTrade').textContent = trades[trade][0] + ' · ' + cities[area];
  const pilot = index === featuredCompany;
  const emblem = get('publicEmblem');
  emblem.textContent = pilot ? 'ISR' : trades[trade][3];
  if (contractorLogos.has(name)) {
   const logo = contractorLogo(name);
   logo.addEventListener('error',() => { emblem.textContent = trades[trade][3]; },{once:true});
   emblem.replaceChildren(logo);
  }
  const direct = slug === 'abris-express';
  const destinations = actionsByProfile[slug] ?? {};
  get('demoContact').hidden = pilot;
  get('demoContact').textContent = 'Démonstration · aucun rendez-vous réel.';
  get('directService').hidden = !direct;
  if (direct) {
   get('serviceVariants').querySelectorAll('input').forEach(option => { option.checked = false; });
   get('slotStart').selectedIndex = 0;
   showDirectSelection();
  }
  get('profileActions').hidden = Object.keys(destinations).length === 0;
  for (const id of ['bookPro','quotePro','callPro']) {
   const action = get(id);
   action.hidden = !destinations[id];
   if (destinations[id]) action.href = destinations[id];
   else action.removeAttribute('href');
  }
  get('publicDetails').textContent = direct ? 'Installation à prix fixe' : pilot ? 'Spécialiste de l’isolation d’entretoits' : money.format(low) + ' à ' + money.format(high) +
   ' · Disponibilité indicative dans ' + days + ' jours';
  get('publicFit').hidden = true;
  get('publicReasons').replaceChildren();
  showProfileGuide(false);
  document.title = name + ' · UNPRO';
  window.scrollTo(0,0);
  get('publicName').focus({preventScroll:true});
 } else {
  get('claraHome').after(get('claraPanel'));
  get('answerTrail').hidden=false;
  ask('',false);
  document.title = 'Réno-Bulles par UNPRO';
  dockCurrent(window.bubbleView || 'home');
  render();
  if (window.location.hash === '#mapOptions') {
   get('mapOptions').open = true;
   requestAnimationFrame(() => get('mapOptions').scrollIntoView({block:'start'}));
  } else if (window.location.hash === '#map') {
   requestAnimationFrame(() => map.scrollIntoView({block:'start'}));
  }
 }
}
document.addEventListener('click',event => {
 if (!event.isTrusted || event.detail === 0 || reduced.matches || typeof navigator.vibrate !== 'function') return;
 const control = event.target.closest('#bubblePage .bubble, #voice, #composer button, #answers button, #previousQuestion, #shareResults, .forge-dock button, #profileSave, #publicProfile a.action[href], #confirmDirect');
 if (!control || control.inert || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
 navigator.vibrate(control.classList.contains('bubble') ? 15 : 9);
});
map.addEventListener('contextmenu',event => {
 if (event.pointerType === 'touch' && event.target.closest('.bubble')) event.preventDefault();
});
window.addEventListener('hashchange',showPage);
let lastMapWidth = map.clientWidth;
window.addEventListener('resize',() => {
 const width=map.clientWidth;
 if (!get('bubblePage').hidden && width>0 && width!==lastMapWidth) {lastMapWidth=width;render();}
});

