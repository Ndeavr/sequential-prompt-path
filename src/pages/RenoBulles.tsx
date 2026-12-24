import { useEffect } from 'react';
export default function RenoBulles({ entry, resume, attribution }: { entry?: string; resume?: string; attribution?: string } = {}) {
 useEffect(()=>{const old=document.title; document.title='Réno-Bulles par UNPRO'; const overflow=document.body.style.overflow; document.body.style.overflow='hidden'; return()=>{document.title=old;document.body.style.overflow=overflow;};},[]);
 return <iframe data-entry={entry} data-resume={resume} data-attribution={attribution} title="Réno-Bulles — Clara" src={'/reno-bulles/index.html'+(window.location.hash==='#address'?'#address':'')} allow="microphone; autoplay; clipboard-write" style={{position:'fixed',inset:0,width:'100%',height:'100dvh',border:0,background:'#08121d',zIndex:2147483000}} />;
}
