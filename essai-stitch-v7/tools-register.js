/* Remaining original sources; all persistent operations belong to native DOBBY. */
(()=>{
 'use strict';const R=window.DobbyRegister,E=window.DobbyFamilyStitchEngine,{q,all,button,bind,note,target,box}=R;const views=['mission-edit','chat','chat-2','search','menu','settings','settings-magic','personal'];let c,menuQuery='';
 const rootUrl=(view,record)=>'./famille.html#'+view+(record?'?record='+encodeURIComponent(record):'');
 const goMissions=()=>{location.href='./missions.html';};
 function el(tag,text,cls=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;}
 function field(container,label,id,name,value,type='text'){const row=document.createElement('div'),l=el('label',label),f=document.createElement(type==='textarea'?'textarea':type==='select'?'select':'input');f.id=id;f.name=name;f.className='rg-input';if(f.tagName==='INPUT')f.type=type;f.value=value??'';l.htmlFor=id;row.append(l,f);container.append(row);return f;}
 const nativeMission=id=>{E.evaluate('st.extraPage="";go("missions");');E.action('fmsAction',id?'edit':'new',id?{id}:{});return E.win().document.getElementById('fmsForm');};
 function missionIssue(row,native){if(!row)return '';const known=['id','title','due','category','assigneeId','assigneeIds','allFamily','participantVersion','participants','priority','deadlineOffsetDays','note','status','createdAt','completedAt','effort','customRunes','rewardVersion','recurrence','seriesId','occurrenceDate','individualRunes','approvalRequired'];if(row.recurrence&&row.recurrence.version!==1||row.rewardVersion!==undefined&&row.rewardVersion!==1||row.effort!==undefined&&![...native.elements.effort.options].some(o=>o.value===row.effort)||Object.keys(row).some(k=>!known.includes(k))||(row.due&&!native.elements.due.value)||![...native.elements.category.options].some(o=>o.value===row.category))return 'Cette mission contient des informations supplémentaires ou dans un ancien format que ce formulaire ne peut pas conserver. Modification indisponible ; les données restent intactes.';return '';}
 function mission(){
  const row=c.data.state.manualMissions.find(x=>x.id===c.ui.record);
  if(c.ui.record&&!row){c.main.replaceChildren(note('Mission introuvable. Aucune tâche recréée.'),button('rg-missions','Bibliothèque des missions'));return;}
  const native=nativeMission(row?.id),save=q('main button[form="quest-form"]'),form=R.mountForm('quest-form');
  form.dataset.missionBaseline=JSON.stringify(row||null);
  const sections=all('section',form),[identity,assignment,deadline]=sections,title=q('#quest-title'),notes=q('#quest-notes'),due=q('#date-display');
  sections.forEach((section,index)=>{const header=section.firstElementChild;header.querySelector('span').textContent=String(index+1);header.lastElementChild.textContent=`Étape ${index+1}/3`;section.querySelector('h2').id='e04-step-'+index;section.setAttribute('aria-labelledby','e04-step-'+index);});
  title.name='title';title.value=row?.title||'';title.required=true;title.maxLength=140;title.placeholder='Intitulé de la mission';
  notes.name='note';notes.value=row?.note||'';notes.maxLength=400;notes.placeholder='Consignes et notes non confidentielles';
  const suggestions=all('button',identity),categoryPrototype=suggestions[0].cloneNode(true);suggestions[0].parentElement.remove();
  function choice(prototype,name,value,label,type='radio'){
   const card=el('label','',prototype.className);card.append(...prototype.cloneNode(true).childNodes);card.classList.add('e04-choice');card.classList.remove('ring-2','ring-primary','bg-surface-container-high');card.classList.add('bg-surface-container-lowest');
   const input=document.createElement('input');input.type=type;input.name=name;input.value=value;input.id='e04-'+name+'-'+encodeURIComponent(value||'none');input.setAttribute('aria-label',label);card.htmlFor=input.id;card.prepend(input);return card;
  }
  const memberGrid=q('#assignee-selector'),memberPrototype=q('.member-btn',memberGrid).cloneNode(true),collective=all('.member-btn',assignment).find(b=>!memberGrid.contains(b));
  const members=new Map(c.data.members.filter(m=>!['pet','baby'].includes(m.memberCategory)).map(m=>[m.id,m])),selected=row?.assigneeIds||[row?.assigneeId].filter(Boolean),options=new Map([...members].map(([id,m])=>[id,m.name||m.firstName||'Membre']));
  for(const id of selected)if(!options.has(id))options.set(id,'Ancien membre — référence conservée');
  memberGrid.replaceChildren();memberGrid.hidden=!options.size;
  for(const [id,name]of options){const card=choice(memberPrototype,'assigneeIds',id,name,'checkbox'),member=members.get(id),image=q('img',card),label=q('.font-headline-sm',card),slot=image.parentElement;slot.classList.add('e04-member-avatar-slot');const check=q('.member-check',slot);if(check)card.append(check);card.dataset.e04MemberCard='true';image.replaceWith(window.DobbyMemberAvatar.create(member||{id,name,avatar:'👤'},{className:'e04-avatar'}));label.textContent=name;label.classList.add('e04-member-name');label.title=name;label.nextElementSibling?.remove();q('input',card).checked=selected.includes(id);memberGrid.append(card);}
  const everyone=choice(collective,'allFamily','true','Toute la famille','checkbox');q('.font-semibold',everyone).textContent='Toute la famille';q('.text-on-surface-variant',everyone).textContent=members.size?'Une mission commune, une seule récompense totale':E.win().DobbyFamilyUI?.getContext()?.householdId?'Membres du foyer à récupérer depuis Famille':'Aucun membre enregistré';q('.material-symbols-outlined',everyone).textContent='groups';q('input',everyone).checked=row?.allFamily===true;q('input',everyone).disabled=!members.size;collective.replaceWith(everyone);
  q('input',everyone).addEventListener('change',()=>{if(q('input',everyone).checked)for(const input of all('[name=assigneeIds]',memberGrid))input.checked=false;});for(const input of all('[name=assigneeIds]',memberGrid))input.addEventListener('change',()=>{if(input.checked)q('input',everyone).checked=false;});
  const categoryBlock=el('div','','flex flex-col gap-2'),categoryLabel=el('span','Catégorie de la mission','e04-field-label'),categories=el('div','','grid grid-cols-2 gap-2');categoryLabel.id='e04-category-label';categories.setAttribute('role','group');categories.setAttribute('aria-labelledby',categoryLabel.id);
  for(const option of native.elements.category.options){const chip=choice(categoryPrototype,'category',option.value,option.text);chip.replaceChildren(q('input',chip),document.createTextNode(option.text));q('input',chip).checked=(row?.category||'Famille')===option.value;categories.append(chip);}categoryBlock.append(categoryLabel,categories);identity.append(categoryBlock);
  const priority=field(identity,'Priorité','e04-priority','priority','','select');for(const[value,label]of [['normal','Normale'],['urgent','Urgente']])priority.add(new Option(label,value));priority.value=row?.priority||'normal';
  const recurrences=all('.recurrence-btn',assignment),rule=row?.recurrence?.rules?.at(-1),frequencies=['unique','daily','weekly','monthly'];recurrences[2].textContent='Hebdomadaire';
  const recurrence=el('div','','e04-recurrence'),frequency=field(recurrence,'Fréquence','e04-frequency','recurrenceFrequency',rule?.frequency||'unique','select');frequency.parentElement.hidden=true;for(const value of frequencies)frequency.add(new Option(value,value));frequency.value=rule?.frequency||'unique';
  const start=field(recurrence,'Première attribution de la série','e04-recurrence-start','recurrenceStart',row?.recurrence?.rules[0]?.start||native.elements.recurrenceStart.value,'date');start.readOnly=!!row?.recurrence;
  const days=el('fieldset','','e04-weekdays');days.append(el('legend','Jours de la semaine'));for(const[index,label]of ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'].entries()){const wrapper=el('label',''),input=document.createElement('input');input.type='checkbox';input.name='recurrenceDay';input.value=String(index);input.checked=(rule?.weekdays||[Number(native.elements.recurrenceWeekdays.value)]).includes(index);input.setAttribute('aria-label',['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'][index]);wrapper.append(input,document.createTextNode(label));days.append(wrapper);}
  const monthWrapper=el('div',''),month=field(monthWrapper,'Jour du mois','e04-month-day','recurrenceMonthDay',rule?.monthDay||native.elements.recurrenceMonthDay.value,'number');month.min='1';month.max='31';monthWrapper.append(el('p','Pour un mois plus court, la mission tombe le dernier jour du mois.','e04-availability'));
  const state=field(recurrence,'État de la série','e04-series-state','recurrenceState','','select');for(const[value,label]of [['active','Active'],['paused','Suspendue'],['stopped','Arrêtée définitivement']])state.add(new Option(label,value));state.value=rule?.state||'active';recurrence.append(days,monthWrapper,el('p','Attribution automatique à chaque occurrence. La date limite reste facultative ; l’historique et les occurrences déjà enregistrées sont conservés.','e04-availability'));
  function recurrenceUI(){const value=frequency.value;for(const[b,index]of recurrences.map((b,index)=>[b,index])){b.setAttribute('aria-pressed',String(frequencies[index]===value));b.disabled=Boolean(row?.seriesId||row?.recurrence&&index===0||rule?.state==='stopped');}start.parentElement.hidden=value==='unique';days.hidden=value!=='weekly';monthWrapper.hidden=value!=='monthly';state.parentElement.hidden=value==='unique';state.disabled=Boolean(row?.seriesId||rule?.state==='stopped');}
  recurrences.forEach((b,index)=>{b.disabled=false;b.removeAttribute('title');b.classList.remove('bg-surface-container-high','text-primary','font-bold','shadow-sm','shadow-inner');bind(b,'rg-mission-frequency',{value:frequencies[index]});b._missionFrequency=()=>{frequency.value=frequencies[index];recurrenceUI();};});q('.recurrence-btn',assignment).parentElement.after(recurrence);recurrenceUI();
  if(row?.seriesId){recurrence.replaceChildren(el('p','Vous modifiez cette occurrence uniquement. Son état et ses runes sont indépendants.','e04-availability'),button('rg-mission-edit','Modifier ou arrêter la série',{record:row.seriesId}));for(const b of recurrences)b.disabled=true;}
  const efforts=E.win().DobbyFamilyMissions.efforts;all('.effort-btn',deadline).forEach((prototype,index)=>{const effort=efforts[index],card=choice(prototype,'effort',effort.id,effort.label+' — '+effort.amount+' runes');q('input',card).checked=row?.customRunes===undefined&&(row?.effort||'regular')===effort.id;card.removeAttribute('data-reward');q('.font-headline-sm',card).textContent=String(effort.amount);const name=q('span',card);name.textContent=effort.label;name.classList.add('e04-effort-name');prototype.replaceWith(card);});
  const effortLabel=q('#effort-selector').previousElementSibling;effortLabel.replaceChildren(q('.material-symbols-outlined',effortLabel),document.createTextNode('Niveau d’effort & récompenses'));
  if(row?.individualRunes||!row&&E.win().DobbySharedRunesV3?.progressAvailable?.()){
   const approvalLabel=el('label','Validation par un parent requise'),approval=document.createElement('input');
   approval.type='checkbox';approval.name='approvalRequired';approval.value='true';approval.checked=row?.approvalRequired===true;
   approvalLabel.prepend(approval);deadline.append(approvalLabel);
   const updateApproval=()=>{
    const selected=all('[name=assigneeIds]:checked',memberGrid);
    approval.disabled=Boolean(q('input',everyone)?.checked)||!selected.length||selected.some(input=>members.get(input.value)?.memberCategory!=='child');
    approvalLabel.hidden=approval.disabled;
   };
   assignment.addEventListener('change',updateApproval);updateApproval();
  }
  const runes=q('#custom-runes');runes.disabled=false;runes.name='customRunes';runes.value=row?.customRunes??'';runes.placeholder='Nombre entier, zéro accepté';runes.inputMode='numeric';runes.pattern='[0-9]+';runes.closest('div').classList.add('e04-runes');q('label[for="custom-runes"]').textContent='Runes personnalisées';
  function rewardUI(){for(const input of all('[name=effort]',deadline))input.required=!runes.value;runes.setCustomValidity(runes.value&&!/^\d+$/.test(runes.value)?'Saisissez un entier positif ou nul.':'');}
  runes.addEventListener('input',()=>{for(const input of all('[name=effort]',deadline))input.checked=false;rewardUI();});for(const input of all('[name=effort]',deadline))input.addEventListener('change',()=>{runes.value='';rewardUI();});
  const sharing=el('p','','e04-availability');sharing.dataset.missionSharing='';sharing.setAttribute('role','status');
  runes.closest('div').after(el('p','Une seule récompense totale, partagée entre les participants réels.','e04-availability'));
  form.prepend(sharing);
  const time=q('#time-display'),dateRow=time.parentElement.parentElement.parentElement;time.parentElement.parentElement.remove();dateRow.classList.add('e04-date-row');due.type='date';due.name='due';due.value=row?.due||'';due.readOnly=Boolean(row?.recurrence||row?.seriesId);due.lang='fr-BE';due.setAttribute('aria-label','Date limite de la mission');due.previousElementSibling.textContent='Date limite';
  const dateBlock=dateRow.parentElement;dateBlock.querySelector('label').replaceChildren(document.createTextNode('Pour quand faut-il terminer la mission ?'));
  const dateButtons=all('.quick-date-btn',deadline),dateLabels=['Pas de date limite',"Aujourd'hui",'Demain','Choisir une date'];dateButtons.forEach((b,index)=>{b.textContent=dateLabels[index];b.classList.remove('bg-primary','text-on-primary','font-bold','shadow-sm');bind(b,'rg-mission-date',{value:['none','today','tomorrow','precise'][index]});b.disabled=due.readOnly;});
  const dateChoice=field(deadline,'Choix de date','e04-date-choice','deadlineChoice',row?.due?'precise':'none');dateChoice.hidden=true;dateChoice.parentElement.hidden=true;
  due.addEventListener('input',()=>{dateChoice.value='precise';missionDates();});missionDates();
  for(const section of all('main section'))if(!form.contains(section))section.remove();for(const footer of all('footer',form))footer.remove();
  const heading=row?'Modifier la mission':'Nouvelle Mission',sourceHeader=q('body > header');sourceHeader.querySelector('h1').textContent=heading;for(const b of all('button',sourceHeader))bind(b,'rg-missions');sourceHeader.querySelector('div.w-8')?.remove();const h=el('h1',heading,'sr-only');h.id='e04-title';c.main.prepend(h);form.setAttribute('aria-labelledby',h.id);
  save.removeAttribute('form');save.type='button';bind(save,'rg-save');save.lastElementChild.textContent=row?'Enregistrer les modifications':'Inscrire la mission au registre';
  const step=field(form,'Étape du brouillon','e04-wizard-step','wizardStep','1');step.parentElement.hidden=true;step.hidden=true;
  const navigation=el('div','','e04-wizard-navigation'),back=el('button','Retour','fa-button'),next=el('button','Suivant','fa-button'),progress=el('p','','e04-availability');back.type=next.type='button';progress.setAttribute('aria-live','polite');navigation.append(back,progress,next);form.append(navigation);
  function showStep(value,focus=false){const n=Math.max(1,Math.min(3,Number(value)||1));step.value=String(n);form.dataset.missionStep=String(n);sections.forEach((section,index)=>{section.hidden=index!==n-1;});back.hidden=n===1;next.hidden=n===3;save.hidden=n!==3;progress.textContent='Étape '+n+' sur 3';if(focus)sections[n-1].querySelector('input:not([hidden]),textarea,select')?.focus();}
  function nextStep(){const current=Number(step.value);for(const input of all('input,textarea,select',sections[current-1]))if(!input.reportValidity())return false;if(current===2&&frequency.value==='weekly'&&!all('[name=recurrenceDay]:checked',form).length){days.querySelector('input').setCustomValidity('Choisissez au moins un jour.');days.querySelector('input').reportValidity();return false;}showStep(current+1,true);return true;}
  days.addEventListener('change',()=>days.querySelector('input')?.setCustomValidity(''));bind(back,'rg-mission-back');bind(next,'rg-mission-next');form._missionBack=()=>showStep(Number(step.value)-1,true);form._missionNext=nextStep;showStep(1);
  const problem=missionIssue(row,native);if(problem){for(const f of form.elements)f.disabled=true;save.disabled=true;form.append(note(problem));}
  queueMicrotask(()=>{if(due.isConnected){missionDates();recurrenceUI();rewardUI();showStep(step.value);}});
 }
 function missionDates(kind){
  const due=q('#date-display'),choice=q('#e04-date-choice');if(!due||!choice)return;const today=E.win().DobbyFamilyMissions.today(),dates={none:'',today,tomorrow:E.win().DobbyFamilyMissions.addDays(today,1)};
  if(kind){choice.value=kind;if(kind!=='precise')due.value=dates[kind]??'';}
  due.required=choice.value==='precise'&&!due.readOnly;due.closest('.e04-date-row').hidden=choice.value!=='precise';for(const b of all('.quick-date-btn'))b.setAttribute('aria-pressed',String(b.dataset.value===choice.value));
  if(kind==='precise'){due.focus();try{due.showPicker?.();}catch{}}
 }
 function saveMissionForm(form,ctx){
  c={...c,...ctx};if(c.ui.view!=='mission-edit'||form.dataset.missionSaving==='true')return;
  if(Number(form.elements.wizardStep.value)<3){form._missionNext();return;}
  if(!form.reportValidity())return;
  const row=E.read().state.manualMissions.find(m=>m.id===c.ui.record);
  if(c.ui.record&&!row)throw Error('Mission introuvable. Aucune tâche recréée.');
  if(JSON.stringify(row||null)!==form.dataset.missionBaseline)throw Error('Cette mission a changé depuis son ouverture. Votre brouillon est conservé ; vérifiez la nouvelle version avant d’enregistrer.');
  const native=nativeMission(row?.id),problem=missionIssue(row,native);if(problem)throw Error(problem);
  const values=Object.fromEntries(new FormData(form));values.participantVersion='1';values.assigneeIds=JSON.stringify([...form.querySelectorAll('[name=assigneeIds]:checked')].map(x=>x.value));values.allFamily=String(form.querySelector('[name=allFamily]')?.checked===true);values.assigneeId='';values.approvalRequired=values.approvalRequired||'false';if(values.customRunes?.trim())values.effort='custom';else values.customRunes='';values.recurrenceWeekdays=[...form.querySelectorAll('[name=recurrenceDay]:checked')].map(x=>x.value).join(',');
  form.dataset.missionSaving='true';try{E.submit('fmsForm',values);if(!E.win().document.getElementById('fmsLayer').hidden)throw Error(E.lastError||'La mission n’a pas été enregistrée.');return goMissions();}catch(error){delete form.dataset.missionSaving;throw error;}
 }
 function chat(variant){window.DobbyChat.mount(c,variant);}
 function search(){const query=E.read().state.globalQuery||'',input=q('#search-input');input.value=query;input.placeholder='Rechercher dans les fiches locales';input.setAttribute('aria-label','Recherche locale DOBBY');const result=q('#state-results-view'),empty=q('#state-empty-view'),zero=q('#state-zero-view');result.hidden=false;result.classList.remove('hidden');result.replaceChildren();empty?.remove();zero?.remove();for(const id of ['btn-state-results','btn-state-empty','btn-state-zero'])q('#'+id)?.remove();
 const dom=new DOMParser().parseFromString(E.evaluate('return xsearch();'),'text/html'),nativeRows=[...dom.querySelectorAll('[data-extra]')].filter(b=>b.dataset.id);for(const b of nativeRows){const original=b.closest('.doc-row'),title=original.querySelector('strong')?.textContent||'',meta=original.querySelector('.muted')?.textContent||'',proto=q('#state-results-view h2',c.pristine)?.closest('[class*=rounded]'),card=proto?document.importNode(proto,false):box();card.classList.add('rg-search-card');card.append(el('h2',title,'font-headline-sm text-primary'),note(meta),button('rg-search-open','Ouvrir',{kind:b.dataset.extra,record:b.dataset.id}));result.append(card);}result.prepend(note(query.trim()?nativeRows.length+' résultat(s) affiché(s)':'Saisissez un mot pour rechercher.'));if(query.trim()&&!nativeRows.length)result.append(note('Aucun résultat.'));result.append(note('Recherchez parmi les contacts, listes, documents, mémos, équipements et recettes.'));input.oninput=()=>{E.evaluate('st.globalQuery=p.value;',{value:input.value});const pos=input.selectionStart;search();q('#search-input').focus();q('#search-input').setSelectionRange(pos,pos);};const clear=q('#clear-search');bind(clear,'rg-search-clear');if(clear){clear.classList.remove('hidden');clear.hidden=!query;}}
 function result(kind,id){const view={contactedit:'contact-edit',listopen:'list-detail',docopen:'document',noteopen:'memo-edit',houseopen:'equipment'}[kind];if(view)return target(view,id);if(kind==='recipeopen'){location.href='./index.html#recipe?id='+encodeURIComponent(id);return;}}
 function menu(){
  if(window.DobbyStitchV7.childAccess().restricted){
   const cards=q('#menu-sections');cards.replaceChildren();
   for(const [view,href,glyph,label] of [
    ['rg-home','./traverse.html','explore','Accueil'],['rg-missions','./missions.html','history_edu','Missions et participations'],
    ['rg-taverne','./index.html#taverne','skillet','Repas'],['rg-recipes','./index.html#recipes','menu_book','Grimoire des recettes'],
    ['rg-shop','./index.html#shop','shopping_cart','Courses'],['salon',rootUrl('salon'),'family_restroom','Famille'],
    ['personal',rootUrl('personal'),'person','Profil magique'],['settings-magic',rootUrl('settings-magic'),'auto_awesome','Ambiance magique']
   ]){
    const card=el('a','','module-item rg-menu-card');card.href=href;bind(card,view);
    const icon=el('span',glyph,'rg-menu-icon material-symbols-outlined'),arrow=el('span','chevron_right','rg-menu-chevron material-symbols-outlined');
    icon.setAttribute('aria-hidden','true');arrow.setAttribute('aria-hidden','true');card.append(icon,el('span',label,'rg-menu-label'),arrow);cards.append(card);
   }
  }
  const search=q('#global-module-search');search.placeholder='Rechercher dans le menu…';search.value=menuQuery;search.oninput=()=>{menuQuery=search.value;filterMenu();};bind(q('#clear-search-btn'),'rg-menu-clear');
  if(window.DobbyHealthRuntime){
   const slot=el('div','');slot.dataset.healthMenu='';slot.style.display='contents';q('#menu-sections').append(slot);
   new MutationObserver(()=>{if(slot.isConnected)filterMenu();}).observe(slot,{childList:true});
   window.DobbyHealthRuntime.mountMenu(slot,()=>{
    const card=el('a','','module-item rg-menu-card');card.href=rootUrl('health');bind(card,'health');
    const icon=el('span','favorite','rg-menu-icon material-symbols-outlined'),chevron=el('span','chevron_right','rg-menu-chevron material-symbols-outlined');
    icon.setAttribute('aria-hidden','true');chevron.setAttribute('aria-hidden','true');card.append(icon,el('span','Santé','rg-menu-label'),chevron);
    return card;
   });
  }
  filterMenu();
  if(window.DobbyAdminAccess?.enabled())void window.DobbyAdminAccess.decorateMenu({...c,filterMenu});
 }
 function filterMenu(){const clear=q('#clear-search-btn');if(clear)clear.hidden=!menuQuery;const needle=menuQuery.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'');let count=0;for(const card of all('#menu-sections .module-item')){const label=q('.rg-menu-label',card).textContent.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'');card.hidden=!label.includes(needle);if(!card.hidden)count++;}q('#no-module-found').hidden=count>0;}
 function settings(){
  c.main.classList.add('rg-settings-page');
  const title=el('h1','Paramètres','font-headline-lg-mobile text-headline-lg-mobile text-primary'),description=el('p','Personnalisez DOBBY et prenez soin des données du foyer.','rg-settings-description'),cards=el('div','','rg-menu-cards');
  for(const [view,glyph,label,subtitle]of [['settings-magic','auto_awesome','Ambiance magique','Effets visuels et sons de DOBBY'],['members','family_restroom','Gestion du foyer','Membres, invitations et accès familiaux'],['backup','save','Données et sauvegardes','Sauvegarder, restaurer et retrouver les anciens documents']]){
   const card=el('a','','rg-menu-card');card.href=rootUrl(view)+'?origin=settings';card.dataset.settingsCard=view;bind(card,view,{origin:'settings'});
   const icon=el('span',glyph,'rg-menu-icon material-symbols-outlined'),chevron=el('span','chevron_right','rg-menu-chevron material-symbols-outlined'),copy=el('span','','rg-settings-copy');icon.setAttribute('aria-hidden','true');chevron.setAttribute('aria-hidden','true');copy.append(el('span',label,'rg-menu-label'),el('span',subtitle,'rg-settings-description'));card.append(icon,copy,chevron);cards.append(card);
  }
  c.main.replaceChildren(title,description,cards);settingsSync();
  const recovery=el('section','','rg-settings-recovery');
  recovery.hidden=true;
  c.main.append(recovery);
  window.DobbyShoppingUI?.mountSettings(recovery,{contextual:true});
 }
 function settingsSync(){
  if(document.body.dataset.familyView!=='settings')return;
  const api=E.win().DobbyFamilyUI,context=api?.getContext?.();
  if(navigator.onLine&&!context){q('[data-settings-sync]')?.remove();return;}
  const error=api?.grocery?.read?.().error;
  const status=!navigator.onLine?'Hors ligne — les données locales restent disponibles.':error?'Connexion du foyer à vérifier.':api.getModuleStatus('family');
  const existing=q('[data-settings-sync]');if(existing?.dataset.status===status)return;existing?.remove();
  const row=el('div','','rg-settings-sync');row.dataset.settingsSync='true';row.dataset.status=status;row.setAttribute('role','status');row.append(el('p',status));
  if(navigator.onLine&&context&&/erreur|échec|conflit|à vérifier|non synchronisées|incompatible/i.test(status))row.append(button('rg-settings-sync','Réessayer la connexion'));
  c.main.append(row);
 }
 function magicSettings(){
  const restricted=window.DobbyStitchV7.childAccess().restricted;
  c.main.classList.add('rg-settings-page');c.main.replaceChildren(button(restricted?'menu':'settings',restricted?'Retour au menu':'Retour aux paramètres'),el('h1','Ambiance magique','font-headline-lg-mobile text-headline-lg-mobile text-primary'));
  const panel=el('section','','rg-settings-panel');panel.setAttribute('aria-label','Effets visuels et sons de DOBBY');
  for(const [name,label]of [['effects','Effets magiques'],['seasonalDecorations','Décorations saisonnières'],['sound','Sons']]){
   const control=el('button','','rg-settings-switch');control.type='button';control.dataset.e01Toggle=name;control.dataset.settingsPreference=name;control.dataset.magicControl='true';control.setAttribute('role','switch');control.setAttribute('aria-label',label);
   const track=el('span','','rg-settings-track');track.setAttribute('aria-hidden','true');control.append(el('span',label),track);panel.append(control);
  }
  c.main.append(panel);
 }
 window.addEventListener('online',settingsSync);window.addEventListener('offline',settingsSync);setInterval(settingsSync,2000);
 function personal(){window.DobbyMagicProfile.render(c);}

 R.register({views,prepare(view){if(view==='chat-2')return window.DobbyChat.prepare();if(view==='mission-edit')return R.until(()=>!!E.win().DobbyFamilyMissions?.available);},back(view){return view==='mission-edit'?goMissions():target(view==='settings-magic'?'settings':view==='settings'?'menu':view==='chat-2'?'chat':'salon');},render(view,ctx){c=ctx;if(view==='mission-edit')mission();else if(view==='chat'||view==='chat-2')chat(view==='chat-2');else if(view==='search')search();else if(view==='menu')menu();else if(view==='settings')settings();else if(view==='settings-magic')magicSettings();else personal();},act(action,b,ctx){c={...c,...ctx};const id=b.dataset.record||c.ui.record;if(action==='rg-settings-sync')return R.lock(async()=>{await E.win().DobbyFamilyUI.grocery.sync();settingsSync();});if(action==='rg-mission-back')return q('#rg-form')._missionBack();if(action==='rg-mission-next')return q('#rg-form')._missionNext();if(action==='rg-mission-frequency')return b._missionFrequency();if(action==='rg-mission-date')return missionDates(b.dataset.value);if(action==='rg-mission-unique')return;if(action==='rg-missions')return goMissions();if(action==='rg-home'){location.href='./traverse.html';return;}if(['rg-taverne','rg-recipes','rg-shop'].includes(action)){location.href='./index.html#'+({'rg-taverne':'taverne','rg-recipes':'recipes','rg-shop':'shop'})[action];return;}if(action==='rg-mission-edit')return target('mission-edit',id);if(action.startsWith('rg-chat-'))return window.DobbyChat.act(action,b);if(action==='rg-search-clear'){E.evaluate('st.globalQuery="";');return search();}if(action==='rg-search-open')return result(b.dataset.kind,id);if(action==='rg-menu-clear'){menuQuery='';q('#global-module-search').value='';filterMenu();q('#global-module-search').focus();return;}},submit(form,ctx){return saveMissionForm(form,ctx);}});
 const participationLabels={open:'À faire',future:'À venir',missed:'Manquée',pending:'En attente d’un parent',refused:'À reprendre',credited:'Terminée'};
 function individualParticipation(row,state,transport){
  const returnFocus=document.activeElement,dialog=el('dialog','','dv7-participant-dialog'),progress=transport?.readProgress?.();
  const problem=el('p','');problem.setAttribute('role','alert');
  const heading=el('h2',row.title);heading.id='dv7-individual-title';dialog.setAttribute('aria-labelledby',heading.id);dialog.append(heading);
  if(!progress)dialog.append(el('p','Le partage des participations est indisponible.'));
  else {
   const access=window.DobbyStitchV7.childAccess(),scope=window.DobbyStitchV7.accountScope();
   const {entries}=progress,category=access.restricted?'child':progress.category,memberId=access.restricted?access.memberId:progress.memberId,today=E.win().DobbyFamilyMissions.today();
   const ids=(row.assigneeIds||[]).filter(id=>category==='parent'||id===memberId);
   const firstStatus=id=>entries.findLast(record=>record.missionId===row.id&&record.memberId===id);
   if(!ids.length)dialog.append(el('p','Cette mission n’est pas attribuée à ce profil.'));
   for(const id of ids){
    const person=state.familyMembers.find(m=>m.id===id);
    const history=entries.filter(record=>record.missionId===row.id&&record.memberId===id),last=firstStatus(id);
    const status=transport.participationStatus(row,last,today),block=el('section','');
    block.append(el('h3',person?.name||id),el('p',participationLabels[status]));
    if(history.some(record=>record.note))block.append(el('p',history.findLast(record=>record.note).note));
    if(last?.status==='credited')block.append(el('p',last.amount+' Runes'+(last.action==='regularize'?' · Régularisation':'')+'.'));
    const actions=(status==='open'||status==='refused')?[['submit',row.approvalRequired?'Soumettre':'Terminer']]:
     category==='parent'&&status==='pending'?[['approve','Valider'],['refuse','Refuser']]:
     category==='parent'&&status==='missed'?[['regularize','Régulariser']]:[];
    if(actions.some(([kind])=>kind==='refuse'||kind==='regularize')){
     const label=el('label','Commentaire facultatif'),input=document.createElement('textarea');input.maxLength=240;
     label.append(input);block.append(label);
    }
    for(const [kind,label] of actions){
     const button=el('button',label);button.type='button';
     button.addEventListener('click',async()=>{
      if(window.DobbyStitchV7.accountScope()!==scope)return;
      for(const item of dialog.querySelectorAll('button'))item.disabled=true;
      problem.textContent='';
      const note=block.querySelector('textarea')?.value.trim();
      try{
       await window.DobbyStitchV7.withMissionSound(()=>transport.recordProgress({kind,missionId:row.id,memberId:id,...(note&&['refuse','regularize'].includes(kind)?{note}:{})}));
       dialog.close();window.DobbyStitchV7?.refresh();
      }catch(error){
       problem.textContent=error.message;
       for(const item of dialog.querySelectorAll('button'))item.disabled=false;
      }
     });block.append(button);
    }
    dialog.append(block);
   }
  }
  const close=el('button','Fermer');close.type='button';close.addEventListener('click',()=>dialog.close());
  dialog.append(problem,close);document.body.append(dialog);
  dialog.addEventListener('close',()=>{dialog.remove();returnFocus?.focus();},{once:true});dialog.showModal();
 }
 function missionParticipants(id){
  const state=E.read().state,row=state.manualMissions.find(m=>m.id===id);if(!row)throw Error('Mission introuvable');
  const app=window.DobbyStitchV7,access=app.childAccess(),scope=app.accountScope();
  if(access.restricted&&(!app.ownMission(row,access)||!row.individualRunes&&(row.childCompletionAllowed!==true||row.status!=='open')))throw Error('Cette participation n’est pas disponible pour ce compte.');
  if(row.individualRunes){individualParticipation(row,state,E.win().DobbySharedRunesV3);return;}
  const native=E.win().DobbyFamilyMissions,ids=access.restricted?[access.memberId]:native.completionCandidateIds(row),members=ids.map(id=>state.familyMembers.find(m=>m.id===id)).filter(Boolean),dialog=el('dialog','','dv7-participant-dialog'),form=el('form',''),heading=el('h2',access.restricted?'Confirmer ma réalisation':'Qui a réellement participé ?'),description=el('p',access.restricted?row.title:'Une seule récompense totale, répartie uniquement entre les participants choisis.'),problem=el('p','');problem.setAttribute('role','alert');dialog.setAttribute('aria-labelledby','dv7-participant-title');heading.id='dv7-participant-title';form.append(heading,description);
  if(!access.restricted)for(const member of members){const label=el('label',''),input=document.createElement('input');input.type='checkbox';input.name='participant';input.value=member.id;input.setAttribute('aria-label',member.name||member.firstName||'Membre');label.append(input,window.DobbyMemberAvatar.create(member,{className:'e04-avatar'}),document.createTextNode(member.name||member.firstName||'Membre'));form.append(label);}
  const confirm=el('button','Confirmer la mission'),cancel=el('button','Annuler');confirm.type='submit';cancel.type='button';cancel.onclick=()=>dialog.close();form.append(problem,confirm,cancel);dialog.append(form);document.body.append(dialog);const returnFocus=document.activeElement;dialog.addEventListener('close',()=>{dialog.remove();returnFocus?.focus?.();});
  const engine=E.win(),listeners=new AbortController();
  let submitting=false;
  function updateEligibility(){
   if(submitting)return;
   const missing=!members.length&&!native.canCompleteWithoutParticipants(row);
   const waiting=native.requiresSync()&&!engine.DobbySharedRunesV3?.available?.()&&!native.canCompleteSharedV2?.(row);
   problem.textContent=missing?'Les personnes attribuées ne sont plus disponibles. Vérifiez l’attribution avant de terminer.':waiting?'Participation et partage de Runes en attente de validation serveur. Mission et soldes conservés.':'';
   confirm.disabled=missing||waiting;
  }
  if(!members.length&&!native.requiresSync()&&native.canCompleteWithoutParticipants(row))description.textContent='Aucun membre pouvant recevoir des Runes. La mission sera terminée sans récompense.';
  for(const event of ['dobby:access-change','dobby:missions-capability'])engine.addEventListener(event,updateEligibility,{signal:listeners.signal});
  dialog.addEventListener('close',()=>listeners.abort(),{once:true});
  updateEligibility();
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(confirm.disabled||app.accountScope()!==scope)return;
   submitting=true;confirm.disabled=true;
   try{
    const participants=access.restricted?ids:[...new FormData(form).getAll('participant')];
    await app.withMissionSound(()=>native.complete(id,participants));
    dialog.close();app.refresh();
   }catch(error){submitting=false;updateEligibility();problem.textContent=error.message;}
  });dialog.showModal();
 }
 window.DobbyMissionParticipants=Object.freeze({open:missionParticipants});
 document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-dv7-complete],[data-dv7-reopen]');if(!b)return;
  const app=window.DobbyStitchV7;
  event.preventDefault();event.stopImmediatePropagation();if(b.disabled||!b.dataset.dv7Complete&&app.childAccess().restricted)return;
  try{
   if(b.dataset.dv7Complete)missionParticipants(b.dataset.dv7Complete);
   else{b.disabled=true;await app.withMissionSound(()=>E.win().DobbyFamilyMissions.reopen(b.dataset.dv7Reopen));app.refresh();}
  }catch(error){const status=el('p',error.message,'fa-note');status.setAttribute('role','alert');document.querySelector('main').prepend(status);}
  finally{if(b.isConnected)b.disabled=false;}
 },true);
 // The existing Missions root uses the same original source, with separate native manual/automatic actions.
 window.DobbyToolsRoots={missions(data){const main=document.querySelector('main'),section=[...main.querySelectorAll('section')].find(s=>s.querySelector('h2')?.textContent.includes('Missions Prioritaires')||s.querySelector('h2')?.textContent.includes('Bibliothèque des Missions'));if(!section)return false;section.dataset.stitchMissions='true';const sample=section.querySelector('[class*=rounded]')?.cloneNode(false);function group(label,rows,manual){const block=document.createElement('section');block.className='space-y-3';block.append(el('h3',label,'font-headline-sm text-primary'));for(const row of rows){const card=sample?.cloneNode(false)||document.createElement('article');card.className='rg-root-mission rounded-xl bg-surface-container p-4 flex flex-col gap-2';card.append(el('h4',row.title,'font-headline-sm text-on-surface'),el('p',manual?[row.category,data.familyMembers?.find(m=>m.id===row.assigneeId)?.name||'Non attribuée',row.due||'Sans échéance'].join(' · '):[row.sourceLabel,row.due||'Sans échéance'].filter(Boolean).join(' · ')));if(manual){const edit=document.createElement('a');edit.href=rootUrl('mission-edit',row.id);edit.dataset.dv7MissionEdit=row.id;edit.className='fa-button';edit.textContent='Modifier';card.append(edit);for(const[action,label]of [['toggle',row.status==='done'?'Rouvrir':'Terminer'],['delete','Supprimer']]){const b=el('button',label,'fa-button');b.type='button';b.dataset.dv7Manual=action;b.dataset.record=row.id;card.append(b);}}else if(row.state==='open'){const b=el('button','Terminer','fa-button');b.type='button';b.dataset.dv7Automatic=row.key;card.append(b);}block.append(card);}if(!rows.length)block.append(el('p','Aucune mission dans ce registre.','font-body-md text-on-surface-variant'));return block;}section.replaceChildren(el('h2','La Bibliothèque des Missions','font-headline-sm text-on-surface'));const add=document.createElement('a');add.href=rootUrl('mission-edit');add.className='fa-button';add.textContent='Créer une mission';add.dataset.dv7MissionEdit='';const status=el('p',E.win().DobbyFamilyUI?.getModuleStatus('missions')||'Partage à vérifier','font-body-md text-on-surface-variant'),sync=el('button','Synchroniser le foyer','fa-button');sync.dataset.dv7MissionSync='true';section.append(status,sync,add,group('Missions manuelles — À faire ensemble',(data.manualMissions||[]).filter(m=>m.status!=='done'),true),group('Missions manuelles terminées',(data.manualMissions||[]).filter(m=>m.status==='done'),true),group('Missions automatiques',(data.autoTasks||[]).filter(m=>m.state==='open'),false),group('Missions automatiques terminées',(data.autoTasks||[]).filter(m=>m.state==='done'),false));return true;}};
 document.addEventListener('click',event=>{const b=event.target.closest('[data-dv7-manual],[data-dv7-automatic],[data-dv7-mission-sync]');if(!b)return;event.preventDefault();event.stopImmediatePropagation();if(window.DobbyStitchV7.childAccess().restricted)return;try{E.evaluate('st.extraPage="";go("missions");');if(b.dataset.dv7MissionSync){E.action('fvAction','sync');return;}if(b.dataset.dv7Manual){const row=E.read().state.manualMissions.find(m=>m.id===b.dataset.record);if(b.dataset.dv7Manual==='toggle'&&row?.status==='open'){missionParticipants(row.id);return;}E.action('fmsAction',b.dataset.dv7Manual,{id:b.dataset.record});}else{const input=[...E.win().document.querySelectorAll('[data-autotask]')].find(n=>n.dataset.autotask===b.dataset.dv7Automatic);if(!input)throw Error('Mission automatique indisponible.');input.checked=true;input.dispatchEvent(new (E.win().Event)('change',{bubbles:true}));}window.DobbyStitchV7.refresh();}catch(error){const status=el('p',error.message,'fa-note');status.setAttribute('role','alert');document.querySelector('main').prepend(status);}},true);
 window.DobbyToolsAccess=Object.freeze({reset(){c=null;menuQuery='';}});
})();
