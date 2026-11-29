// Adapt the existing visual app to UNPRO's server-side gateway. No provider secrets.
(()=>{const original=window.fetch.bind(window);window.fetch=(input,init={})=>{
 const url=typeof input==='string'?new URL(input,location.href):null;
 if(!url||url.origin!==location.origin||!url.pathname.startsWith('/api/reno-bulles/'))return original(input,init);
 const headers=new Headers(init.headers);headers.set('apikey',"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk");if(!headers.has('Authorization'))headers.set('Authorization','Bearer '+"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk");
 return original("https://clmaqdnphbndvmmqvpff.supabase.co/functions/v1/reno-bulles-gateway"+'?route='+encodeURIComponent(url.pathname.split('/').pop())+ '&'+url.searchParams.toString(),{...init,headers});
};})();
