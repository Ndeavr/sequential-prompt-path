import React, { useState, useRef } from "react";

type Question = {id:string; code:string; display_order:number; question_en:string; question_fr:string;
  answer_options:{code:string;label_en:string;label_fr:string}[]};
type Props = {single?:boolean; questions:Question[]; initial:Record<string,string>; pro:boolean; english:boolean;
  save:(id:string,value:string)=>Promise<void>; close:()=>void};

const proQuestions = [
 ["Which language do you use for technical discussions?","Dans quelle langue discutez-vous des détails techniques?"],
 ["Which language do you use for quotes and contracts?","Dans quelle langue rédigez-vous vos soumissions et contrats?"],
 ["Which language do you prefer for quick updates?","Quelle langue préférez-vous pour les suivis rapides?"],
 ["Which language do you use for safety instructions?","Quelle langue utilisez-vous pour les consignes de sécurité?"],
 ["How do you clarify a misunderstood technical term?","Comment clarifiez-vous un terme technique mal compris?"],
 ["How do you handle language choices in group meetings?","Comment gérez-vous le choix de langue en réunion?"],
 ["How involved do you like clients to be?","Quel niveau de participation préférez-vous chez vos clients?"],
 ["How often do you want clients on site?","À quelle fréquence souhaitez-vous voir le client sur place?"],
 ["Do you make small decisions without calling the client?","Prenez-vous de petites décisions sans appeler le client?"],
 ["How do you get approval for changes?","Comment faites-vous approuver les changements?"],
 ["Who usually chooses materials and finishes?","Qui choisit habituellement les matériaux et les finis?"],
 ["Which project size suits your team best?","Quelle taille de projet convient le mieux à votre équipe?"],
 ["Which setting works best for your team?","Dans quel type de maison préférez-vous travailler?"],
 ["When do you usually start in the morning?","À quelle heure commencez-vous généralement le matin?"],
 ["How clean do you leave the site each evening?","Dans quel état laissez-vous le chantier chaque soir?"],
 ["How much noise flexibility do you need?","Quelle marge de manœuvre vous faut-il pour les travaux bruyants?"],
 ["What do you offer clients when price and reliability compete?","Que proposez-vous quand il faut choisir entre prix et fiabilité?"],
 ["What do you recommend when you uncover a problem?","Que proposez-vous si vous découvrez un problème caché?"],
 ["How do you handle a disagreement?","Comment réglez-vous un désaccord?"],
 ["Do you encourage clients to check your references?","Encouragez-vous vos clients à vérifier vos références?"],
 ["Which payment schedule do you offer?","Quel calendrier de paiement proposez-vous?"],
 ["Can clients reach you after 6 pm or on weekends?","Peut-on vous joindre après 18 h ou la fin de semaine?"],
 ["How do you prefer to work with clients?","Quel type de relation préférez-vous avec vos clients?"],
 ["Do you introduce subcontractors to the client?","Présentez-vous les sous-traitants au client?"],
 ["Who confirms the work is complete?","Qui confirme la fin des travaux?"]
];

export function ClaraPreferences({questions, initial, pro, english, save, close, single=false}:Props){
 const [en,language]=useState(english);
 const t=(a:string,b:string)=>en?a:b;
 const list=[...questions].sort((a,b)=>Number(b.code==='priority')-Number(a.code==='priority')||a.display_order-b.display_order);
 const [responded,confirm]=useState(false);
 const [answers,set]=useState(initial);
 const [edit,select]=useState('');
 const [review,show]=useState(false);
 const [busy,lock]=useState(false);
 const [error,fail]=useState(false);
 const [party,celebrate]=useState(false);
 const guard=useRef(false);
 const valid=(q:Question)=>q.answer_options.some(o=>o.code===answers[q.id]);
 const count=list.filter(valid).length;
 const pct=Math.round(100*count/list.length);
 const current=list.find(q=>q.id===edit)??list.find(q=>!valid(q));
 const prompt=(q:Question)=>pro?proQuestions[q.display_order-1]?.[en?0:1]??(en?q.question_en:q.question_fr):
 q.code==='priority'?t('When choosing a pro, what matters most to you?','Quand vous choisissez un pro, quelle est votre priorité?'):en?q.question_en:q.question_fr;
 const label=(q:Question,o:Question['answer_options'][number])=>{
   if(q.code==='priority'){
    if(o.code==='B')return pro?t('Consistent quality and reliable scheduling, at a slightly higher price','Des délais fiables et une qualité constante, à prix un peu plus élevé'):t('A highly reliable pro with quality work, even at a slightly higher price','Un pro très fiable et un travail de qualité, même si ça coûte un peu plus cher');
    if(o.code==='A')return pro?t('Lower prices with more flexibility on dates','Des prix plus bas avec des dates plus flexibles'):t('A lower price, even if the schedule is less predictable','Un prix plus bas, même si les délais sont moins certains');
   }
   return en?o.label_en:o.label_fr;
 };
 async function answer(q:Question,v:string){
   if(guard.current)return;
   guard.current=true;lock(true);fail(false);
   try{
     await save(q.id,v);
     confirm(true);
     set({...answers,[q.id]:v});
     celebrate(!valid(q)&&count+1===list.length);
     if(edit)show(true);
     select('');
   }catch{fail(true)}finally{guard.current=false;lock(false)}
 }
 if(single && !responded && !current)return null;
 if(single && responded && current)return <p role="status" className="my-3 rounded-2xl bg-slate-950 p-4 text-teal-200">
   {t("Thanks! I’ve saved your preference. We’ll pick this up another time.","Merci! J’ai enregistré votre préférence. On reprendra une autre fois.")} · {count}/25 · {pct}%
 </p>;
 return <section className="cp" lang={en?'en':'fr'}>
 <style>{`
 .cp{position:relative;box-sizing:border-box;max-width:480px;margin:20px auto;padding:24px;border-radius:26px;background:radial-gradient(ellipse at 95% 0,#164369,transparent 64%),#071932;color:#f7fbff;font:16px/1.45 system-ui;box-shadow:0 15px 50px #061a3820}
 .cp header,.cp footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 .cp button{font:inherit;cursor:pointer;border:0;background:transparent;color:#6debdc;padding:10px 2px;min-height:44px}
 .cp button:disabled{opacity:.65;cursor:wait}.cp button:focus-visible{outline:3px solid #fed16f}
 .cp .choice{display:flex;align-items:center;gap:10px;color:white;background:#ffffff0a;border:1px solid #ffffff38;text-align:left;border-radius:16px;padding:15px;width:100%;margin:10px 0}
 .cp .choice:hover,.cp .choice[aria-pressed=true]{border-color:#4aead5;background:#24d8c218}
 .cp .choice:before{content:'';flex:0 0 14px;height:14px;border:1px solid #7edbdf;border-radius:50%}
 .cp .choice[aria-pressed=true]:before{background:#4aead5}
 .cp h2{font:bold 24px/1.22 system-ui;letter-spacing:-.5px;margin:16px 0}
 .cp small{display:block;color:#b7cfdf;font-size:14px}.cp b{color:#63efdc}
 .cp .pie{width:62px;height:62px;border-radius:50%;border:2px solid #8beeea80;flex-shrink:0}
 .cp .spark{position:absolute;pointer-events:none;width:6px;height:10px;top:32%;opacity:0;animation:cpPop 1.1s ease-out}
 @keyframes cpPop{0%{opacity:0;transform:translateY(0)}25%{opacity:1;transform:translateY(-62px) rotate(125deg)}100%{opacity:0;transform:translateY(100px) rotate(390deg)}}
 @media(prefers-reduced-motion:reduce){.cp .spark{animation:none}}
 `}</style>
 <header><strong>✦ Clara · {pro?t('Professional','Professionnel'):t('Homeowner','Propriétaire')}</strong>
 <button onClick={()=>language(!en)}>{en?'FR':'EN'}</button></header>
 <div style={{display:'flex',alignItems:'center',gap:16,margin:'16px 0 24px'}}>
 <div role="progressbar" aria-label={t('Profile completion','Profil rempli')} aria-valuenow={pct} className="pie" style={{background:'conic-gradient(#41e9cf '+pct+'%,#294766 0)'}}/>
 <div aria-live="polite"><b>{count} / {list.length} · {pct}%</b><small>{busy?t('Saving…','Enregistrement…'):count?t('Answers saved','Réponses enregistrées'):t('Your preferences','Vos préférences')}</small></div></div>
 {review?<><h2>{t('Your answers','Vos réponses')}</h2>
 <button onClick={()=>show(false)}>← {t('Back','Retour')}</button>
 {list.filter(valid).map(q=><button className="choice" key={q.id} onClick={()=>{select(q.id);show(false);celebrate(false)}}><span>{prompt(q)}<small>{label(q,q.answer_options.find(o=>o.code===answers[q.id])!)}</small></span></button>)}</>:current?<div key={current.id}>
 <small>{edit?t('Edit answer','Modifier ma réponse'):count?t('Let’s pick up where we left off.','On reprend là où on était.') : t('Let me ask you a few questions. One at a time, whenever you’re ready.','Je peux vous poser quelques questions? Une seule réponse suffit pour commencer.')}</small>
 <h2 aria-live="polite">{prompt(current)}</h2>
 {current.answer_options.map(o=><button key={o.code} className="choice" aria-pressed={answers[current.id]===o.code} disabled={busy} onClick={()=>answer(current,o.code)}>{label(current,o)}</button>)}
 {error&&<p role="alert">{t('Couldn’t save. Please choose again.','Échec de l’enregistrement. Réessayez.')}</p>}</div>:
 <div role="status"><h2>{t('All 25 answers saved!','Vos 25 réponses sont enregistrées!')}</h2><p>{t('Your profile is complete. You can change your answers anytime.','Votre profil est complet. Vous pouvez modifier vos réponses en tout temps.')}</p>
 {party&&Array.from({length:24},(_,i)=><i aria-hidden="true" key={i} className="spark" style={{left:5+i*3.8+'%',background:['#5af4d5','#ffbd63','#a69eff'][i%3],animationDelay:i%5*.06+'s'}}/>)}</div>}
 <footer><button disabled={busy} onClick={close}>{current?t('Finish later','Continuer plus tard'):t('Done','Terminer')}</button>
 {!single&&!!count&&!review&&<button disabled={busy} onClick={()=>{show(true);select('');fail(false);celebrate(false)}}>{t('Review answers','Voir mes réponses')}</button>}</footer></section>
}
