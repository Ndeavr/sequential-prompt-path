// Localize the shared static shell only inside the English campaign iframe.
// Preserve user replies, form values, contractor names and action identifiers.
(()=>{
 const resume=window.frameElement?.dataset.resume;
 if(!resume||new URL(resume,location.origin).searchParams.get('lang')!=='en')return;
 document.documentElement.lang='en-CA';
 const labels=new Map(Object.entries({
 'Navigation principale':'Main navigation','Accueil':'Home','Rendez-vous':'Appointments','Mon profil UNPRO':'My UNPRO profile',
 'Partager les résultats':'Share results','Chargement des entrepreneurs…':'Loading contractors…',
 'Clara recherche un entrepreneur compatible…':'Clara is looking for a suitable contractor…',
 'La recherche se précise avec vos réponses.':'Your answers help narrow the search.',
 'Recommandé par Clara':'Recommended by Clara','Consulter la fiche':'View profile',
 'Revoir les alternatives':'See other options','Revenir à la sélection':'Back to selection',
 'La voix est momentanément indisponible. Touchez Démarrer Clara pour réessayer, ou répondez par écrit.':'Audio is temporarily unavailable. Tap Start Clara to retry or type your answer.',
 'Son':'Sound','Muet':'Muted','Activer la voix de Clara':'Unmute Clara','Couper la voix de Clara':'Mute Clara',
 'Écouter Clara':'Listen to Clara','Parler à Clara':'Talk to Clara','Démarrer Clara':'Start Clara',
 'Clara vous répond…':'Clara is speaking…','Clara réfléchit…':'Clara is thinking…','Clara prépare sa réponse…':'Preparing audio…',
 'Écrire à Clara':'Message Clara','Écrire ma réponse':'Type my answer','Écrire':'Type','Envoyer':'Send',
 'Répondre à Clara':'Reply to Clara','Répondez à Clara…':'Reply to Clara…','Répondez à Clara...':'Reply to Clara…',
 'Mettre en pause':'Pause','Reprendre la conversation':'Resume conversation','Retour':'Back',
 'Nouvelle recherche':'New search','Réinitialiser':'Reset','Comment ça marche':'How it works',
 'Questions fréquentes':'FAQ','Je suis un pro':'I’m a contractor','Partager':'Share','Explorer':'Explore',
 'Recherche':'Search','RDV':'Appointments','Favoris':'Favourites','Compte':'Account','Aide Réno-Bulles':'Réno-Bulles help',
 'Marche arrière · Question précédente':'Back to previous question','Question précédente':'Previous question',
 'Agrandir l’écran':'Enter full screen','Quitter le plein écran':'Exit full screen','Réduire l’écran':'Exit full screen',
 'Clara précise votre projet pour trouver le bon pro.':'Clara is gathering details to find the right contractor.',
 'Clara. Touchez la bulle ou appuyez sur Entrée pour parler.':'Clara. Tap the bubble or press Enter to speak.',
 'Réponse de Clara. Faites défiler pour lire; touchez pour suspendre le défilement automatique.':'Clara’s reply. Scroll to read or tap to pause scrolling.',
 'Touchez Écouter Clara pour entendre sa réponse.':'Tap Listen to Clara to hear her reply.',
 'Tester le micro':'Test microphone','Ouverture du micro…':'Starting microphone…','Je vous écoute · terminer':'Listening · finish',
 'Je vous écoute…':'Listening…','Les fiches sont momentanément indisponibles.':'Profiles are temporarily unavailable.',
 'Réessayer':'Try again','Réessayez.':'Please try again.','Continuer':'Continue','Se connecter':'Sign in',
 'Adresse du projet':'Project address','Votre propriété':'Your property','Compléter mon nom':'Add my name',
 'Est-ce la bonne adresse?':'Is this the right address?','Changer d’adresse':'Change address',
 'Adresse (numéro et rue)':'Street address','Ville':'City','Code postal':'Postal code',
 'Créer ma fiche propriété':'Add my property','Créez votre fiche propriété':'Add your property',
 'Enregistrement…':'Saving…','Indiquez la ville.':'Enter your city.',
 'Indiquez le numéro civique et la rue (une ville seule ne suffit pas).':'Enter the street number and street name.',
 'Code postal invalide (ex. H2Y 1H1).':'Enter a postal code such as H2Y 1H1.',
 'La fiche n’a pas été enregistrée. Vos informations sont conservées : réessayez.':'Couldn’t save your property. Your details are still here. Please try again.',
 'Pour quelle propriété souhaitez-vous ces travaux?':'Which property is this for?','Choisir ma propriété':'Choose my property',
 'Je cherche l’entrepreneur le plus compatible avec votre projet.':'I’m looking for the best contractor for your project.',
 'Je n’ai pas trouvé d’entrepreneur admissible pour votre projet pour le moment.':'I couldn’t find an eligible contractor for your project right now.',
 'Réessayer la recherche':'Try again','Présenter une nouvelle demande':'Start a new request',
 'Votre projet est conservé. Voulez-vous présenter une nouvelle demande? Bonne fin de semaine!':'Your project has been saved. Would you like to start another request?',
 'La recherche est momentanément indisponible. Votre projet est conservé.':'Search is temporarily unavailable. Your project has been saved.',
 'La conversation est momentanément indisponible. Votre réponse est conservée : réessayez.':'Chat is temporarily unavailable. Your answer is still here. Please try again.',
 'Votre réponse est conservée : vous pouvez réessayer.':'Your answer is still here. You can try again.',
 'Clara a besoin d’un instant. Votre réponse est conservée.':'Clara needs a moment. Your answer is still here.'
 }));
 const attributes=['title','placeholder','aria-label','alt'];
 function translate(node){
  if(node.nodeType===3){
   const key=node.data.trim();
   if(labels.has(key))node.data=node.data.replace(key,labels.get(key));
   return;
  }
  if(node.nodeType!==1||node.matches('script,style,textarea,#transcript'))return;
  for(const attr of attributes){
   const value=node.getAttribute(attr);
   if(labels.has(value))node.setAttribute(attr,labels.get(value));
  }
  node.childNodes.forEach(translate);
 }
 translate(document.body);
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='childList')record.addedNodes.forEach(translate);
   else translate(record.target);
  }
 }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:attributes});
})();
