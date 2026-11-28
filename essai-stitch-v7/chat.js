/* Stitch 1 conversation presentation. Browser speech is optional, never simulated here. */
window.DobbyChat=(()=>{'use strict';
 const M=window.DobbyChatEngine,R=window.DobbyRegister;
 const accessEvents=['dobby:access-change','dobby:account-change'];
 let primaryConfirmation=null,ctx=null,thread=null,input=null,composer=null,status=null,prototypes=null,epoch=0,activeToken=null,busy=false,pending=null,draft='',draftVoice=false,draftToken=null,identityTimer=null,frameObserver=null,accessWindow=null,resizeObserver=null,voicePrimary=null,hold=null;
 const active=()=>['chat','chat-2'].includes(document.body.dataset.familyView);
 const node=(tag,text,cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
 function action(name,label,cls='e02-text-action'){const b=node('button',label,cls);b.type='button';b.dataset.faAction='rg-chat-'+name;return b;}
 function say(text){if(status?.isConnected)status.textContent=text;}
 function safeLink(row){try{const base=new URL('./',location.href),u=new URL(row.href,location.href);return u.origin===base.origin&&!u.username&&!u.password&&['index.html','famille.html','missions.html','traverse.html'].some(file=>u.pathname===new URL(file,base).pathname)?u:null;}catch{return null;}}
 function measure(){if(!active()||!composer?.isConnected)return;const viewport=window.visualViewport,lift=viewport?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;document.body.style.setProperty('--e02-keyboard-inset',lift+'px');document.body.style.setProperty('--e02-composer-height',composer.getBoundingClientRect().height+'px');}
 function bubble(by,text,id){const row=prototypes[by].cloneNode(true),body=row.querySelector('.rounded-2xl');row.dataset.e02Message=by;row.dataset.exchange=id;row.classList.add('e02-message');body.replaceChildren(node('p',text,'font-body-md text-body-md leading-relaxed'));const group=body.parentElement;for(const sibling of [...group.children])if(sibling!==body)sibling.remove();return {row,body,group};}
 function confirmation(){if(!pending)return;const card=prototypes.confirm.cloneNode(true);card.id='e02-confirmation';card.dataset.e02Confirmation='true';card.querySelector('.font-headline-sm').textContent='Demande de confirmation';const details=card.querySelector('.shadow-inner');details.replaceChildren(node('p',pending.kind==='exchange-delete'?'Supprimer cet échange de votre fil sur cet appareil ?':'Supprimer la mission « '+pending.title+' » du foyer ?'));const buttons=[...card.querySelectorAll('button')];buttons.forEach((b,i)=>{b.replaceChildren(node('span',i?'Annuler':'Valider'));b.dataset.faAction='rg-chat-'+(i?'cancel':'confirm');b.dataset[i?'e02Cancel':'e02Confirm']='true';});thread.append(card);}
 const answerFor=row=>pending?.exchange===row.id?'Dobby attend votre confirmation. Aucune mission supprimée.':row.answer;
 function draw(){if(!permitted()||!active()||!thread?.isConnected)return;thread.replaceChildren();let rows;try{rows=M.visibleHistory();}catch(error){say(error.message);return;}if(!rows.length)thread.append(node('p','Aucun échange enregistré.','dv7-empty'));
  for(const row of rows){const user=bubble('user',row.input,row.id),reply=bubble('dobby',answerFor(row),row.id);user.group.append(action('delete','Supprimer cet échange'));user.group.lastElementChild.dataset.record=row.id;
   const controls=node('div','','e02-message-actions');for(const link of row.links||[]){const url=safeLink(link);if(!url)continue;const a=node('a',link.label,'e02-text-action');a.href=url.href;controls.append(a);}const replay=action('replay','Écouter la réponse');replay.dataset.record=row.id;controls.append(replay);reply.group.append(controls);thread.append(user.row,reply.row);
  }confirmation();measure();
 }
 function resetSession(identity){
  epoch++;activeToken=draftToken=identity;draft='';draftVoice=false;pending=null;
  cancelVoice(false);stopSpeaking();
  if(input){input.value='';input.disabled=true;}
  thread?.replaceChildren();
 }
 function showControls(show){
  for(const element of [composer,voicePrimary])if(element){element.inert=!show;element.style.display=show?'':'none';}
 }
 function permitted(){
  if(!M.restricted())return true;
  const identity=M.token();
  if(identity!==activeToken){
   resetSession(identity);showControls(false);
   thread?.append(node('p',M.restrictedMessage,'dv7-empty'));
  }
  return false;
 }
 const currentView=generation=>permitted()&&generation===epoch&&active();
 async function load(){
  if(!permitted())return;
  const identity=M.token();if(identity!==activeToken)resetSession(identity);
  const generation=++epoch;showControls(true);thread?.replaceChildren();say('Chargement du fil…');
  try{
   await M.load();if(!currentView(generation))return;M.check(identity);
   input.disabled=false;say(M.identity().user?'Fil privé sur cet appareil · synchronisation multi-appareils indisponible.':'Sans connexion : fil temporaire, perdu au rechargement. Connecté, vos nouveaux échanges restent sur cet appareil.');draw();
  }catch(error){if(currentView(generation)){input.disabled=true;say(error.message+' L’historique existant reste intact.');}}
 }
 function identityChanged(){if(permitted()&&active()&&input?.isConnected&&M.token()!==activeToken)void load();}
 function unwatchIdentity(){
  clearInterval(identityTimer);identityTimer=null;frameObserver?.disconnect();
  for(const event of accessEvents)accessWindow?.removeEventListener(event,identityChanged);
  accessWindow=null;
 }
 function watchIdentity(){
  unwatchIdentity();identityTimer=setInterval(identityChanged,500);
  accessWindow=window.DobbyFamilyStitchEngine.win();
  for(const event of accessEvents)accessWindow.addEventListener(event,identityChanged);
  frameObserver=new MutationObserver(identityChanged);frameObserver.observe(accessWindow.document.body,{childList:true,subtree:true});
 }
 function cleanup(){epoch++;cancelVoice(false);stopSpeaking();unwatchIdentity();resizeObserver?.disconnect();pending=null;document.body.style.removeProperty('--e02-keyboard-inset');}
 function mount(context,variant=false){cleanup();if(!permitted()){context.main.replaceChildren(node('p',M.restrictedMessage,'dv7-empty'));return;}if(draftToken!==M.token()){draft='';draftVoice=false;}draftToken=M.token();ctx=context;const main=context.main,source=context.pristine,hero=main.querySelector('section'),title=hero.querySelector('h1'),sourceThread=source.querySelector(variant?'#chat-stream':'#chat-thread');
  prototypes={user:sourceThread.querySelector('.justify-end').cloneNode(true),dobby:sourceThread.querySelector('.justify-start').cloneNode(true),confirm:source.querySelector('#action-card-butternut')?.cloneNode(true)||primaryConfirmation?.cloneNode(true)};
  // Variant 2 remains a legacy route; the primary E02 composition always comes from Stitch 1.
  if(!prototypes.confirm){const fallback=sourceThread.querySelector('[id^="action-card"]');prototypes.confirm=fallback?.cloneNode(true);}
  const illustration=hero.querySelector('img'),artwork=illustration?.parentElement;
  if(artwork){
   const shade=artwork.querySelector(':scope > .bg-gradient-to-t');
   artwork.replaceChildren(...[illustration,shade].filter(Boolean));
   artwork.dataset.e02Hero='true';
  }
  hero.replaceChildren(...[artwork,title].filter(Boolean));hero.classList.add('e02-hero');
  thread=main.querySelector(variant?'#chat-stream':'#chat-thread');thread.dataset.e02Thread='true';thread.setAttribute('role','log');thread.setAttribute('aria-label','Conversation avec Dobby');thread.setAttribute('aria-live','polite');thread.setAttribute('aria-relevant','additions');
  input=document.querySelector(variant?'#chat-input':'#user-input');composer=input.closest('footer')||input.closest('.fixed');composer.dataset.e02Composer='true';composer.classList.add('e02-composer');composer.classList.remove('fixed','bottom-0','left-0','right-0');composer.style.cssText='';for(const nav of composer.querySelectorAll('nav'))nav.remove();
  for(const section of [...main.querySelectorAll('section')])if(section!==hero&&section!==thread)section.remove();for(const child of [...main.querySelectorAll(':scope > div > *')])if(child!==hero&&child!==thread&&child!==composer)child.remove();main.replaceChildren(hero,composer,thread);main.classList.add('e02-body');
  const group=input.parentElement;for(const b of group.querySelectorAll('button')){const icon=b.querySelector('.material-symbols-outlined')?.textContent.trim();b.disabled=false;b.dataset.faAction=/mic|keyboard_voice/.test(icon||'')?'rg-chat-voice':'rg-chat-send';b.classList.add('e02-composer-button');b.setAttribute('aria-label',b.dataset.faAction==='rg-chat-voice'?'Dicter un message':'Envoyer à Dobby');b.removeAttribute('title');}
  voicePrimary=node('div','','e02-voice-primary');voicePrimary.dataset.e02VoicePrimary='true';const mic=group.querySelector('[data-fa-action=rg-chat-voice]')||action('voice','');mic.className='e02-hold-button';mic.replaceChildren(node('span','mic','material-symbols-outlined'),node('span','Parler à Dobby'));mic.querySelector('span').setAttribute('aria-hidden','true');mic.setAttribute('aria-label','Maintenir appuyé pour parler à Dobby');mic.setAttribute('aria-pressed','false');const hint=node('p','Maintenez appuyé pour parler','e02-hold-hint');hint.id='e02-hold-hint';mic.setAttribute('aria-describedby',hint.id);voicePrimary.append(mic,hint);hero.append(voicePrimary);bindHold(mic);for(const child of [...composer.firstElementChild.children])if(child!==group)child.remove();status=node('p','','e02-status');status.dataset.e02Status='true';status.setAttribute('role','status');status.setAttribute('aria-live','polite');const voiceControls=node('div','','e02-voice-controls');const cancel=action('abort','Annuler le texte dicté'),silence=action('silence','Interrompre la lecture');voiceControls.append(cancel,silence);composer.firstElementChild.append(status,voiceControls);cancel.hidden=silence.hidden=true;
  input.value=draft;input.maxLength=1500;input.disabled=true;input.placeholder='Écrivez votre message à Dobby…';input.setAttribute('aria-label','Message à Dobby');input.onfocus=viewportResize;input.oninput=()=>{if(!permitted())return;if(recognition)pauseVoice();draft=input.value;draftToken=activeToken;};input.onkeydown=e=>{if(!permitted())return;if(e.key==='Enter'&&!e.isComposing){e.preventDefault();void send(false);}else if(e.key==='Escape'){cancelVoice();say('Dictée annulée. Le texte saisi avant la dictée est conservé.');}};
  resizeObserver=new ResizeObserver(measure);resizeObserver.observe(composer);watchIdentity();void load();measure();
 }
 async function send(voice=false){if(!permitted()||busy||!active()||!input||input.disabled)return;if(pending){say('Validez ou annulez la demande en attente.');return;}const text=input.value.trim();if(!text){say('Écrivez une demande.');return;}if(text.length>1500){say('Le message est limité à 1 500 caractères.');return;}voice=voice||draftVoice;cancelVoice(false);const expected=activeToken,generation=epoch;busy=true;
  try{await R.lock(async()=>{
   M.check(expected);const result=await M.reply(text);M.check(expected);
   const row={id:crypto.randomUUID(),at:new Date().toISOString(),input:text,answer:result.pending?'Demande de suppression non exécutée. Validez ci-dessous ; après rechargement, renvoyez votre demande.':result.text,links:result.links};
   try{await M.append(row);}catch{M.check(expected);if(currentView(generation))say('La demande a été traitée, mais l’historique n’a pas pu être enregistré sur cet appareil.');}
   M.check(expected);if(!currentView(generation))return;
   pending=result.pending?{...result.pending,exchange:row.id,voice}:null;
   input.value=draft='';draftVoice=false;draw();say(pending?'En attente de votre validation.':'Réponse écrite reçue.');if(voice)speak(pending?answerFor(row):result.text);
  });}catch(error){if(currentView(generation))say(error.message);}finally{busy=false;identityChanged();}
 }
 async function confirm(cancel=false){
  if(!permitted()||busy||!pending)return;
  const choice=pending,expected=activeToken,generation=epoch;pending=null;busy=true;
  try{await R.lock(async()=>{
   M.check(expected);let spoken=null,message=null;
   if(cancel){
    spoken='Dobby a annulé la demande. Aucune mission supprimée.';
    if(choice.exchange)await M.update(choice.exchange,spoken);
    message='Demande annulée.';
   }else if(choice.kind==='exchange-delete'){
    await M.remove(choice.id);message='Échange supprimé de votre fil sur cet appareil.';
   }else{
    const result=M.execute(choice);await M.update(choice.exchange,result.text,result.links);spoken=result.text;
   }
   M.check(expected);if(!currentView(generation))return;
   if(message)say(message);draw();if(choice.voice&&spoken)speak(spoken);
  });}catch(error){if(currentView(generation)){say(error.message);draw();}}finally{busy=false;identityChanged();}
 }
 async function act(name,b){if(!permitted()||!active())return;if(name==='rg-chat-send')return send(false);if(name==='rg-chat-confirm')return confirm();if(name==='rg-chat-cancel')return confirm(true);if(name==='rg-chat-delete'){M.check(activeToken);if(pending){say('Validez ou annulez la demande en attente.');return;}pending={kind:'exchange-delete',id:b.dataset.record};draw();return;}if(name==='rg-chat-voice'||name==='rg-chat-resume')return;if(name==='rg-chat-stop')return pauseVoice();if(name==='rg-chat-abort'){cancelVoice();say('Dictée annulée. Le texte saisi avant la dictée est conservé.');}if(name==='rg-chat-replay'){M.check(activeToken);const row=M.visibleHistory().find(r=>r.id===b.dataset.record);if(row)speak(answerFor(row));}if(name==='rg-chat-silence')stopSpeaking();}
 // Dictation only edits a draft. Every microphone run has its own callback guard.
 let recognition=null,voiceSession=null,utterance=null,speechTimer=null;
 const sound=()=>!!window.DobbyFamilyStitchEngine.evaluate('return st.stitchPreferences?.sound;');
 function voiceButtons(){const session=voiceSession,mic=voicePrimary?.querySelector('[data-fa-action=rg-chat-voice]');mic?.setAttribute('aria-pressed',String(!!hold));const cancel=composer?.querySelector('[data-fa-action=rg-chat-abort]');if(cancel)cancel.hidden=!session;measure();}
 function releaseRecognition(abort=false){const old=recognition;recognition=null;if(old){old.onresult=old.onerror=old.onend=null;
  // Permission prompts can resolve after release. Keep a guard on that old
  // instance so a delayed browser onstart immediately closes it again.
  old.onstart=()=>{try{old.abort();}catch{}};if(abort)try{old.abort();}catch{}}
  clearTimeout(voiceSession?.timer);voiceButtons();
 }
 function cancelVoice(restore=true){const session=voiceSession;hold=null;releaseRecognition(true);voiceSession=null;if(restore&&session&&input?.isConnected){input.value=draft=session.original;draftVoice=session.originalVoice;}voiceButtons();}
 function pauseVoice(){if(!permitted())return;hold=null;const session=voiceSession;if(!session){voiceButtons();return;}session.phase='stopping';releaseRecognition(true);session.phase='paused';voiceButtons();say('Écoute arrêtée. Le brouillon est conservé ; maintenez pour continuer ou touchez Envoyer.');}
 function startHold(kind,id){if(!permitted()||hold||!active()||busy||input?.disabled||pending)return;hold={kind,id};voiceButtons();listen();}
 function endHold(){if(hold||recognition)pauseVoice();}
 function bindHold(mic){
  const start=event=>{if(event.button>0||event.isPrimary===false)return;event.preventDefault();mic.focus({preventScroll:true});startHold('pointer',event.pointerId);};
  if('PointerEvent' in window){mic.addEventListener('pointerdown',start);for(const event of ['pointerup','pointercancel','pointerleave','lostpointercapture'])mic.addEventListener(event,endHold);}
  else{mic.addEventListener('mousedown',start);mic.addEventListener('mouseup',endHold);mic.addEventListener('mouseleave',endHold);mic.addEventListener('touchstart',event=>{event.preventDefault();startHold('touch',event.changedTouches[0]?.identifier);},{passive:false});mic.addEventListener('touchend',endHold);mic.addEventListener('touchcancel',endHold);}
  mic.addEventListener('keydown',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();if(!event.repeat)startHold('keyboard',event.key);}else if(event.key==='Escape'){event.preventDefault();if(permitted())cancelVoice();}});
  mic.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();endHold();}});mic.addEventListener('blur',endHold);
 }
 function stopSpeaking(){clearTimeout(speechTimer);utterance=null;try{window.speechSynthesis?.cancel();}catch{}const stop=composer?.querySelector('[data-fa-action=rg-chat-silence]');if(stop)stop.hidden=true;measure();}
 function speak(text){if(!permitted()||!active())return;if(!sound()){say('Activez le bouton Son pour écouter une réponse.');return;}const synth=window.speechSynthesis,Utterance=window.SpeechSynthesisUtterance;if(!synth||typeof synth.speak!=='function'||typeof Utterance!=='function'){say('La lecture vocale est indisponible dans ce navigateur. La réponse reste écrite.');return;}
  const voices=synth.getVoices().filter(v=>/^fr(?:-|_)?/i.test(v.lang));const voice=voices.find(v=>v.lang==='fr-FR')||voices[0];if(!voice){say('Aucune voix française disponible pour le moment. Réessayez Écouter la réponse après son chargement.');return;}stopSpeaking();const message=new Utterance(text);message.voice=voice;message.lang=voice.lang;message.pitch=1.14;message.rate=1.02;message.volume=.9;utterance=message;const expected=activeToken;
  const currentSpeech=()=>{if(utterance!==message||!permitted())return false;if(M.token()===expected)return true;stopSpeaking();return false;};
  const stop=composer?.querySelector('[data-fa-action=rg-chat-silence]');if(stop)stop.hidden=false;message.onstart=()=>{if(!currentSpeech())return;if(sound())say('Dobby vous répond…');else stopSpeaking();};message.onend=()=>{if(currentSpeech()){stopSpeaking();say('Lecture terminée.');}};message.onerror=()=>{if(currentSpeech()){stopSpeaking();say('Lecture vocale indisponible ou bloquée. Vous pouvez réessayer avec Écouter la réponse.');}};
  try{synth.speak(message);speechTimer=setTimeout(()=>{if(currentSpeech()&&!synth.speaking)say('Si Safari bloque la lecture, touchez Écouter la réponse.');},1500);}catch{stopSpeaking();say('Lecture vocale bloquée par le navigateur. La réponse reste écrite.');}measure();
 }
 function listen(){if(!permitted()||!hold||busy||input?.disabled||pending||recognition)return;const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;if(typeof Recognition!=='function'){hold=null;voiceButtons();say('La reconnaissance vocale est indisponible. Utilisez le microphone de dictée du clavier de votre iPhone, ou écrivez votre message.');return;}
  stopSpeaking();const session=voiceSession||{identity:activeToken,generation:epoch,original:input.value,originalVoice:draftVoice,timer:null};voiceSession=session;session.phase='starting';const base=input.value.trim();
  let engine;const valid=()=>!!hold&&voiceSession===session&&recognition===engine&&currentView(session.generation)&&session.identity===M.token();
  try{engine=new Recognition();recognition=engine;engine.lang='fr-FR';engine.interimResults=true;engine.continuous=true;engine.maxAlternatives=1;
   engine.onstart=()=>{if(!valid()){try{engine.abort();}catch{}return;}clearTimeout(session.timer);session.phase='listening';say('Dobby écoute… Relâchez pour arrêter ; touchez Envoyer quand le message est prêt.');voiceButtons();};
   engine.onresult=event=>{if(!valid())return;const parts=[];for(let i=0;i<event.results.length;i++){const text=event.results[i][0]?.transcript?.trim();if(text)parts.push(text);}const text=[base,...parts].filter(Boolean).join(' ').replace(/\s+/g,' ');input.value=draft=text.slice(0,1500);draftToken=activeToken;if(parts.length)draftVoice=true;if(text.length>1500){pauseVoice();say('Limite de 1 500 caractères atteinte. Le texte visible est conservé ; vérifiez-le avant l’envoi.');}};
   engine.onerror=event=>{if(!valid())return;hold=null;releaseRecognition(true);session.phase='paused';const messages={'not-allowed':'Autorisation du microphone refusée. Vous pouvez écrire ou utiliser la dictée du clavier.','service-not-allowed':'La reconnaissance n’est pas autorisée dans ce navigateur.','no-speech':'Le navigateur n’a plus détecté de parole.','audio-capture':'Microphone indisponible. Vérifiez ses autorisations.','network':'Le service vocal du navigateur est indisponible.','aborted':'La dictée a été interrompue.'};say((messages[event.error]||'La reconnaissance a échoué.')+' Le brouillon est conservé. Aucun message envoyé.');};
   engine.onend=()=>{if(!valid())return;hold=null;releaseRecognition();session.phase='paused';say('Le navigateur a terminé l’écoute. Maintenez pour continuer ou touchez Envoyer.');};
   session.timer=setTimeout(()=>{if(valid()&&session.phase==='starting'){hold=null;releaseRecognition(true);session.phase='paused';say('Le microphone n’a pas démarré. Le brouillon est conservé. Maintenez à nouveau ou écrivez votre message.');}},15000);say('Autorisation du microphone en cours… Aucun message ne sera envoyé sans votre action.');voiceButtons();engine.start();
  }catch{hold=null;releaseRecognition(true);session.phase='paused';say('La reconnaissance vocale n’a pas pu démarrer. Le brouillon est conservé. Aucun message envoyé.');}
 }
 function viewportResize(){measure();if(document.activeElement!==input)return;requestAnimationFrame(()=>{if(!input?.isConnected||document.activeElement!==input)return;const viewport=window.visualViewport,top=(viewport?.offsetTop||0)+80,bottom=(viewport?.offsetTop||0)+(viewport?.height||innerHeight)-(document.querySelector('body>nav')?.getBoundingClientRect().height||80)-12,rect=input.getBoundingClientRect();if(rect.bottom>bottom)window.scrollBy(0,rect.bottom-bottom);else if(rect.top<top)window.scrollBy(0,rect.top-top);});}
 window.visualViewport?.addEventListener('resize',viewportResize);window.visualViewport?.addEventListener('scroll',measure);window.addEventListener('resize',viewportResize);window.addEventListener('pagehide',cleanup);window.addEventListener('blur',endHold);for(const name of ['pointerup','pointercancel','mouseup','touchend','touchcancel'])document.addEventListener(name,endHold,true);document.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key))endHold();},true);window.addEventListener('pageshow',event=>{if(event.persisted&&ctx&&active()&&composer?.isConnected&&permitted()){watchIdentity();resizeObserver=new ResizeObserver(measure);resizeObserver.observe(composer);input.disabled=true;void load();measure();}});document.addEventListener('click',event=>{if(event.target.closest('[data-e01-account]')){cancelVoice(false);stopSpeaking();}},true);document.addEventListener('visibilitychange',()=>{if(!active()||!permitted())return;if(document.hidden){hold=null;releaseRecognition(true);if(voiceSession){voiceSession.phase='paused';say('Dictée interrompue. Le brouillon est conservé. Reprenez ou touchez Envoyer.');}stopSpeaking();}else identityChanged();});new MutationObserver(()=>{if(!active())cleanup();}).observe(document.body,{attributes:true,attributeFilter:['data-family-view']});
 return Object.freeze({async prepare(){const expected=M.assertAccess();if(!primaryConfirmation){const response=await fetch('./templates/remaining/chat.html');M.check(expected);if(!response.ok)throw Error('Confirmation Stitch indisponible.');const html=await response.text();M.check(expected);const doc=new DOMParser().parseFromString(html,'text/html');primaryConfirmation=doc.querySelector('#action-card-butternut');}},mount,act,get busy(){return busy;},preferencesChanged(){if(permitted()&&!sound())stopSpeaking();},});
})();
