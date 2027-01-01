/** ISR inbound appointment pilot. No private account access and no calendar writes here.
 * Live transport requires the explicitly enabled server-side booking port, which
 * verifies territory, fresh Google availability, booking rules and calendar write.
 */
import type { Lang, SmsConversation } from "./claraSmsRouter.ts";
export type IsrSlot = { id: string; label: string };
export type IsrRequest = { phone: string; service: string; city: string; address: string; name: string };
export interface IsrBookingPort {
  slots(request: IsrRequest, lang: Lang): Promise<IsrSlot[]>;
  confirm(request: IsrRequest, slotId: string, idempotencyKey: string): Promise<"confirmed" | "unavailable" | "uncertain">;
}
type State = { step: "service" | "city" | "address" | "name" | "slot" | "done" | "review"; service?: string; city?: string; address?: string; name?: string; slots?: IsrSlot[]; offeredAt?: number; updated: number; uncertain?:boolean; };
const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[.!?]+$/, "");
export const isrEntry = (x: string) => /^(?:isr)(?: (?:fr|en|rendez-vous|appointment))?$/.test(fold(x));
export const isrLanguage = (x: string): Lang | null => /^isr en$|^english(?: please)?$|^in english$|^en anglais$/.test(fold(x)) ? "en" : /^isr fr$|^francais$|^en francais$|^french please$/.test(fold(x)) ? "fr" : null;
const L = {
 fr: {service:"Bonjour, ici Clara pour Isolation Solution Royal (ISR). Inspection gratuite de 60 min. Votre besoin? 1) Isolation du grenier 2) Vermiculite/moisissure 3) Ventilation du grenier 4) Autre. Répondez 1-4.",city:"Dans quelle ville se trouve la propriété?",address:"Quelle est l'adresse complète de la propriété (rue et code postal)? Ces renseignements servent à organiser votre rendez-vous avec ISR.",name:"À quel nom dois-je préparer le rendez-vous?",slot:"Choisissez un créneau pour autoriser ISR à vous contacter au sujet de cette inspection gratuite :",review:"Je ne peux pas confirmer de rendez-vous pour le moment. Votre demande nécessite une vérification par l'équipe. Aucun rendez-vous confirmé.",unsupported:"Ce besoin doit être vérifié par l'équipe ISR. Aucun rendez-vous confirmé.",done:"Ce parcours est terminé. Pour une nouvelle demande, textez ISR.",expired:"Les créneaux ont expiré. Textez ISR pour recommencer.",bad:"Je n'ai pas compris. ",sim:"SIMULATION — ",confirmed:"Rendez-vous ISR confirmé : ",unavailable:"Ce créneau n'est plus disponible. Textez ISR pour recommencer.",ack:"Pour continuer, répondez à la question précédente. ",uncertain:"Je ne peux pas vérifier la confirmation. Ne recommencez pas : l’équipe doit vérifier votre demande."},
 en: {service:"Hi, Clara here for Isolation Solution Royal (ISR). Free 60-min inspection. What do you need? 1) Attic insulation 2) Vermiculite/mold 3) Attic ventilation 4) Other. Reply 1-4.",city:"Which city is the property in?",address:"What is the full property address (street and postal code)? This information is used to arrange your ISR appointment.",name:"What name should I use for the appointment?",slot:"Choose a time to authorize ISR to contact you about this free inspection:",review:"I cannot confirm an appointment right now. Your request needs team review. No appointment confirmed.",unsupported:"The ISR team needs to review this request. No appointment confirmed.",done:"This request is complete. Text ISR for a new request.",expired:"The times have expired. Text ISR to start again.",bad:"I didn't understand. ",sim:"SIMULATION — ",confirmed:"ISR appointment confirmed: ",unavailable:"That time is no longer available. Text ISR to start again.",ack:"To continue, answer the previous question. ",uncertain:"I cannot verify the confirmation. Please do not book again: the team must review your request."}
} as const;
export function hasIsr(c: SmsConversation) { return typeof c.facts.isr_pilot === "string"; }
export function clearIsr(c: SmsConversation) { delete c.facts.isr_pilot; }
export async function runIsr(c: SmsConversation, body: string, now: Date, port: IsrBookingPort | undefined, dryRun: boolean) {
 const ts=now.getTime(), t=L[c.lang], f=fold(body);
 let s: State = {step:"service",updated:ts};
 try { if (hasIsr(c)) s=JSON.parse(c.facts.isr_pilot); } catch { /* restart safely */ }
 const finish=(action:string,reply:string,review=false)=>{ s.updated=ts; c.facts.isr_pilot=JSON.stringify(s); return {action,reply:(dryRun?t.sim:"")+reply,review}; };
 const fail=()=>{s={step:"review",updated:ts}; return finish("isr_needs_review",t.review,true);};
 const question=()=>s.step==="service"?t.service:s.step==="city"?t.city:s.step==="address"?t.address:s.step==="name"?t.name:s.step==="slot"?t.slot+" "+(s.slots??[]).map((x,i)=>`${i+1}) ${x.label}`).join(" | "):t.done;
 if (!port) return fail(); // fail closed without an explicitly wired port
 if (s.uncertain) return finish("isr_needs_review",t.uncertain,true);
 if (isrEntry(body)) {s={step:"service",updated:ts}; return finish("isr_service",t.service);}
 if (ts-s.updated>24*60*60*1000) {s={step:"review",updated:ts};return finish("isr_expired",t.expired);}
 if (isrLanguage(body)) return finish("isr_language",question());
 if (s.step==="done" || s.step==="review") return finish("isr_complete",t.done);
 if (s.step==="service") {
   const service=({"1":"attic_insulation","2":"vermiculite_mold","3":"attic_ventilation"} as Record<string,string>)[f];
   if (f==="4" || /(?:basement|sous.sol|spray foam|urethane|mur|wall|flat roof|toit plat)/.test(f)) {s={step:"review",updated:ts};return finish("isr_unsupported",t.unsupported,true);}
   if(!service) return finish("isr_retry",t.bad+t.service);
   s.service=service;s.step="city";return finish("isr_city",t.city);
 }
 if (s.step==="city") {
   if (!/^[\p{L}][\p{L} .’'-]{1,79}$/u.test(body.trim())) return finish("isr_retry",t.city);
   s.city=body.trim();s.step="address";return finish("isr_address",t.address);
 }
 if (s.step==="address") {
   if(!/\d/.test(body)||!/[A-Z]\d[A-Z] ?\d[A-Z]\d/i.test(body)||body.length>200) return finish("isr_retry",t.address);
   s.address=body.trim();s.step="name";return finish("isr_name",t.name);
 }
 if(s.step==="name"){
   if(!/^[\p{L}][\p{L} .’'-]{1,119}$/u.test(body.trim()))return finish("isr_retry",t.name);
   s.name=body.trim();
   const request={phone:c.phone,service:s.service!,city:s.city!,address:s.address!,name:s.name};
   try {
     const slots=(await port.slots(request,c.lang)).filter(x=>x.id&&x.label&&x.label.length<=48).slice(0,3);
     if(!slots.length)return fail();
     s.slots=slots;s.offeredAt=ts;s.step="slot";return finish("isr_slots",question());
   }catch{return fail();}
 }
 if(s.step==="slot"){
   if(ts-(s.offeredAt??0)>15*60*1000){s={step:"review",updated:ts};return finish("isr_expired",t.expired);}
   const pick=/^[1-3]$/.test(f)?s.slots?.[Number(f)-1]:undefined;
   if(!pick)return finish("isr_retry",question());
   try {
     const status=await port.confirm({phone:c.phone,service:s.service!,city:s.city!,address:s.address!,name:s.name!},pick.id,`isr:${c.key}:${s.offeredAt}`);
     if(status==="confirmed"){s={step:"done",updated:ts};return finish(dryRun?"isr_simulated_confirmed":"isr_confirmed",t.confirmed+pick.label);}
     if(status==="unavailable"){s={step:"review",updated:ts};return finish("isr_slot_unavailable",t.unavailable);}
     s={step:"review",updated:ts,uncertain:true};return finish("isr_needs_review",t.uncertain,true);
   }catch{s={step:"review",updated:ts,uncertain:true};return finish("isr_needs_review",t.uncertain,true);}
 }
 return fail();
}
/** Only in-memory, deterministic fake slots; no calendar API or database access. */
export function isrSimulationPort(now:()=>Date): IsrBookingPort {
 return {
   async slots(r, lang) {
     if(!/^(montreal|laval|terrebonne|repentigny)$/.test(fold(r.city)))return [];
     const date=new Date(now().getTime()+48*60*60*1000);
     const label=new Intl.DateTimeFormat(lang==="fr"?"fr-CA":"en-CA",{timeZone:"America/Toronto",month:"short",day:"numeric"}).format(date);
     return [11,13,15].map(h=>({id:`mock-${date.toISOString().slice(0,10)}-${h}`,label:`${label} ${h}:00`}));
   },
   async confirm(_request,slot){return slot.startsWith("mock-")?"confirmed":"uncertain";}
 };
}
