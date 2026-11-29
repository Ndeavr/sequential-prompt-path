// Narrow scope; no cache of conversations, profiles, tokens, payments or APIs.
if('serviceWorker' in navigator && location.pathname.startsWith('/reno-bulles/')){
 navigator.serviceWorker.register('/reno-bulles/sw.js',{scope:'/reno-bulles/',updateViaCache:'none'}).then(reg=>{
  reg.update().catch(()=>{});
 }).catch(()=>{});
}
