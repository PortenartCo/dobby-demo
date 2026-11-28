/* Stitch 19 access views inside the existing Family router and native Auth client. */
window.DobbyAccess = (() => {
  'use strict';
  const views = new Set(['access','access-welcome','access-auth','access-profile','access-create','access-join','access-confirmation','access-unavailable']);
  const E = window.DobbyFamilyStitchEngine;
  let incoming = window.DobbyAccessEntry?.consume();
  const model = import('./access-flow.mjs');
  const pendingKey = 'v7-incoming-invitation', recoveryKey='v7-access-recovery';
  let context, initialized, operation, unsubscribe, invitationToken = '', invitationType='generic', invitation = null;
  let callbackError = '', contextRefreshError = '', recovery = false, lastUser = null, loggingOut = false, invitationSwitch = null;
  const api = () => E.win().DobbyFamilyUI;
  const account = () => api().access;
  const state = () => account().state();
  const actorToken = (value=state()) => JSON.stringify([value.userId||null,value.householdId||null,value.memberId||null]);
  function assertActor(expected) {if(actorToken()!==expected)throw Error('Le compte ou le foyer a changé. Rechargez le formulaire avant de continuer.');}
  const el = (tag, text = '', className = '') => Object.assign(document.createElement(tag), {textContent:text,className});
  function button(text, action, secondary = false) {
    const b = el('button',text,secondary?'access-button access-secondary':'access-button');
    b.type='button'; b.dataset.accessControl=''; b.onclick=event=>{event.preventDefault();void run(action,event.currentTarget.closest('dialog'));}; return b;
  }
  function status(text, error = false, scope = document) {
    const target=(scope||document).querySelector('[data-access-status]'); if(!target)return;
    target.textContent=text; target.dataset.error=String(error); target.hidden=!text;
  }
  function publicError(error) {
    // Report only fixed stages/statuses and known Auth reasons. Server text may
    // contain account details and must never become a support diagnostic.
    const stage=error?.stage,code=error?.code;
    const http=Number.isInteger(error?.status)&&error.status>=100&&error.status<=599?String(error.status):'INDISPONIBLE';
    if(code==='DOBBY_AUTH_SESSION_CHANGED')return 'Votre session a changé dans un autre onglet. Rechargez cette page avant de continuer.';
    if(stage==='auth'){
      if(code==='invalid_credentials')return 'L’adresse e-mail ou le mot de passe n’a pas été reconnu. Référence : CONNEXION-'+http+'-IDENTIFIANTS.';
      if(code==='email_not_confirmed')return 'Votre adresse e-mail doit être confirmée avant la connexion. Référence : CONNEXION-'+http+'-EMAIL.';
      if(error?.status===429)return 'Trop de tentatives de connexion. Patientez avant de réessayer. Référence : CONNEXION-429.';
      return 'Le service de connexion n’a pas confirmé la demande. Référence : CONNEXION-'+http+'.';
    }
    if(stage==='context')return 'Le serveur n’a pas permis de vérifier l’accès au foyer. Référence : FOYER-'+http+'.';
    if(error?.message==='Ce navigateur conserve les données locales d’un autre foyer. Utilisez un profil de navigateur distinct.')return 'Ce navigateur conserve les données d’un autre foyer. Ouvrez DOBBY dans un profil de navigateur distinct. Référence : FOYER-LOCAL-AUTRE.';
    if(error?.message==='Le registre familial contient des modifications locales en attente ou un conflit.')return 'Le registre familial local contient une opération en cours ou un conflit. Vos données sont conservées. Référence : FOYER-LOCAL-ATTENTE.';
    if(error?.message==='Un registre familial local existe déjà. Comparez et sauvegardez ses données avant de rejoindre le foyer.')return 'Des données familiales locales doivent être examinées avant d’ouvrir ce foyer. Référence : FOYER-LOCAL-EXISTANT.';
    if(/adresse e.mail valide/i.test(error?.message||''))return 'Indiquez une adresse e-mail valide.';
    if(/réseau|network|fetch/i.test(error?.message||''))return 'La connexion est interrompue. Votre saisie est conservée ; réessayez.';
    if(/compte.*changé|foyer.*changé|contexte/i.test(error?.message||''))return 'Le compte ou le foyer a changé. Reconnectez-vous avant de continuer.';
    if(error?.status===401||error?.status===403)return 'La connexion ou l’accès au foyer n’a pas été confirmé. Vérifiez vos informations.';
    return 'L’action n’a pas pu être confirmée. Votre saisie est conservée ; réessayez.';
  }
  async function run(action, scope = null) {
    if(operation)return operation;
    operation=Promise.resolve().then(async()=>{
      const main=scope||context?.main;
      const controls=new Map(main?[...main.querySelectorAll('button,input,select,textarea')].map(control=>[control,control.disabled]):[]);
      if(main){main.setAttribute('aria-busy','true');for(const control of controls.keys())control.disabled=true;}
      status('Vérification en cours…',false,main);
      try { await action(); if((main||document).querySelector('[data-access-status]')?.textContent==='Vérification en cours…')status('',false,main); }
      catch(error) { status(publicError(error),true,main); }
      finally { if(main?.isConnected){main.removeAttribute('aria-busy');for(const[control,disabled]of controls)if(control.isConnected)control.disabled=disabled;} }
    }).finally(()=>operation=null);
    return operation;
  }
  function field(form, label, name, {type='text',value='',required=false,maxLength=100,autocomplete}={}) {
    const wrapper=el('label','','access-field'),copy=el('span',label),input=el('input');
    input.name=name;input.type=type;input.value=value;input.required=required;input.maxLength=maxLength;
    if(autocomplete)input.autocomplete=autocomplete;
    wrapper.append(copy,input);form.append(wrapper);return input;
  }
  function submit(form,label,action) {
    const b=el('button',label,'access-button');b.type='submit';b.dataset.accessControl='';form.append(b);
    form.onsubmit=event=>{event.preventDefault();event.stopImmediatePropagation();if(form.reportValidity())void run(action);};return b;
  }
  function image(src,alt) { const img=el('img');img.src=src;img.alt=alt;img.decoding='async';return img; }
  function shell(title,subtitle,{art=true}={}) {
    const main=context.main;main.replaceChildren();main.className='access-main';main.dataset.accessView=context.ui.view;
    document.body.dataset.accessActive='true';document.body.dataset.familyView=context.ui.view;
    const header=el('div','','access-brand');header.append(el('span','✦','access-star'),el('span','DOBBY'));
    const grid=el('div','','access-layout'),copy=el('section','','access-content'),heading=el('h1',title);
    heading.tabIndex=-1;copy.append(el('p','LE GRIMOIRE DU FOYER','access-kicker'),heading,el('p',subtitle,'access-intro'));
    const message=el('p','','access-status');message.dataset.accessStatus='';message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.hidden=true;
    copy.append(message);
    if(art){const visual=el('aside','','access-visual');visual.append(image('./assets/onboarding/ritual-hearth-original.png','Dobby vous accueille auprès de la cheminée'));grid.append(visual);}
    grid.append(copy);main.append(header,grid);return copy;
  }
  async function rememberInvitation(value) {
    const {invitationReference}=await model,reference=invitationReference(value);
    invitationToken=reference.token;invitationType=reference.type;invitation=null;
    const pending={token:invitationToken,...(invitationType==='child-account'?{type:invitationType}:{}),userId:state().userId||null};
    await api().updateMeta(pendingKey,saved=>
      saved?.token===pending.token&&saved.type===pending.type&&saved.userId===pending.userId?saved:pending);
  }
  async function clearInvitation(expected={token:invitationToken,type:invitationType,userId:state().userId||null},expectedActor=null) {
    let matched=false;
    await api().updateMeta(pendingKey,saved=>{
      if(expectedActor&&actorToken()!==expectedActor)return saved;
      if(saved&&(saved.token!==expected.token||(saved.type||'generic')!==(expected.type||'generic')||saved.userId&&saved.userId!==expected.userId))return saved;
      matched=true;return null;
    });
    if(matched&&(state().userId||null)===expected.userId&&invitationToken===expected.token&&invitationType===(expected.type||'generic')){invitationToken='';invitationType='generic';invitation=null;}
    return matched;
  }
  async function switchChildAccount(expected) {
    assertActor(expected.actor);
    if(invitationToken!==expected.token||invitationType!=='child-account')throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
    invitationSwitch=expected;
    loggingOut=true;
    try {
      await account().logout();
      const signedOut=()=>!state().userId&&!api().connectionState?.().userId;
      let retained=false;
      await api().updateMeta(pendingKey,saved=>{
        if(!signedOut()||saved?.token!==expected.token||saved.type!=='child-account'||saved.userId&&saved.userId!==expected.userId)return saved;
        retained=true;
        return {...saved,userId:null};
      });
      if(!signedOut())throw Error('Le compte a changé. Reconnectez-vous avant de continuer.');
      if(!retained)throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
      invitationToken=expected.token;invitationType='child-account';
      await go('access-join');
    } finally {invitationSwitch=null;loggingOut=false;}
  }
  async function resumeHousehold() {
    const pending={token:invitationToken,type:invitationType,userId:state().userId||null};
    if(!pending.userId)throw Error('Connexion requise.');
    status('Vérification de votre accès au foyer…');
    const saved=await api().meta(pendingKey);
    const savedHousehold=saved?.token===pending.token&&saved.userId===pending.userId?saved.householdId:null;
    const expectedHousehold=savedHousehold||(invitation?.status==='valid'?invitation.household.id:null);
    const fresh=await account().refresh();
    if(fresh.userId!==pending.userId||state().userId!==pending.userId)throw Error('Le compte a changé. Reconnectez-vous avant de continuer.');
    if(fresh.phase!=='active'||!fresh.authenticated||!fresh.verified||!fresh.householdId||!fresh.memberId){
      status('Votre accès au foyer n’a pas été confirmé. Si le lien est toujours valide, réessayez de rejoindre ce foyer.',true);
      return;
    }
    if(expectedHousehold&&fresh.householdId!==expectedHousehold){
      status('Le compte connecté est rattaché à un autre foyer. Vérifiez le compte utilisé avec cette invitation.',true);
      return;
    }
    const {destination}=await model;
    await completeInvitation(pending,fresh,destination(fresh,{invitationPending:false}));
  }
  async function checkTraverse(url) {
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
    try {
      const response=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
      return response.ok&&response.headers.get('content-type')?.includes('text/html')&&
        /\bdata-dv7-screen=["']traverse["']/.test(await response.text());
    }catch{return false;}
    finally{clearTimeout(timeout);}
  }
  async function completeInvitation(pending,joined,destination='traverse') {
    const owner=actorToken(joined);
    assertActor(owner);
    status('Accès au foyer confirmé. Ouverture de DOBBY…');
    // An already confirmed membership can open the Family screen using the
    // running native engine if the standalone entry cannot be reached.
    if(destination==='traverse'&&pending.type==='generic'&&!await checkTraverse(new URL('./traverse.html',location.href)))destination='salon';
    assertActor(owner);
    if(invitationToken!==pending.token||!await clearInvitation(pending,owner))throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
    assertActor(owner);
    const opened=await go(destination);
    if(destination==='salon'&&opened!==true)throw Error('Le foyer confirmé ne peut pas être affiché actuellement.');
  }
  function invitationInput(value) {
    const text=String(value||'').trim();
    if(text.startsWith('child:'))return text;
    try {const url=new URL(text);return url.searchParams.get('invite')||url.searchParams.get('invitation')||'';}
    catch {return text;}
  }
  async function initialize() {
    if(initialized)return initialized;
    initialized=(async()=>{
      await window.DobbyRegister.until(()=>!!api()?.connectionState?.().ready);
      await account().ready;
      if(incoming?.providerError){
        callbackError='Ce lien n’est plus valide. Connectez-vous ou demandez un nouveau lien.';
        try {await account().refresh();}catch {}
      } else if(incoming?.callbackURL){
        try {const {canonicalAuthCallback}=await model;const result=await account().confirmFromURL(canonicalAuthCallback(incoming.callbackURL,location.href));recovery=!!(result.recovery||incoming.recovery);}
        catch {callbackError='Ce lien de confirmation ne peut plus être utilisé ici. Connectez-vous ou demandez un nouveau lien.';try {await account().refresh();}catch {}}
      } else {try {await account().refresh();}catch {contextRefreshError='La connexion au foyer n’a pas pu être vérifiée. Réessayez.';}}
      // Restore only after Auth/context refresh: the initial facade may still be blank.
      const saved=await api().meta(pendingKey),owner=state().userId;
      if(saved?.token&&(!saved.userId||saved.userId===owner)){invitationToken=saved.token;invitationType=saved.type==='child-account'?'child-account':'generic';}
      else if(saved?.userId&&saved.userId!==owner)await clearInvitation({token:saved.token,type:saved.type||'generic',userId:saved.userId});
      if(incoming?.invitation)await rememberInvitation(incoming.invitation);
      const recoveryRecord=await api().meta(recoveryKey);
      if(recovery&&owner)await api().putMeta(recoveryKey,{userId:owner});
      else recovery=!!(owner&&recoveryRecord?.userId===owner);
      incoming=null;
      lastUser=state().userId;
      unsubscribe=account().subscribe?.(next=>{
        if(lastUser&&next.userId!==lastUser){
          const previous={token:invitationToken,type:invitationType,userId:lastUser};
          invitationToken='';invitationType='generic';invitation=null;
          if(invitationSwitch?.userId!==lastUser||next.userId)void clearInvitation(previous);
          recovery=false;void api().putMeta(recoveryKey,null);
          if(!loggingOut&&!(operation&&context?.ui.view==='access-auth')){
            // This subscriber is invoked by the iframe. Resolve the target in the V7 document.
            window.location.replace(new URL('./famille.html#access',window.location.href).href);
          }
        }
        lastUser=next.userId;
      });
    })();
    return initialized;
  }
  async function go(view,values={}) {
    if(view==='traverse'){location.replace('./traverse.html');return;}
    if(view==='ritual'){location.replace('./famille.html#onboarding-ritual?entry=session');return;}
    if(window.DobbyFamilyStitch?.ready)return window.DobbyFamilyStitch.open(view,values);
    const params=new URLSearchParams(values.mode?{mode:values.mode}:{});
    location.replace('./famille.html#'+view+(params.size?'?'+params:''));
  }
  async function next() {
    const {destination}=await model;
    const current=state(),owner=actorToken(current),token=invitationToken,type=invitationType;
    if(token&&current.userId){
      let matched=false;
      await api().updateMeta(pendingKey,saved=>{
        if(actorToken()!==owner||saved?.token!==token||(saved.type||'generic')!==type||saved.userId&&saved.userId!==current.userId)return saved;
        matched=true;
        return {...saved,userId:current.userId};
      });
      assertActor(owner);
      if(!matched||invitationToken!==token||invitationType!==type)throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
    }
    await go(destination(current,{invitationPending:!!invitationToken,invitationType}));
  }
  async function prepare(view) {
    await initialize();
    if(view==='access-join'&&invitationToken){try {invitation=await account()[invitationType==='child-account'?'previewChildInvitation':'previewInvitation'](invitationToken);}catch {invitation=null;}}
  }
  function welcome() {
    const copy=shell('Bienvenue dans DOBBY','Dobby vous ouvre les portes du Logis.');
    context.main.classList.add('access-welcome');
    const actions=el('div','','access-welcome-actions');
    const discovery=window.DobbyPWA?.discoveryLink('welcome','access-button');
    if(discovery)actions.append(discovery);
    const accountActions=el('div','','access-account-actions');
    accountActions.append(
      button('Créer mon compte',()=>go('access-auth',{mode:'signup'}),Boolean(discovery)),
      button('Se connecter',()=>go('access-auth',{mode:'login'}),true),
    );
    actions.append(accountActions);
    const install=window.DobbyPWA?.installControl('Installer DOBBY sur mon téléphone','access-button access-secondary');
    if(install)actions.append(install);
    copy.append(actions);
  }
  function authentication() {
    if(invitationType==='child-account'&&state().userId){void go('access-join');return;}
    const mode=context.ui.accessMode||'login';
    const copy=shell('Entrer dans DOBBY',invitationType==='child-account'?'Utilisez l’adresse e-mail personnelle de l’enfant. Elle doit être distincte de celle de tout autre compte DOBBY.':'Retrouvez votre foyer ou commencez une nouvelle aventure.');
    const tabs=el('div','','access-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Accès à DOBBY');
    for(const [id,label]of [['login','Connexion'],['signup','Inscription'],['invite','Invitation']]){
      const tab=button(label,()=>id==='invite'?go('access-join'):go('access-auth',{mode:id}),true);
      tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(mode===id));tabs.append(tab);
    }copy.append(tabs);
    const form=el('form','','access-form');form.noValidate=false;
    const email=field(form,'Adresse e-mail','email',{type:'email',required:true,maxLength:254,autocomplete:'email'});
    const reset=mode==='recover',signup=mode==='signup';
    let password,confirmation;
    if(!reset){
      password=field(form,'Mot de passe','password',{type:'password',required:true,maxLength:4096,autocomplete:signup?'new-password':'current-password'});
      if(signup)confirmation=field(form,'Confirmer le mot de passe','confirmation',{type:'password',required:true,maxLength:4096,autocomplete:'new-password'});
      const show=button('Afficher le mot de passe',()=>{const reveal=password.type==='password';password.type=reveal?'text':'password';if(confirmation)confirmation.type=password.type;show.textContent=reveal?'Masquer le mot de passe':'Afficher le mot de passe';},true);form.append(show);
    }
    const action=submit(form,reset?'Envoyer le lien de récupération':signup?'Créer mon compte':'Se connecter',async()=>{
      if(signup&&password.value!==confirmation.value){confirmation.setCustomValidity('Les mots de passe doivent être identiques.');status('Les mots de passe doivent être identiques.',true);return;}
      const {authReturnURL}=await model;const redirectTo=authReturnURL(location.href);
      if(reset){await account().recover(email.value,{redirectTo});await go('access-confirmation');}
      else {await account()[signup?'signUp':'signIn'](email.value,password.value,{redirectTo});await next();}
    });
    if(confirmation){const clearMismatch=()=>confirmation.setCustomValidity('');confirmation.addEventListener('input',clearMismatch);password.addEventListener('input',clearMismatch);}
    if(!state().configured){action.disabled=true;action.dataset.unavailable='';status('La connexion est momentanément indisponible. Réessayez plus tard.',true);}
    copy.append(form);
    if(!signup&&!reset)copy.append(button('Mot de passe oublié',()=>go('access-auth',{mode:'recover'}),true));
    copy.append(button('Retour à l’accueil',()=>go('access-welcome'),true));
  }
  function profile() {
    const current=state();if(!current.authenticated){void go('access-auth',{mode:'login'});return;}
    if(invitationToken&&invitationType==='child-account'&&current.phase==='profile'){void go('access-join');return;}
    const editing=context.ui.accessMode==='edit',data=current.profile||{},owner=actorToken(current);
    if((editing||current.phase==='active')&&(!current.verified||current.permissions.canEdit!==true)){const copy=shell('Mon profil','Votre identité et votre portrait sont en lecture seule.');copy.append(el('p','Seul un parent du foyer peut modifier cette fiche. Vos choix de Maison et de Patronus restent accessibles depuis votre profil.'),button('Revenir à mon profil',()=>context.open('personal',{person:current.memberId}),true));return;}
    const copy=shell('Mon profil','Votre identité et votre portrait dans le foyer.');
    context.main.classList.add('access-profile');
    const form=el('form','','access-form');
    const first=field(form,'Prénom','firstName',{required:true,maxLength:80,value:data.firstName||'',autocomplete:'given-name'});
    const last=field(form,'Nom de famille','lastName',{maxLength:80,value:data.lastName||'',autocomplete:'family-name'});
    const date=field(form,'Date de naissance (facultative)','birthdate',{type:'date',value:data.birthdate||'',autocomplete:'bday'});
    const group=el('fieldset','','access-portraits'),legend=el('legend','Choisir mon portrait');group.append(legend);
    const chosen=data.avatarId||data.magicProfile?.avatarId||'portrait-1';
    const grid=el('div','','access-avatar-grid');
    for(const portrait of window.DobbyMagicIdentity.avatars.filter(row=>row.available!==false)){
      const label=el('label','','access-avatar'),input=el('input');input.type='radio';input.name='avatarId';input.value=portrait.id;input.required=true;input.checked=portrait.id===chosen;input.dataset.accessAvatar=portrait.id;input.setAttribute('aria-label',portrait.name);
      const art=window.DobbyMemberAvatar.create({name:'',magicProfile:{avatarId:portrait.id}},{className:'access-avatar-image'});
      label.append(input,art,el('span',portrait.name,'access-avatar-name'));grid.append(label);
    }group.append(grid);form.append(group);
    submit(form,'Enregistrer mon profil',async()=>{
      assertActor(owner);
      const selected=form.querySelector('[name=avatarId]:checked');
      await account().saveProfile({firstName:first.value,lastName:last.value,birthdate:date.value,avatarId:selected?.value||''},{expectedRevision:current.familyRevision});
      if(editing&&state().verified)return context.open('personal',{person:state().memberId});
      await next();
    });copy.append(form);
    if(editing)copy.append(button('Revenir à mon profil',()=>context.open('personal',{person:current.memberId}),true));
  }
  function createHousehold() {
    if(!state().authenticated){void go('access-auth',{mode:'login'});return;}
    if(state().phase!=='household'||invitationType==='child-account'){void next();return;}
    const owner=actorToken();
    const copy=shell('Créer mon foyer','Donnez un nom à votre foyer. Vos proches pourront ensuite vous rejoindre sur invitation.');
    const form=el('form','','access-form'),name=field(form,'Nom du foyer','householdName',{required:true,maxLength:100,autocomplete:'off'});
    submit(form,'Créer mon foyer',async()=>{assertActor(owner);await account().createHousehold(name.value);if(!state().verified)throw Error('Foyer non confirmé.');await go('traverse');});
    copy.append(form,button('J’ai une invitation',()=>go('access-join'),true));
  }
  function invitationView() {
    const copy=shell('Rejoindre un foyer','Un lien ou un code personnel vous permet de retrouver le bon foyer.');
    const form=el('form','','access-form'),token=field(form,'Code ou lien d’invitation','invitation',{required:true,maxLength:2048,autocomplete:'off'});
    token.value=invitationToken?(invitationType==='child-account'?'child:':'')+invitationToken:'';token.spellcheck=false;
    const result=el('section','','access-invitation');result.dataset.accessInvitation='';result.setAttribute('aria-live','polite');
    const startHousehold=button('Créer un nouveau foyer',async()=>{await clearInvitation();if(state().authenticated)await next();else await go('access-auth',{mode:'signup'});},true);
    function offerResume(verify=false){
      if(!state().userId||result.querySelector('[data-resume-invitation]'))return;
      const active=state().phase==='active'&&state().verified;
      const control=button(!verify&&active?'Accéder à mon foyer':'Vérifier mon accès au foyer',resumeHousehold);
      control.dataset.resumeInvitation='';result.append(control);
    }
    function show() {
      if(invitationType==='child-account')startHousehold.remove();
      else if(!startHousehold.isConnected)copy.append(startHousehold);
      result.replaceChildren();
      delete result.dataset.invitationState;
      if(!invitation){
        result.append(el('p',invitationToken?'L’invitation n’a pas pu être relue. Vous pouvez vérifier si votre accès est déjà confirmé.':'Vérifiez votre invitation avant de rejoindre le foyer.'));
        if(invitationToken&&invitationType==='generic')offerResume();
        return;
      }
      result.dataset.invitationState=invitation.status;
      if(invitation.status!=='valid'){
        result.append(el('p',invitation.status==='expired'?'Cette invitation a expiré. Demandez un nouveau lien à la personne qui vous invite.':invitation.status==='unavailable'?'Le rattachement à ce profil enfant n’est pas encore disponible. La validation du service familial reste nécessaire.':'Cette invitation n’est pas valide ou n’est plus disponible.'));
        offerResume();
        return;
      }
      const child=invitationType==='child-account',shown=invitation,shownToken=invitationToken,shownType=invitationType;
      result.append(el('p','UNE PLACE VOUS ATTEND','access-kicker'),el('h2',shown.household.name),el('p','Invitation de '+shown.inviter.name));
      if(child)result.append(el('p','Cette invitation ouvre l’accès à votre profil enfant existant. Votre avatar, vos choix magiques et votre histoire seront conservés.'));
      if(invitation.expiresAt){const when=new Date(invitation.expiresAt);if(Number.isFinite(when.getTime()))result.append(el('p','Valable jusqu’au '+when.toLocaleDateString('fr-FR'),'access-note'));}
      const current=state();
      const owner=actorToken(current);
      if(child&&current.userId&&!(['profile','household'].includes(current.phase)||current.verified&&current.profile?.memberCategory==='child'&&current.memberId===shown.targetMemberId&&current.householdId===shown.household.id)){
        result.append(el('p','Cette invitation s’utilise avec le compte personnel de l’enfant.'),button('Se déconnecter pour changer de compte',()=>switchChildAccount({token:shownToken,userId:current.userId,actor:owner})));
      }
      else if(!child&&current.phase==='active'&&current.verified&&current.householdId===shown.household.id)offerResume();
      else if(current.authenticated&&(current.phase!=='profile'||child)){
        const accept=button('Rejoindre ce foyer',async()=>{
          assertActor(owner);
          if(invitationToken!==shownToken||invitationType!==shownType)throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
          if(!child&&current.phase==='active'&&current.householdId!==shown.household.id)throw Object.assign(Error('Compte déjà rattaché à un autre foyer.'),{status:403});
          status('Rattachement à votre foyer en cours…');
          if(!child){
            const saved=await api().updateMeta(pendingKey,pending=>{
              if(actorToken()!==owner||pending?.token!==shownToken||(pending.type||'generic')!=='generic'||pending.userId!==current.userId)return pending;
              return {...pending,householdId:shown.household.id};
            });
            assertActor(owner);
            if(saved?.token!==shownToken||saved.householdId!==shown.household.id||saved.userId!==current.userId)throw Error('L’invitation a changé. Vérifiez le lien actuel avant de continuer.');
          }
          try {
            await account()[child?'acceptChildInvitation':'acceptInvitation'](shownToken);
            const joined=state();
            if(joined.phase!=='active'||!joined.authenticated||!joined.verified||!joined.memberId||joined.userId!==current.userId||
              joined.householdId!==shown.household.id||child&&joined.memberId!==shown.targetMemberId)throw Error('Rattachement non confirmé.');
            await completeInvitation({token:shownToken,type:shownType,userId:joined.userId},joined);
          }catch(error){
            if(child||state().userId!==current.userId||error?.code==='DOBBY_AUTH_SESSION_CHANGED')throw error;
            accept.remove();
            offerResume(true);
            status('Le rattachement peut avoir été enregistré. Vérifiez votre accès au foyer avant de recommencer.',true);
          }
        });
        result.append(accept);
      }
      else if(current.authenticated)result.append(button('Créer mon profil',()=>go('access-profile')));
      else {
        result.append(button('Créer mon compte pour rejoindre',()=>go('access-auth',{mode:'signup'})));
        result.append(button('Me connecter pour rejoindre',()=>go('access-auth',{mode:'login'}),true));
      }
    }
    token.addEventListener('input',()=>{invitation=null;show();});
    submit(form,'Vérifier l’invitation',async()=>{await rememberInvitation(invitationInput(token.value));invitation=await account()[invitationType==='child-account'?'previewChildInvitation':'previewInvitation'](invitationToken);status('');show();});
    copy.append(form,result);show();
  }
  function confirmation() {
    const copy=shell('Consultez votre messagerie','Si votre adresse permet cette opération, un message contient le lien pour continuer.');
    copy.append(el('p','Ouvrez le lien dans ce navigateur pour reprendre le parcours. Vous pourrez aussi confirmer votre adresse puis revenir vous connecter.','access-description'),button('Revenir à la connexion',()=>go('access-auth',{mode:'login'})));
  }
  function passwordRecovery() {
    const copy=shell('Choisir un nouveau mot de passe','Votre identité a été confirmée par le lien reçu.');
    const form=el('form','','access-form'),password=field(form,'Nouveau mot de passe','password',{type:'password',required:true,maxLength:4096,autocomplete:'new-password'}),confirm=field(form,'Confirmer le mot de passe','confirmation',{type:'password',required:true,maxLength:4096,autocomplete:'new-password'});
    submit(form,'Enregistrer mon mot de passe',async()=>{if(password.value!==confirm.value){confirm.setCustomValidity('Les mots de passe doivent être identiques.');status('Les mots de passe doivent être identiques.',true);return;}await account().updatePassword(password.value);recovery=false;await api().putMeta(recoveryKey,null);await next();});const clearMismatch=()=>confirm.setCustomValidity('');confirm.addEventListener('input',clearMismatch);password.addEventListener('input',clearMismatch);copy.append(form);
  }
  async function offlineGrimoireAvailable() {
    return navigator.onLine === false && (await (await window.DobbyRecipeOfflineReady)?.canOpen()) === true;
  }
  function unavailable() {
    if(state().reason==='child_access_suspended'){
      const copy=shell('Accès suspendu','Un parent du foyer a suspendu cet accès. Votre fiche et son historique sont conservés.');
      copy.append(button('Se déconnecter',performLogout));
      return;
    }
    const copy=shell('Le foyer n’est pas encore accessible','Votre accès n’a pas pu être confirmé. Vos données existantes sont conservées.');
    copy.append(button('Réessayer',async()=>{await account().refresh();await next();}),button('Revenir à la connexion',()=>go('access-auth',{mode:'login'}),true));
    void offlineGrimoireAvailable().then(available=>{
      if(available&&copy.isConnected)copy.prepend(button('Ouvrir le Grimoire hors ligne',async()=>{
        if(await offlineGrimoireAvailable())location.href='./index.html#recipes';
      }));
    }).catch(()=>{});
  }
  function render(value) {
    context=value;
    if(context.ui.view==='access'){
      const current=state();const initial=!current.authenticated&&current.phase==='unavailable'?'access-welcome':null;
      const copy=shell('Ouverture de DOBBY','Votre foyer est en cours de vérification.');copy.setAttribute('aria-busy','true');
      setTimeout(async()=>{if(context!==value||context.ui.view!=='access')return;if(recovery){passwordRecovery();return;}
        const offline=await offlineGrimoireAvailable().catch(()=>false);
        if(context!==value||context.ui.view!=='access')return;
        if(offline&&!current.reason&&!invitationToken&&!callbackError&&!contextRefreshError)void go('access-unavailable');
        else if(callbackError)void go('access-auth',{mode:'login'});
        else if(invitationToken&&invitationType==='generic'&&current.userId&&current.phase==='unavailable')void go('access-join');
        else if(contextRefreshError)void go('access-auth',{mode:'login'});
        else if(initial)void go(initial);
        else void next().catch(error=>status(publicError(error),true));},0);return;
    }
    if(recovery){passwordRecovery();return;}
    const renderer={'access-welcome':welcome,'access-auth':authentication,'access-profile':profile,'access-create':createHousehold,'access-join':invitationView,'access-confirmation':confirmation,'access-unavailable':unavailable}[context.ui.view];
    renderer?.();
    if(callbackError||contextRefreshError){status(callbackError||contextRefreshError,true);callbackError='';contextRefreshError='';}
  }
  function leave() {delete document.body.dataset.accessActive;context=null;}
  function refresh() {if(context?.ui.view==='access-auth'&&!state().configured)status('La connexion est momentanément indisponible. Réessayez plus tard.',true);}
  async function boot() {
    if(window.DobbyReview||window.DobbyGlobalDemo)return;
    if(!window.DobbyStitchV7?.ready){setTimeout(boot,100);return;}
    try {await initialize();if(document.body.dataset.dv7Screen==='traverse'&&state().verified)await window.DobbyCeremonies?.openPending();}
    catch {if(context)status('La connexion au foyer n’a pas pu être vérifiée. Réessayez.',true);}
  }
  async function invitationDialog(memberId=null) {
    await initialize();
    if(!state().verified&&api().connectionState().householdId)await account().refresh();
    const current=state(),child=memberId!==null;
    if(!current.verified||(!child&&current.permissions.canInvite!==true))throw Error('Invitation non autorisée.');
    let target;
    if(child){target=E.read().members.find(member=>member.id===memberId);if(!target||target.memberCategory!=='child'||current.permissions.canLinkExistingChild!==true||E.memberPermissions(memberId).canLinkExistingChild!==true)throw Error('Le rattachement sécurisé d’un compte enfant n’est pas encore disponible.');}
    const owner=actorToken(current);
    const operationKey='v7-create-invitation:'+current.userId+':'+current.householdId+':'+(child?'child:'+memberId:'generic');
    const title=child?'Donner accès à DOBBY':'Inviter un proche',dialog=el('dialog','','access-invite-dialog');dialog.id='access-invite-dialog';dialog.setAttribute('aria-label',title);
    const close=button('Fermer',()=>{dialog.close();dialog.remove();},true),info=el('p',child?'Ce lien ouvrira l’accès au profil existant de '+(target.name||target.firstName||'cet enfant')+'. Son avatar, ses choix magiques et son histoire seront conservés.':'Ce lien personnel donnera accès à votre foyer après confirmation.');
    const output=el('textarea');output.readOnly=true;output.setAttribute('aria-label','Lien personnel d’invitation');output.hidden=true;
    const generate=button('Créer un lien d’invitation',async()=>{
      assertActor(owner);
      const operationId=await api().updateMeta(operationKey,pending=>pending||crypto.randomUUID());
      assertActor(owner);
      const created=await account()[child?'createChildInvitation':'createInvitation']({...(child?{memberId}:{}),operationId});
      const {childInvitationReference}=await model;
      assertActor(owner);
      const link=new URL('../',location.href);link.searchParams.set('invite',child?childInvitationReference(created.token):created.token);
      output.value=link.href;output.hidden=false;info.textContent='Lien créé pour '+created.household.name+'. Partagez-le uniquement avec la personne invitée.';
      await api().updateMeta(operationKey,pending=>pending===operationId?null:pending);
    });
    const message=el('p','','access-status');message.dataset.accessStatus='';message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.hidden=true;
    dialog.append(el('h2',title),info,message,generate,output,button('Copier le lien',async()=>{if(!output.hidden){await navigator.clipboard.writeText(output.value);status('Lien copié.',false,dialog);}},true),close);
    dialog.addEventListener('cancel',event=>{if(operation)event.preventDefault();else dialog.remove();});document.body.append(dialog);dialog.showModal();
  }
  async function performLogout() {
    loggingOut=true;
    try {
      await account().logout();
      if(api().connectionState?.().userId||state().userId)throw Error('Le compte a changé. Reconnectez-vous avant de continuer.');
      callbackError='';recovery=false;
      await go('access-welcome');
    } finally {loggingOut=false;}
  }
  function logout(scope) {return run(performLogout,scope);}
  window.addEventListener('pageshow',event=>{if(event.persisted)void boot();});
  window.addEventListener('load',()=>void boot(),{once:true});
  return Object.freeze({handles:view=>views.has(view),prepare,render,refresh,leave,invite:()=>invitationDialog(),inviteChild:memberId=>invitationDialog(memberId),logout,editProfile:()=>go('access-profile',{mode:'edit'}),get busy(){return !!operation;}});
})();
