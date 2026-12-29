/** Offline browser regression for the global display formatter and MCP headings. */
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "@playwright/test");
import { stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {protectDisplayTypography as f} from "../../src/lib/siteMoney.ts";
import {MCP_COPY} from "../../src/seo/mcpContent.ts";
const c = MCP_COPY.fr;
for (const value of [c.title,c.h1,c.example.title,c.comparisonTitle,c.owner.title,c.pro.title,c.tech.title]) assert(!value.includes(" :"), value);
for (const [input, output] of [
["word : next", "word\u00a0: next"],["Salut ! 35 %","Salut\u00a0! 35\u00a0%"],
["« test » ( oui ) note *", "«\u00a0test\u00a0» (\u00a0oui\u00a0) note\u00a0*"],
["English: hello? $350. https://example.com/x?a=2","English: hello? $350. https://example.com/x?a=2"],
["19 980 $","19 980\u00a0$"]]){assert.equal(f(input),output);assert.equal(f(output),output)}
const b = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
const js=stripTypeScriptTypes(readFileSync(new URL("../../src/lib/siteMoney.ts", import.meta.url),"utf8")).replace(/export /g,"");
try {
const variants = [
  "SEO, AEO, GEO et MCP : quelles différences?",
  "Pour les entrepreneurs : un nouveau canal de découverte",
  "Pour les <strong>entrepreneurs</strong> : un nouveau canal de découverte",
  "Objectif ! Une question ? 19 980 $ + taxes ; 35 %",
  "For contractors: a new discovery channel",
];
for (const width of [320,360,390,412]) {
 const p=await b.newPage({viewport:{width,height:900}});
 await p.route("**/*", route => route.abort());
 await p.setContent('<html lang="fr-CA"><style>body{margin:0;padding:16px;font:16px Arial}article{box-sizing:border-box;padding:20px;border:1px solid #ddd}h2{margin:0 0 1rem;font-size:24px;font-weight:600;line-height:1.3;text-wrap:balance}strong{font-weight:600}</style><article>'+variants.map(v=>'<h2>'+v+'</h2>').join("")+'<p id="dynamic">350 $</p><code>mot : test</code><textarea>mot : test</textarea><div contenteditable>mot : test</div></article></html>');
 await p.addScriptTag({content:js+"\nwindow.stop=installSiteMoney();"});
 const result=await p.evaluate(()=>{
  const title=[...document.querySelectorAll("h2")].map(h=>{
   const walker=document.createTreeWalker(h,NodeFilter.SHOW_TEXT);
   let nodes=[], node;while(node=walker.nextNode())nodes.push(node);
   const chars=[];for(const n of nodes)for(let i=0;i<n.data.length;i++){const range=new Range();range.setStart(n,i);range.setEnd(n,i+1);const r=range.getBoundingClientRect();chars.push({c:n.data[i],y:r.y,x:r.x});}
   let failures=[];for(let i=0;i<chars.length;i++){if(!/[:;!?%$)/\]*…»]/.test(chars[i].c))continue;if(chars[i].c==="$"&&/\d/.test(chars[i+1]?.c??""))continue;let k=i-1;while(k>=0&&/\s/.test(chars[k].c))k--;if(k>=0&&Math.abs(chars[k].y-chars[i].y)>2)failures.push(chars[i].c);}
   return {text:h.textContent,failures,overflow:h.scrollWidth>h.clientWidth+1};
  });
  return {title,overflow:document.documentElement.scrollWidth>innerWidth,excluded:[document.querySelector("code").textContent,document.querySelector("textarea").value,document.querySelector("[contenteditable]").textContent]};
 });
 assert.equal(result.overflow,false); for (const t of result.title) {assert.equal(t.overflow,false,t.text);assert.deepEqual(t.failures,[],t.text)}
 assert.deepEqual(result.excluded,["mot : test","mot : test","mot : test"]);
 await p.locator("#dynamic").evaluate(e=>e.textContent="Important !");
 await p.waitForFunction(()=>document.querySelector("#dynamic").textContent==="Important\u00a0!");
 console.log(width+" px: "+result.title.length+" titles, no orphan punctuation or overflow; dynamic/exclusions OK");
 await p.close();
}
} finally { await b.close(); }
console.log("PASS: static MCP source, 5 pure cases, 20 heading/width combinations");
