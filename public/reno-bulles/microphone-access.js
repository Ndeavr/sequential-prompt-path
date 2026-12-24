// User-triggered microphone permission and recovery; never record during preflight.
(() => {
 const get = id => document.getElementById(id);
 const panel = get('microphoneHelp');
 const status = get('micStatus');
 let pending = false;
 let permissionReady = false;
 const showHelp = message => {
  permissionReady = false;
  panel.hidden = false;
  status.textContent = message;
  get('micCheck').hidden = false;
  get('writeAnswer').open = true;
 };
 window.showMicrophoneHelp = showHelp;
 window.ensureMicrophoneAccess = async () => {
  if (pending) return false;
  if (permissionReady) return true;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
   showHelp('Le micro n’est pas accessible ici. Ouvrez cette page dans Chrome ou Safari, ou continuez par écrit.');
   return false;
  }
  pending = true;
  get('micCheck').disabled = true;
  status.textContent = 'Si une demande apparaît, choisissez Autoriser pour parler à Clara.';
  let stream;
  try {
   stream = await navigator.mediaDevices.getUserMedia({audio:true});
   permissionReady = true;
   panel.hidden = true;
   get('feedback').textContent = '';
   status.textContent = 'Micro autorisé. Vous pouvez répondre à Clara.';
   return true;
  } catch (error) {
   const message = error.name === 'NotAllowedError' || error.name === 'SecurityError'
    ? 'Le micro n’est pas autorisé dans cette fenêtre. Suivez les étapes ci-dessous, puis réessayez.'
    : error.name === 'NotFoundError'
    ? 'Aucun microphone détecté. Vérifiez votre appareil ou continuez par écrit.'
    : 'Le micro est indisponible. Fermez les autres applications qui l’utilisent, puis réessayez.';
   showHelp(message);
   return false;
  } finally {
   stream?.getTracks().forEach(track => track.stop());
   pending = false;
   get('micCheck').disabled = false;
  }
 };
 const resume = () => {
  if (pending || get('voice').disabled) return;
  permissionReady = false;
  get('voice').click();
 };
 get('micCheck').textContent = 'Activer le micro';
 get('micCheck').hidden = false;
 get('micCheck').onclick = resume;
 get('retryMicrophone').onclick = resume;
 get('useTextInstead').onclick = () => {
  panel.hidden = true;
  get('writeAnswer').open = true;
  get('answer').focus();
 };
 get('copyMicrophoneLink').onclick = async () => {
  const link = get('microphonePageLink');
  link.hidden = false;
  link.value = location.origin + location.pathname;
  try { await navigator.clipboard.writeText(link.value); status.textContent = 'Lien copié. Collez-le dans Chrome ou Safari pour ouvrir cette page.'; }
  catch { link.focus(); link.select(); status.textContent = 'Sélectionnez et copiez ce lien, puis ouvrez-le dans Chrome ou Safari.'; }
 };
 // A browser permission change does not start recording without a new user action.
 navigator.permissions?.query({name:'microphone'}).then(permission => {
  permission.onchange = () => {
   permissionReady = false;
   if (permission.state === 'granted') status.textContent = 'Micro autorisé. Touchez Activer le micro pour reprendre.';
  };
 }).catch(() => {});
})();
