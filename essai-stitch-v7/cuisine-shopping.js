/* Single shopping list presentation. Native writers and sync stay in cuisine-list.js. */
window.DobbyShoppingUI=(()=>{'use strict';
let c;const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],cleanDate=d=>new Date(d+'T12:00:00').toLocaleDateString('fr-BE',{weekday:'short',day:'numeric',month:'short'});
const symbol=name=>{const s=document.createElement('span');s.className='material-symbols-outlined';s.setAttribute('aria-hidden','true');s.textContent=name;return s;};
const quantity=(n,singular,plural=singular+'s')=>n+' '+(n===1?singular:plural);
const dayAt=(day,offset)=>c.E.evaluate('return addDays(p.day,p.offset);',{day,offset});
const childReadOnly=()=>window.DobbyFamilyStitch?.sharedReadOnly?.()===true;
const restricted=()=>window.DobbyStitchV7?.childAccess().restricted===true;
const readOnlyReason='Les courses sont en lecture seule pour ce profil.';
const readOnlyActions=new Set(['e072-add','e072-edit','e072-save','e072-home','e072-home-all','e072-home-partial','e072-home-save','e072-home-clear','e072-delete','e072-confirm-delete','e072-check','e072-preview','e072-confirm','e072-transfer','e072-confirm-transfer','e072-finish','e072-confirm-finish','e072-conflict-server','e072-conflict-local']);
const homeWarning=state=>state.homeSupported===false?'Disponibilité partagée indisponible : mise à jour de la base requise.':'Disponibilité partagée indisponible : vérification en attente.';
let shopDialog=null,purchasedOpen=true,working=false,successMessage='';
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
function render(data,context){
c=context;
const {E,bind,text,button,input,empty}=c,model=window.DobbyCuisineList,state=model.snapshot(E),main=$('main'),hero=main.querySelector('img').parentElement;
document.body.classList.add('e07-shop');hero.dataset.e07Hero='';hero.classList.add('e07-hero');
hero.nextElementSibling?.remove();
for(const el of [...hero.querySelectorAll('*')])if(!el.children.length&&/Mode marché|supermarché prêt/.test(el.dataset.stitchText||el.textContent))el.parentElement.remove();
const kicker=[...hero.querySelectorAll('*')].find(el=>!el.children.length&&/Panier enchanté/.test(el.dataset.stitchText||el.textContent))?.parentElement;if(kicker){kicker.dataset.e072Kicker='';kicker.textContent='✦ Panier enchanté du foyer ✦';}
const title=main.querySelector('h1');text(title,'Ma liste de courses');title.className="e071-heading font-['Playfair_Display'] text-[22px] font-bold text-[#fcf7ee] text-center mb-2 tracking-wide";
const rawScope=$('#sync-badge-btn'),scope=document.createElement('span');scope.className=rawScope.className+' e07-scope';scope.textContent=(state.shared?'Foyer · ':'')+state.status;rawScope.replaceWith(scope);$('#btn-sync-shared')?.parentElement.remove();
const details=main.querySelector('details');details.remove();const seal=[...main.querySelectorAll('strong')].find(el=>el.textContent.startsWith('Sceau'));seal?.closest('p')?.parentElement.remove();$('#cu-supplement')?.replaceChildren();
const holder=$('#shopping-list-sections'),sample=holder.querySelector('.shop-item.unchecked')?.cloneNode(true)||holder.querySelector('.shop-item').cloneNode(true),groupSample=holder.querySelector('section').cloneNode(true);holder.replaceChildren();holder.dataset.e072List='';

const done=state.items.filter(x=>x.done),available=state.items.filter(x=>!x.done&&x.qty===0&&x.atHomeQty>0),pending=state.items.filter(x=>!x.done&&!(x.qty===0&&x.atHomeQty>0)),groups=new Map();
const purchased=document.createElement('details');purchased.dataset.e072Purchased='';purchased.className='e072-purchased';purchased.open=purchasedOpen;purchased.ontoggle=()=>{purchasedOpen=purchased.open;};const summary=document.createElement('summary');summary.textContent=(done.length===1?'Article acheté':'Articles achetés')+` (${done.length})`;purchased.append(summary);
function row(item){const row=sample.cloneNode(true);row.dataset.e072Item=item.id;row.classList.add('e07-item');row.classList.remove('checked','unchecked');row.classList.add(item.done?'checked':'unchecked');row.dataset.checked=String(!!item.done);const name=row.querySelector('.item-title');text(name,item.name);name.classList.remove('truncate','opacity-75');name.classList.toggle('line-through',!!item.done);text(name.nextElementSibling,model.detail(item));name.parentElement.classList.add('e07-item-heading');text(row.querySelector('.item-subtitle'),[item.atHomeQty?'Déjà à la maison : '+model.detail({qty:item.atHomeQty,unit:item.unit})+' · Besoin : '+model.detail({qty:item.requiredQty,unit:item.unit}):item.origin||(item.done?'Acheté':'À acheter'),item.conflict?'Conflit à résoudre':item.pending?'En attente de synchronisation':''].filter(Boolean).join(' · '));row.querySelector('.item-subtitle').nextElementSibling?.remove();const check=row.querySelector('.check-btn');check.replaceChildren(symbol(item.done?'check_box':'check_box_outline_blank'));check.setAttribute('aria-label',(item.done?'Réactiver ':'Cocher ')+item.name);check.setAttribute('aria-pressed',String(!!item.done));bind(check,'e072-check',{id:item.id,done:String(!item.done)});check.disabled=!!item.conflict||item.qty===0;
const controls=document.createElement('div');controls.className='e072-item-controls';controls.innerHTML=item.conflict?button('e072-conflict-server','Garder la version du foyer',`data-id="${esc(item.id)}"`)+button('e072-conflict-local','Garder ma version',`data-id="${esc(item.id)}"`):button('e072-edit','Modifier',`data-id="${esc(item.id)}"`)+button('e072-delete','Supprimer',`data-id="${esc(item.id)}"`)+(!item.done?button('e072-home',item.atHomeQty?'Modifier la disponibilité':'Déjà à la maison',`data-id="${esc(item.id)}"`)+(item.atHomeQty?button('e072-home-clear','Annuler la disponibilité',`data-id="${esc(item.id)}"`):''):'');row.lastElementChild.append(controls);return row;}
for(const item of pending){const category=item.category||'Autres achats';let group=groups.get(category);if(!group){const section=groupSample.cloneNode(false),header=groupSample.firstElementChild.cloneNode(true),items=groupSample.lastElementChild.cloneNode(false);text(header.querySelector('h2'),category);text(header.querySelector('div > span'),'🧺');text(header.lastElementChild,quantity(pending.filter(x=>(x.category||'Autres achats')===category).length,'article'));section.append(header,items);holder.append(section);groups.set(category,group=items);}group.append(row(item));}
if(!pending.length)holder.append(empty(available.length?'Tous les articles restants sont déjà à la maison.':state.items.length?'Tous les articles sont achetés.':restricted()?'La liste du foyer est vide.':'Votre liste est vide. Ajoutez un article ou les ingrédients de vos menus.'));
for(const item of done)purchased.append(row(item));holder.after(purchased);
if(available.length){const atHome=document.createElement('section');atHome.className='e072-at-home';atHome.dataset.e072AtHome='';const h=document.createElement('h2');h.textContent='Déjà à la maison';atHome.append(h);for(const item of available)atHome.append(row(item));holder.after(atHome);}
text($('#progress-count-text'),`${done.length} / ${quantity(state.items.length,'article acheté','articles achetés')}`);text($('#remaining-count-text'),quantity(pending.length,'article restant','articles restants'));$('#remaining-count-text').parentElement.classList.add('e07-progress');const progress=$('#progress-bar-fill');progress.style.width=(state.items.length?done.length/state.items.length*100:0)+'%';progress.parentElement.setAttribute('role','progressbar');progress.parentElement.setAttribute('aria-label','Articles achetés');progress.parentElement.setAttribute('aria-valuemin','0');progress.parentElement.setAttribute('aria-valuemax',String(state.items.length||1));progress.parentElement.setAttribute('aria-valuenow',String(done.length));$('#progress-count-text').setAttribute('aria-live','polite');
const controls=[...main.querySelectorAll('button')].find(b=>b.querySelector('.material-symbols-outlined')?.textContent.trim()==='add_circle')?.parentElement,primary=controls.firstElementChild.cloneNode(true);controls.replaceChildren();controls.classList.add('e072-actions');primary.replaceChildren(symbol('add_circle'),document.createTextNode('Ajouter un article'));bind(primary,'e072-add');controls.append(primary);const importButton=primary.cloneNode(true);importButton.replaceChildren(symbol('restaurant'),document.createTextNode('Ajouter les ingrédients des menus'));bind(importButton,'e072-preview');controls.append(importButton);
const tools=document.createElement('div');tools.className='e072-tools';const finish=primary.cloneNode(true);finish.replaceChildren(symbol('shopping_bag'),document.createTextNode('Terminer les courses'));bind(finish,'e072-finish');finish.disabled=!done.some(x=>!x.conflict);tools.append(finish);if(successMessage){const success=document.createElement('p');success.dataset.e072Success='';success.setAttribute('role','status');success.textContent=successMessage;tools.append(success);}purchased.after(tools);
const status=document.createElement('div');status.className='e072-status';status.setAttribute('aria-live','polite');
if(state.error){const message=empty(state.error);message.setAttribute('role','alert');status.append(message);}
if(!restricted()&&state.shared&&state.homeSupported!==true){const message=document.createElement('p');message.textContent=homeWarning(state);message.setAttribute('role','alert');message.dataset.e072BackendGate='';status.append(message);}
if(!restricted()&&!state.shared)status.insertAdjacentHTML('beforeend',button('account','Connecter mon foyer'));
tools.after(status);
if(childReadOnly()){const reason=empty(readOnlyReason);reason.setAttribute('role','status');status.append(reason);for(const control of main.querySelectorAll('[data-cu-action]'))if(readOnlyActions.has(control.dataset.cuAction)){control.disabled=true;control.title=readOnlyReason;}}
renderDialog(state);
}
function renderDialog(state){
if(restricted()){shopDialog=null;closeOverlay();return;}
if(shopDialog){const {E,button,input}=c,model=window.DobbyCuisineList,done=state.items.filter(x=>x.done),pending=state.items.filter(x=>!x.done&&x.qty!==0);const dialog=document.createElement('section');dialog.className='cu-context e072-dialog';dialog.dataset.e072Dialog='';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','e072-dialog-title');
if(shopDialog.kind==='form'){dialog.innerHTML=`<form data-e072-form><h2>${shopDialog.id?'Modifier':'Ajouter'} un article</h2>`+input('e072-name','Article','text',shopDialog.item?.name||'','required maxlength="200"')+input('e072-qty','Quantité (facultative)','number',shopDialog.item?.requiredQty??shopDialog.item?.qty??'')+input('e072-unit','Unité','text',shopDialog.item?.unit||'','maxlength="40"')+button('e072-save','Enregistrer')+(shopDialog.id?button('e072-delete','Retirer cet article',`data-id="${esc(shopDialog.id)}"`):'')+button('e072-cancel','Annuler')+'</form>';}
else if(shopDialog.kind==='home'){const item=shopDialog.item,unsupported=state.shared&&state.homeSupported!==true;dialog.innerHTML='<h2>Déjà à la maison</h2><p>'+esc(item.name)+' · Besoin : '+esc(model.detail({qty:item.requiredQty,unit:item.unit}))+'</p><p>Seul le complément restera à acheter. Cette déclaration ne compte pas comme un achat.</p>'+(unsupported?'<p role="alert">'+esc(homeWarning(state))+'</p>':item.requiredQty==null?'<p>Précisez d’abord la quantité de cet article avec Modifier.</p>':button('e072-home-all','Tout est disponible')+button('e072-home-partial',"J’en ai une partie",`aria-expanded="${!!shopDialog.partial}"`)+(shopDialog.partial?'<form data-e072-home-form>'+input('e072-home-qty','Quantité disponible'+(item.unit?' ('+item.unit+')':''),'number',shopDialog.quantity??item.atHomeQty??'',`min="0" max="${item.requiredQty}" step="any" required`)+button('e072-home-save','Confirmer')+'</form>':''))+button('e072-cancel','Annuler');}
else if(shopDialog.kind==='import'){const rows=shopDialog.proposal.rows,range=shopDialog.range;dialog.innerHTML='<h2>Ajouter les ingrédients des menus</h2><p>Les repas de midi et du soir sont inclus, du début à la fin de la période. Vérifiez les quantités avant confirmation. Les quantités compatibles sont regroupées ; les articles déjà présents et les disponibilités déclarées sont pris en compte.</p><div class="e072-range">'+input('e072-start','Date de début','date',range.start)+input('e072-end','Date de fin incluse','date',range.end,`min="${esc(range.start)}"`)+'</div><div class="e072-range-shortcuts">'+[3,7,14].map(days=>button('e072-range-preset',days+' jours',`data-days="${days}" aria-pressed="${!shopDialog.dirty&&range.end===dayAt(range.start,days-1)}"`)).join('')+button('e072-range-custom','Personnalisée')+'</div>'+button('e072-range-refresh','Actualiser l’aperçu')+`<p data-e072-range-stale ${shopDialog.dirty?'':'hidden'}>Les dates ont changé. Actualisez l’aperçu avant de confirmer.</p><h3>Aperçu du ${esc(cleanDate(shopDialog.proposal.range.start))} au ${esc(cleanDate(shopDialog.proposal.range.end))}, dates incluses</h3>`+rows.map(x=>`<label class="e072-import-row"><input type="checkbox" data-e072-token="${esc(x.token)}" ${shopDialog.selected.includes(x.token)?'checked':''}><span>${esc(x.name)} — ${esc(model.detail(x))}${x.mode==='delta'?' en complément':x.mode==='update'?' (au lieu de '+esc(x.previousQty==null?'À préciser':x.previousQty)+' '+esc(x.unit)+')':''}<small>${esc(x.origin)}</small><small>${x.existingQty?'Déjà dans la liste : '+esc(model.detail({qty:x.existingQty,unit:x.unit}))+'. ':''}${x.atHomeQty?'À la maison : '+esc(model.detail({qty:x.atHomeQty,unit:x.unit}))+'. ':''}Total à acheter après import : ${esc(model.detail({qty:x.toBuyQty,unit:x.unit}))}</small></span></label>`).join('')+(rows.length?button('e072-confirm','Confirmer l’ajout',shopDialog.dirty?'disabled':''): '<p>Aucun nouvel ingrédient à ajouter sur cette période.</p>')+button('e072-cancel','Annuler');}
else if(shopDialog.kind==='delete'){dialog.innerHTML='<h2>Retirer cet article ?</h2><p>'+esc(shopDialog.item.name)+'</p>'+button('e072-confirm-delete','Confirmer le retrait')+button('e072-cancel','Annuler');}
else if(shopDialog.kind==='transfer'){dialog.innerHTML='<h2>Copier vers le foyer ?</h2><p>Les articles ci-dessous seront copiés dans la liste familiale. La liste de cet appareil reste conservée.</p>'+E.read().state.shopFinal.items.map(x=>`<p>${esc(x.name)} — ${esc(x.detail||'À préciser')}</p>`).join('')+button('e072-confirm-transfer','Confirmer la copie')+button('e072-cancel','Annuler');}
else {const count=done.filter(x=>!x.conflict&&shopDialog.ids.includes(x.id)).length;dialog.innerHTML=`<h2>Terminer les courses ?</h2><p>${quantity(count,'article acheté','articles achetés')} ${count===1?'sera retiré':'seront retirés'}. ${quantity(pending.length,'article non acheté','articles non achetés')} ${pending.length===1?'restera':'resteront'} dans la liste.${state.shared?' Les retraits du foyer suivront la synchronisation native.':''}</p>`+button('e072-confirm-finish','Confirmer la fin des courses',count?'':'disabled')+button('e072-cancel','Annuler');}
dialog.querySelector('h2').id='e072-dialog-title';mountOverlay(dialog);
}else closeOverlay();
}
async function action(action,el,context){
c={...c,...context};const {E,render:refresh}=c;
if(!action.startsWith('e072-'))return false;if(restricted()||childReadOnly()&&readOnlyActions.has(action))throw Error(readOnlyReason);if(working)return true;const model=window.DobbyCuisineList,state=model.snapshot(E),scope=window.DobbyStitchV7.accountScope();successMessage='';

if(action==='e072-add')shopDialog={kind:'form',scope:state.scope};
else if(action==='e072-edit')shopDialog={kind:'form',scope:state.scope,id:el.dataset.id,item:state.items.find(x=>x.id===el.dataset.id)};
else if(action==='e072-preview'){const proposal=await model.preview(E);shopDialog={kind:'import',scope:state.scope,proposal,range:{...proposal.range},selected:proposal.rows.map(x=>x.token),dirty:false};}
else if(action==='e072-range-custom'){$('#e072-end')?.focus();return true;}
else if(action==='e072-range-preset'||action==='e072-range-refresh'){if(shopDialog?.kind!=='import')return true;const range={start:$('#e072-start').value,end:$('#e072-end').value};if(action==='e072-range-preset')range.end=dayAt(range.start,Number(el.dataset.days)-1);const proposal=await model.preview(E,range),excluded=new Set(shopDialog.proposal.rows.filter(x=>!shopDialog.selected.includes(x.token)).map(x=>x.token));shopDialog={...shopDialog,proposal,range:{...proposal.range},selected:proposal.rows.filter(x=>!excluded.has(x.token)).map(x=>x.token),dirty:false};}
else if(action==='e072-home')shopDialog={kind:'home',scope:state.scope,id:el.dataset.id,item:state.items.find(x=>x.id===el.dataset.id),partial:false};
else if(action==='e072-home-partial'){shopDialog.partial=true;renderDialog(state);$('#e072-home-qty')?.focus({preventScroll:true});return true;}
else if(action==='e072-delete')shopDialog={kind:'delete',scope:state.scope,id:el.dataset.id,item:state.items.find(x=>x.id===el.dataset.id)};
else if(action==='e072-transfer')shopDialog={kind:'transfer',scope:state.scope};
else if(action==='e072-finish')shopDialog={kind:'finish',scope:state.scope,items:state.items.filter(x=>x.done&&!x.conflict),ids:state.items.filter(x=>x.done&&!x.conflict).map(x=>x.id)};
else if(action==='e072-cancel'||action==='e072-close'){shopDialog=null;closeOverlay();return true;}
else {working=true;try{
if(shopDialog&&shopDialog.scope!==state.scope)throw Error('La liste active a changé. Fermez le récapitulatif et recommencez.');
if(action==='e072-save'){const values={name:$('#e072-name').value,qty:$('#e072-qty').value,unit:$('#e072-unit').value};shopDialog.id?await model.edit(E,shopDialog.id,values,shopDialog.item):await model.add(E,values);}
else if(action==='e072-home-save'||action==='e072-home-all')await model.home(E,shopDialog.id,action==='e072-home-all'?shopDialog.item.requiredQty:$('#e072-home-qty').value,shopDialog.item);
else if(action==='e072-home-clear')await model.home(E,el.dataset.id,0);
else if(action==='e072-confirm-delete')await model.remove(E,shopDialog.id,shopDialog.item);
else if(action==='e072-check')await model.check(E,el.dataset.id,el.dataset.done==='true');
else if(action==='e072-confirm'){if(shopDialog.dirty)throw Error('Actualisez l’aperçu après avoir modifié les dates.');const checked=new Set(all('[data-e072-token]:checked').map(x=>x.dataset.e072Token));await model.confirmImport(E,{...shopDialog.proposal,rows:shopDialog.proposal.rows.filter(x=>checked.has(x.token))});}
else if(action==='e072-confirm-transfer')await model.transfer(E);
else if(action==='e072-confirm-finish'){const count=await model.archive(E,shopDialog.ids,shopDialog.items);successMessage=count?`${state.shared?'Clôture enregistrée sur cet appareil, synchronisation du foyer à vérifier. ':''}Courses terminées : ${quantity(count,'article acheté','articles achetés')} ${count===1?'retiré':'retirés'}. Les articles non achetés sont conservés.`:'Aucun article retiré : les achats cochés ont changé.';}
else if(action==='e072-sync')await E.win().DobbyFamilyUI.grocery.sync();
else if(action.startsWith('e072-conflict-'))await E.win().DobbyFamilyUI.grocery.resolve(el.dataset.id,action.endsWith('server')?'server':'local');
shopDialog=null;
}catch(error){if(shopDialog){const dialog=$('[data-e072-dialog]');let alert=dialog?.querySelector('[data-e072-error]');if(!alert&&dialog){alert=document.createElement('p');alert.dataset.e072Error='';alert.setAttribute('role','alert');dialog.append(alert);}if(alert){alert.textContent=error.message;return true;}}throw error;}finally{working=false;}}
if(scope!==window.DobbyStitchV7.accountScope()){shopDialog=null;successMessage='';return true;}
if(shopDialog)renderDialog(state);else await refresh();return true;
}
document.addEventListener('change',event=>{if(event.target.dataset.e072Token&&shopDialog?.kind==='import'){const token=event.target.dataset.e072Token;shopDialog.selected=event.target.checked?[...new Set([...shopDialog.selected,token])]:shopDialog.selected.filter(x=>x!==token);}});
document.addEventListener('input',event=>{if(shopDialog?.kind==='home'&&event.target.id==='e072-home-qty')shopDialog.quantity=event.target.value;if(shopDialog?.kind==='form'&&['e072-name','e072-qty','e072-unit'].includes(event.target.id))shopDialog.item={...shopDialog.item,name:$('#e072-name').value,qty:$('#e072-qty').value,unit:$('#e072-unit').value};if(shopDialog?.kind==='import'&&['e072-start','e072-end'].includes(event.target.id)){shopDialog.range={start:$('#e072-start').value,end:$('#e072-end').value};shopDialog.dirty=true;const confirm=$('[data-cu-action=e072-confirm]');if(confirm)confirm.disabled=true;const stale=$('[data-e072-range-stale]');if(stale)stale.hidden=false;}});
document.addEventListener('submit',event=>{if(event.target.matches('[data-e072-home-form]')){event.preventDefault();event.target.querySelector('[data-cu-action=e072-home-save]').click();}if(event.target.matches('[data-e072-form]')){event.preventDefault();event.target.querySelector('[data-cu-action=e072-save]').click();}},true);

// Keep the list in place while a real modal owns keyboard focus.
let overlay=null,modalLock=null;
function rememberFocus(){const el=document.activeElement;return {el,action:el?.dataset?.cuAction,id:el?.dataset?.id};}
function lockBackground(){
 if(!modalLock)modalLock={scroll:window.scrollY,overflow:document.body.style.overflow,focus:rememberFocus(),inert:new Map()};
 document.body.style.overflow='hidden';
 for(const node of document.body.children)if(node!==overlay&&!node.matches('script,style,link')){if(!modalLock.inert.has(node))modalLock.inert.set(node,node.inert);node.inert=true;}
}
function mountOverlay(dialog){
 const focusId=overlay?.contains(document.activeElement)?document.activeElement.id:'';
 overlay?.remove();overlay=document.createElement('div');overlay.className='e072-overlay';overlay.dataset.e072Overlay='';
 const close=document.createElement('button');close.type='button';close.className='e072-close';close.textContent='×';close.dataset.cuAction='e072-close';close.setAttribute('aria-label','Fermer la fenêtre');dialog.prepend(close);dialog.tabIndex=-1;overlay.append(dialog);document.body.append(overlay);lockBackground();
 // Preserve the page position even when an asynchronous sync rerenders main.
 window.scrollTo(0,modalLock.scroll);
 const initial=focusId&&dialog.querySelector('#'+CSS.escape(focusId))||dialog.querySelector('#e072-name')||dialog.querySelector('[data-cu-action=e072-home-all]')||close;initial.focus({preventScroll:true});
}
function closeOverlay(){
 overlay?.remove();overlay=null;if(!modalLock)return;const lock=modalLock;modalLock=null;
 document.body.style.overflow=lock.overflow;for(const[node,was]of lock.inert)node.inert=was;
 window.scrollTo(0,lock.scroll);
 const f=lock.focus,target=f.el?.isConnected?f.el:f.action?[...document.querySelectorAll('[data-cu-action]')].find(el=>el.dataset.cuAction===f.action&&el.dataset.id===f.id):null;target?.focus({preventScroll:true});
}
document.addEventListener('keydown',event=>{
 if(!overlay)return;
 if(event.key==='Escape'){event.preventDefault();shopDialog=null;closeOverlay();return;}
 if(event.key==='Tab'){const nodes=[...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(el=>!el.hidden&&el.getClientRects().length),first=nodes[0],last=nodes.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
},true);
window.addEventListener('popstate',()=>{shopDialog=null;closeOverlay();});
function mountSettings(container,options={}){
 const E=options.E||window.DobbyCuisineEngine,contextual=options.contextual===true;
 if(!container)throw Error('Conteneur des paramètres requis.');
 let stopped=false,busy=false,confirmation=null,lastError='',message='',rendered='',completed='';
 const copyState=()=>{
  const {items,extras}=E.evaluate('return {items:st.shopFinal?.items||[],extras:st.extras||[]};');
  const scope=E.win().DobbyFamilyUI?.grocery?.read?.()?.context;
  return {scope,localCount:items.length+extras.length,key:JSON.stringify([scope,items,extras]),
   available:Boolean(navigator.onLine&&scope&&(items.length||extras.length)&&!restricted()&&!childReadOnly())};
 };
 function confirmationMarkup(){
  if(!confirmation)return '';
  return '<div class="e072-settings-confirm"><h3>Copier vers le foyer ?</h3><p>La liste de cet appareil reste conservée. Les copies déjà effectuées ne sont pas ajoutées une seconde fois.</p>'
   +JSON.parse(confirmation.items).map(x=>'<p>'+esc(x.name)+' — '+esc(x.detail||window.DobbyCuisineList.detail(x))+'</p>').join('')
   +'<button type="button" data-shopping-setting="confirm-transfer">Confirmer la copie</button><button type="button" data-shopping-setting="cancel">Annuler</button></div>';
 }
 function paint(){
  if(stopped)return;
  let markup='';
  try{
   if(contextual){
    const state=copyState();
    if(!state.available||confirmation&&state.scope!==confirmation.scope){
     if(confirmation&&!busy){confirmation=null;lastError='Le foyer actif a changé ou n’est plus disponible. La copie est annulée.';}
    }
    if(message&&completed!==state.key)message='';
    if(state.available&&state.key!==completed)markup='<button type="button" data-shopping-setting="transfer">Copier les articles de cet appareil ('+state.localCount+')…</button>';
   }else{
    const state=window.DobbyCuisineList.snapshot(E);
    markup='<h2>Options de la liste</h2>'+(childReadOnly()?'<p role="status">'+esc(readOnlyReason)+'</p>':'')
     +'<p>'+esc(state.shared?'La synchronisation du foyer est automatique.':'Les articles de cet appareil sont conservés. Connectez votre foyer pour les copier vers la liste familiale.')+'</p>'
     +(state.shared?'<button type="button" data-shopping-setting="sync">Synchroniser maintenant</button>':'')
     +(state.shared&&state.localCount?'<button type="button" data-shopping-setting="transfer">Copier les articles de cet appareil ('+state.localCount+')…</button>':'')
     +(state.shared&&state.legacyHomeCount?'<p>Anciennes déclarations locales conservées, non partagées : '+state.legacyHomeCount+'. Déclarez à nouveau une quantité pour la partager.</p>':'')
     +(state.error?'<p role="alert">'+esc(state.error)+'</p>':'')
     +(state.shared&&state.homeSupported!==true?'<p role="alert">'+esc(homeWarning(state))+'</p>':'');
   }
  }catch(error){if(!contextual)markup='<p role="alert">Options de la liste indisponibles : '+esc(error.message)+'</p>';}
  markup+=confirmationMarkup()+(lastError?'<p role="alert">'+esc(lastError)+'</p>':'')+(message?'<p role="status">'+esc(message)+'</p>':'');
  container.hidden=contextual&&!markup;
  const disabled=busy||childReadOnly(),signature=JSON.stringify([markup,disabled]);
  if(signature===rendered)return;
  rendered=signature;
  container.innerHTML=markup;
  for(const button of container.querySelectorAll('button')){
   button.disabled=busy||(disabled&&button.dataset.shoppingSetting.includes('transfer'));
   if(button.disabled&&!busy)button.title=readOnlyReason;
  }
 }
 async function handle(event){
  const button=event.target.closest('[data-shopping-setting]');
  if(!button||!container.contains(button)||busy)return;
  event.preventDefault();event.stopPropagation();
  const action=button.dataset.shoppingSetting;
  if(childReadOnly()&&action.includes('transfer')){lastError=readOnlyReason;paint();return;}
  lastError='';message='';
  if(action==='cancel'){
   confirmation=null;paint();container.querySelector('[data-shopping-setting=transfer]')?.focus();return;
  }
  busy=true;paint();
  try{
   if(action==='transfer'){
    if(contextual&&!copyState().available)throw Error('La copie n’est plus disponible. Vérifiez la connexion au foyer.');
    const state=window.DobbyCuisineList.snapshot(E);
    confirmation={scope:state.scope,items:JSON.stringify(E.read().state.shopFinal.items)};
   }else if(action==='sync'){
    await E.win().DobbyFamilyUI.grocery.sync();
    const current=window.DobbyCuisineList.snapshot(E);
    if(current.error)throw Error(current.error);
    message='Synchronisation demandée. '+current.status;
   }else if(action==='confirm-transfer'){
    if(!confirmation||window.DobbyCuisineList.snapshot(E).scope!==confirmation.scope)throw Error('Le foyer actif a changé. Annulez la copie et vérifiez les paramètres.');
    if(contextual&&!copyState().available)throw Error('La copie n’est plus disponible. Vérifiez la connexion au foyer.');
    if(JSON.stringify(E.read().state.shopFinal.items)!==confirmation.items)throw Error('Les articles locaux ont changé. Annulez la copie puis ouvrez un nouveau récapitulatif.');
    const key=contextual?copyState().key:'';
    const added=await window.DobbyCuisineList.transfer(E);
    confirmation=null;
    completed=key;
    message=added===0?'Ces articles ont déjà été copiés vers ce foyer.':'Copie enregistrée sur cet appareil ; synchronisation du foyer à vérifier.';
   }
  }catch(error){lastError=error.message;}finally{
   busy=false;paint();
   if(action==='transfer')container.querySelector('[data-shopping-setting=confirm-transfer]')?.focus();
  }
 }
 container.classList.add('e072-settings');
 container.addEventListener('click',handle);
 paint();
 const timer=contextual?setInterval(()=>{if(container.isConnected)paint();else dispose();},1000):null;
 function dispose(){stopped=true;clearInterval(timer);container.removeEventListener('click',handle);}
 return dispose;
}

return Object.freeze({render,action,mountSettings,reset(){shopDialog=null;successMessage='';purchasedOpen=true;closeOverlay();},close(){shopDialog=null;closeOverlay();}});})();
