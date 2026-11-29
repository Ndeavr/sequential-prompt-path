const registrationInput=document.getElementById('registrationLink');
document.getElementById('copyRegistration').onclick=async()=>{
 try{await navigator.clipboard.writeText(registrationInput.value);document.getElementById('registrationStatus').textContent='Lien copié. Ouvrez-le dans Chrome ou Safari.';}
 catch{registrationInput.focus();registrationInput.select();document.getElementById('registrationStatus').textContent='Maintenez le lien sélectionné pour le copier.';}
};
