import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {servesCityGate} from '../supabase/functions/match-lead/gates.ts';
for(const city of ['LaSalle','Lasalle','La Salle','LaSalle, Montréal']){
 assert.equal(servesCityGate(['Montréal'],city),true);
}
assert.equal(servesCityGate(['LaSalle'],'Montréal'),false);
assert.equal(servesCityGate(['Montréal'],'Laval'),false);
const read=name=>readFileSync(new URL('../public/reno-bulles/'+name+'.js',import.meta.url),'utf8');
const engine=read('clara-engine');
const guard=engine.slice(engine.indexOf(' if(!data.ready && /\\b(secteur'),engine.indexOf(' const campaign=!!window.frameElement'));
assert.ok(guard.length);
const run=new Function('data','home','dialogue','normalize','window',guard+';return data');
const facts={city:'LaSalle',service:'peinture',timing:'maintenant',paintingLocation:'interieur',projectScope:'salon'};
const ask=home=>run({facts:{...facts},reply:'Dans quel secteur habitez-vous?'},home,{facts},s=>s.toLowerCase(),{});
assert.equal(ask(null).propertyStep,true);
const home={city:'LaSalle',propertyId:'demo',confirmedLocation:true};
assert.equal(ask(home).wallPrompt,'fr');
facts.surfaceCondition='Murs en bon état';
assert.equal(ask(home).ready,true);
console.log('Territory and sector checks passed');
