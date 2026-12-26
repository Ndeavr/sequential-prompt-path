(() => {
const stock=document.querySelector('#stock');
const checkout=document.querySelector('[data-pioneer-checkout]');
const original=checkout?.textContent;
const paymentURL=checkout?.href;
let pending=false;
async function refresh(){
 if(pending || document.hidden)return;
 pending=true;
 try{
  const response=await fetch('https://clmaqdnphbndvmmqvpff.supabase.co/rest/v1/rpc/pioneer_ten_year_remaining',{
   method:'POST',headers:{apikey:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk','Content-Type':'application/json'},
   body:'{}',cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error();
  const n=await response.json();
  if(!Number.isInteger(n)||n<0||n>49)throw Error();
  stock.textContent=document.documentElement.lang.startsWith('en') ? (n===0?'Sold out.':n+' of 50 spots left.') : n===0?'Complet.':n===1?'1 place restante sur 50.':''+n+' places restantes sur 50.';
  if(!checkout)return;
  checkout.textContent=n===0?'Voir les autres formules':original;
  checkout.href=n===0?'/entrepreneurs':paymentURL;
 }catch{
  if(!checkout)return;
  stock.textContent='Disponibilité à confirmer sur Stripe.';
  if(checkout.href===paymentURL) checkout.textContent=original;
 }finally{pending=false}
}
refresh();
setInterval(refresh,60000);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('pageshow',refresh);
})();
