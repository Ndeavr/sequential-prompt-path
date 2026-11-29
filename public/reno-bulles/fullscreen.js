// Fullscreen must be requested directly from a visitor's gesture.
(() => {
 const button = document.getElementById('fullscreenToggle');
 const message = document.getElementById('fullscreenMessage');
 const root = document.documentElement;
 const active = () => document.fullscreenElement || document.webkitFullscreenElement;
 function sync() {
  const expanded = Boolean(active());
  button.setAttribute('aria-pressed', String(expanded));
  const label = expanded ? 'Quitter le plein écran' : 'Agrandir l’écran';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.querySelector('path').setAttribute('d', expanded
   ? 'M3 8h5V3m8 0v5h5M8 21v-5H3m18 0h-5v5'
   : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');
 }
 message.querySelector('button').onclick = () => { message.hidden = true; button.focus(); };
 button.onclick = async () => {
  message.hidden = true;
  try {
   if (active()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    await exit.call(document);
   } else if (root.requestFullscreen) {
    await root.requestFullscreen({ navigationUI: 'hide' });
   } else if (root.webkitRequestFullscreen) {
    await root.webkitRequestFullscreen();
   } else {
    throw new Error('unsupported');
   }
   sync();
  } catch {
   message.querySelector('span').textContent = 'Le plein écran n’est pas disponible dans cette fenêtre. Ouvrez Réno-Bulles dans votre navigateur ou ajoutez-le à votre écran d’accueil depuis le menu du navigateur.';
   message.hidden = false;
   sync();
  }
 };
 document.addEventListener('fullscreenchange', sync);
 document.addEventListener('webkitfullscreenchange', sync);
 sync();
})();
