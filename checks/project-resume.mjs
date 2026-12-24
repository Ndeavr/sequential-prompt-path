import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectMarker,resumeProject,needsSpaceChoice} from '../src/services/auth/projectResume.ts';
const gate=readFileSync(new URL('../public/reno-bulles/address-gate.js',import.meta.url),'utf8');
let target;
const location={search:'?returnTo=%2Freno-bulles%23address',replace:v=>target=v};
globalThis.window={location};
globalThis.sessionStorage={getItem:()=>JSON.stringify({
 choices:[{value:'accountLogin'}],facts:{service:'Peinture intérieure',timing:'Dès que possible',projectScope:'Quelques pièces',city:'LaSalle'}
})};
assert.equal(projectMarker(),'reno-fr01');
location.search='?resume=reno-fr01';
assert.ok(resumeProject());
assert.equal(target,'/reno-bulles?resume=reno-fr01#address');
const restored=new Function('location','window','saveDialogue','let dialogue;'+gate.slice(gate.indexOf('function restorePaintingChoices'),gate.indexOf('const start=()=>{'))+';restorePaintingChoices();return dialogue;')(new URL(target,'https://example.invalid'),{},()=>{});
assert.equal(restored.facts.projectScope,'Quelques pièces');
assert.equal(restored.facts.timing,'Dès que possible');
assert.equal(restored.facts.city,undefined);
location.search='?resume=https://example.invalid';
assert.equal(resumeProject(),false);
assert.ok(needsSpaceChoice(['contractor','homeowner']));
assert.ok(!needsSpaceChoice(['contractor']));
assert.ok(!needsSpaceChoice(['admin','contractor','homeowner']));
console.log('Project resume and role selection passed');
