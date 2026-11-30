// Network only. Updates activate after existing windows close; never force reload a conversation.
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||event.request.mode!=='navigate'||u.origin!==self.location.origin||!u.pathname.startsWith('/reno-bulles/'))return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><meta charset="utf-8"><title>Réno-Bulles</title><body style="background:#10171d;color:#F5F8FF;font:20px system-ui;padding:32px"><h1>Réno-Bulles</h1><p>Reconnectez-vous à Internet pour retrouver Clara et les entrepreneurs.</p><a style="color:#A9BCDF" href="/reno-bulles/">Réessayer</a></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
