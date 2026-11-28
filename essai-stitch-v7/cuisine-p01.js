/* E07-P01 presentation. Planning is delegated exclusively to the native Cuisine writer. */
window.DobbyCuisineP01=(()=>{'use strict';
 const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
 const normalize=x=>String(x??'').replace(/œ/gi,'oe').replace(/æ/gi,'ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr-BE').replace(/[^a-z0-9]+/g,' ').trim();
 const dayAt=(day,n)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const monday=day=>dayAt(day,-((new Date(day+'T12:00:00').getDay()+6)%7));
 const today=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');};
 const nice=day=>new Date(day+'T12:00:00').toLocaleDateString('fr-BE',{weekday:'long',day:'numeric',month:'long'});
 const short=day=>new Date(day+'T12:00:00').toLocaleDateString('fr-BE',{day:'numeric',month:'short',year:'numeric'});
 const symbol=name=>`<span class="material-symbols-outlined" aria-hidden="true">${name}</span>`;
 const button=(action,label,attrs='')=>`<button type="button" class="cu-button" data-cu-action="${action}" ${attrs}>${label}</button>`;
 const vegetables=[['carrot','Carotte',['carotte','carrot']],['zucchini','Courgette',['courgette','zucchini']],['broccoli','Brocoli',['brocoli','broccoli']],['tomato','Tomate',['tomate','tomato']],['spinach','Épinard',['epinard','spinach']],['pepper','Poivron',['poivron','pepper']],['leek','Poireau',['poireau','leek']],['mushroom','Champignon',['champignon','mushroom']],['cauliflower','Chou-fleur',['chou fleur','cauliflower']],['pumpkin','Courge',['courge','potiron','potimarron','butternut']]];
 const starches=[['rice','Riz',['riz','rice']],['pasta','Pâtes',['pate','pasta','spaghetti','macaroni','penne']],['potato','Pommes de terre',['pomme de terre','pommes de terre','patate','potato']],['semolina','Semoule',['semoule','couscous']],['quinoa','Quinoa',['quinoa']],['legumes','Légumineuses',['lentille','pois chiche','haricot','legume sec','legumineuse']]];
 let c,data;
 const filterFields=source=>Object.fromEntries(['tags','keywords','protein','proteins','vegetables','starch','starches','dietary','dietetic','diet','vegetarian','meat','fish'].filter(key=>source?.[key]!==undefined).map(key=>[key,source[key]]));
 const metadata=r=>[r.filters,r.selection,r.metadata,r.importDetails?.filters,r.importDetails?.selection,r.importDetails?.metadata,filterFields(r),filterFields(r.importDetails)].filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
 const words=x=>Array.isArray(x)?x.flatMap(words):x&&typeof x==='object'?Object.values(x).flatMap(words):typeof x==='string'?[x]:[];
 const includes=(hay,needles)=>needles.some(n=>hay.includes(normalize(n)));
 function traits(r){
  const meta=metadata(r),tags=[r.category,...words(r.tags),...words(r.keywords),...meta.flatMap(words)],classified=normalize(tags.join(' ')),ingredients=normalize((r.ingredients||[]).map(i=>Array.isArray(i)?i[0]:i.name).join(' ')),all=classified+' '+ingredients;
  const flag=key=>meta.some(m=>m[key]===true||m.dietary?.[key]===true);
  return {meat:flag('meat')||includes(classified,['viande','meat','volaille'])||includes(ingredients,['poulet','boeuf','porc','agneau','dinde','canard','veau','jambon','lardon','saucisse','saucisson','volaille']),fish:flag('fish')||includes(classified,['poisson','fish','seafood'])||includes(ingredients,['saumon','cabillaud','thon','truite','sardine','merlu','colin','crevette','moule','poisson']),vegetarian:flag('vegetarian')||includes(classified,['vegetarien','vegetarian','veggie','vegan','vegetalien']),diet:flag('dietetic')||flag('diet')||meta.some(m=>m.dietary===true)||includes(classified,['dietetique','dietetic','dietary','diet']),all};
 }
 function matches(r){
  const ui=c.ui,t=traits(r),query=normalize(ui.p01Query),search=normalize([r.name,r.category,r.source,...(r.ingredients||[]).map(i=>Array.isArray(i)?i[0]:i.name),...(r.steps||[]),...words(r.tags),...words(r.keywords),...words(r.importDetails?.notes),...metadata(r).flatMap(words)].join(' '));
  return (!ui.p01Dessert||/^desserts?$/i.test(r.category||''))&&(!query||search.includes(query))&&(!ui.p01Protein||t[ui.p01Protein])&&(!ui.p01Diet||t.diet)&&(ui.p01Vegetables||[]).every(key=>includes(t.all,vegetables.find(v=>v[0]===key)?.[2]||[]))&&(!ui.p01Starch||includes(t.all,starches.find(s=>s[0]===ui.p01Starch)?.[2]||[]));
 }
 const active=meal=>meal&&meal.status!=='annulé';
 const available=()=>typeof c.E.reserveIngredients==='function'?c.E.reserveIngredients():[];
 function reserveMatches(r){const selected=available().filter(i=>(c.ui.p01Reserve||[]).includes(i.id));return selected.length>0&&(r.ingredients||[]).some(i=>selected.some(a=>normalize(Array.isArray(i)?i[0]:i.name)===normalize(a.name)));}
 function eligible(){return (data.personalRecipes||data.recipes).filter(r=>!r.removedAt&&!r.archive?.archivedAt&&matches(r)&&(c.ui.p01Mode!=='reserve'||reserveMatches(r)));}
 function resetSelection(){c.ui.selected=null;c.ui.p01RandomFingerprint=null;}
 function loadCounts(){
  const ui=c.ui,key=ui.date+'-'+ui.slot+(ui.component==='dessert'?'-dessert':'');if(ui.p01CountsKey===key)return;
  const meal=data.state.planned?.[key],household=typeof c.E.familyCounts==='function'?c.E.familyCounts():{adult:data.state.adult??0,children:data.state.children??0,babies:0,unknown:0,source:'preferences'};
  ui.adult=meal?.adult??meal?.people??household.adult;ui.children=meal?.children??0;if(!meal)ui.children=household.children;
  ui.p01ChildFactor=meal?.childFactor??.65;ui.p01Household=household;ui.p01CountsKey=key;ui.p01ExpectedMeal=meal?JSON.parse(JSON.stringify(meal)):null;
  ui.p01GuestsConfirmed=Boolean(meal)||!household.unknown;
 }
 function enter(values,context){c=context;const ui=c.ui;ui.component=values.component||'main';ui.p01Dessert=ui.component==='dessert';ui.p01Mode=ui.p01Dessert?'library':'';ui.p01PreferencesOpen=false;ui.p01CountsKey=null;ui.p01WeekStart=monday(ui.date||today());ui.p01Vegetables||=[];ui.p01Reserve=null;resetSelection();}
 function calendar(){
  const ui=c.ui,days=Array.from({length:7},(_,i)=>dayAt(ui.p01WeekStart,i)),planned=data.state.planned||{};
  return `<section class="p01-panel" aria-label="Calendrier des repas"><div class="p01-week-navigation">${button('p01-week-shift',symbol('chevron_left'),'data-delta="-7" aria-label="Semaine précédente"')}<strong data-p01-week-range>${esc(short(days[0]))} — ${esc(short(days[6]))}</strong>${button('p01-week-shift',symbol('chevron_right'),'data-delta="7" aria-label="Semaine suivante"')}</div>${button('p01-current-week','Semaine courante','data-p01-current-week')}<div class="p01-calendar" data-p01-calendar>${days.map(date=>{const labels=['midi','soir'].map(slot=>{const meal=active(planned[date+'-'+slot])?planned[date+'-'+slot]:null,r=data.recipes.find(r=>r.id===meal?.id);return `${slot==='midi'?'Midi':'Soir'} : ${meal?(r?.name||'Repas enregistré'):'Aucun repas prévu'}`;});return button('p01-day',`<span class="p01-day-name">${esc(new Date(date+'T12:00:00').toLocaleDateString('fr-BE',{weekday:'short'}).replace('.',''))}</span><strong>${new Date(date+'T12:00:00').getDate()}</strong><span class="p01-day-indicators">${['midi','soir'].map((slot,i)=>`<span data-p01-indicator="${slot}" data-planned="${!!active(planned[date+'-'+slot])}" role="img" aria-label="${esc(labels[i])}">${symbol(slot==='midi'?'light_mode':'dark_mode')}</span>`).join('')}</span>`,`data-date="${date}" data-p01-day="${date}" aria-pressed="${date===ui.date}" aria-label="${esc(nice(date)+'. '+labels.join('. '))}"`);}).join('')}</div><p class="p01-selected-day">${esc(nice(ui.date))}</p><div class="p01-slots" aria-label="Créneau du repas">${button('p01-slot',symbol('light_mode')+' Midi',`id="slotLunch" data-slot="midi" aria-pressed="${ui.slot==='midi'}"`)}${button('p01-slot',symbol('dark_mode')+' Soir',`id="slotDinner" data-slot="soir" aria-pressed="${ui.slot==='soir'}"`)}</div></section>`;
 }
 function counts(){
  const ui=c.ui,h=ui.p01Household,total=Number(ui.adult)+Number(ui.children),portions=c.E.portions(Number(ui.adult),Number(ui.children),ui.p01ChildFactor);
  const showDefaults=!ui.p01ExpectedMeal;
  const excluded=[h?.babies?h.babies+' bébé'+(h.babies===1?' exclu':'s exclus'):'',h?.animals?h.animals+' animal'+(h.animals===1?' exclu':'aux exclus'):''].filter(Boolean);
  const resolution=showDefaults&&h?.unknown
   ? `<p class="p01-help">${h.unknown} profil(s) sans catégorie sont hors du calcul initial. Ajustez les compteurs si ces personnes participent.</p>${button('p01-confirm-guests',ui.p01GuestsConfirmed?'Convives vérifiés':'Confirmer les convives',`data-p01-confirm-guests ${ui.p01GuestsConfirmed?'disabled':''}`)}`
   : '';
  return `<section class="p01-panel" aria-labelledby="p01-guests-title"><h2 id="p01-guests-title">Les convives</h2><div class="p01-counts">${[['adult','Adultes','adultCount'],['children','Enfants','childCount']].map(([key,label,id])=>`<div class="p01-count"><span>${label}</span><div>${button('p01-count','−',`data-key="${key}" data-delta="-1" aria-label="Diminuer les ${label.toLowerCase()}" ${ui[key]<=0?'disabled':''}`)}<output id="${id}" aria-label="Nombre d’${label.toLowerCase()}">${esc(ui[key])}</output>${button('p01-count','+',`data-key="${key}" data-delta="1" aria-label="Augmenter les ${label.toLowerCase()}" ${total>=20?'disabled':''}`)}</div></div>`).join('')}</div><p class="p01-portions"><span id="totalGuests">${esc(total)} convive${total===1?'':'s'}</span> · <span id="ratioSummary">${Number(portions).toLocaleString('fr-BE')} portions</span></p><p class="p01-help">Enfants × ${Number(ui.p01ChildFactor).toLocaleString('fr-BE')}${showDefaults&&excluded.length?' · '+excluded.join(' · '):''}</p>${showDefaults&&h?.source!=='family'?'<p class="p01-help">Aucun membre du foyer renseigné : ajustez les convives.</p>':''}${resolution}</section>`;
 }
 function filters(){const ui=c.ui,count=[ui.p01Protein,ui.p01Diet,ui.p01Dessert,ui.p01Starch,...(ui.p01Vegetables||[])].filter(Boolean).length;return `<section class="p01-panel p01-filter-panel" data-p01-filters ${ui.p01Mode?'':'hidden'}><label class="cu-field" for="p01-search">Rechercher une recette<input id="p01-search" type="search" value="${esc(ui.p01Query||'')}" placeholder="Nom, ingrédient ou mot-clé"></label><details data-p01-preferences ${ui.p01PreferencesOpen?'open':''}><summary>Des envies particulières ?${count?' · '+count+' critère'+(count===1?'':'s')+' actif'+(count===1?'':'s'):''}</summary><div class="p01-filter-chips" aria-label="Type de recette">${[['meat','Viande'],['fish','Poisson'],['vegetarian','Végétarien'],['diet','Diététique'],['dessert','Desserts']].map(([key,label])=>button('p01-filter',label,`data-p01-filter="${key}" data-filter="${key}" aria-pressed="${key==='diet'?!!ui.p01Diet:key==='dessert'?!!ui.p01Dessert:ui.p01Protein===key}"`)).join('')}</div><details class="p01-vegetables"><summary>Légumes — plusieurs choix possibles</summary><div class="p01-filter-chips">${vegetables.map(([key,label])=>button('p01-vegetable',label,`data-p01-vegetable="${key}" data-vegetable="${key}" aria-pressed="${(ui.p01Vegetables||[]).includes(key)}"`)).join('')}</div></details><label class="cu-field" for="p01-starch">Féculents<select id="p01-starch"><option value="">Tous les féculents</option>${starches.map(([key,label])=>`<option value="${key}" ${ui.p01Starch===key?'selected':''}>${label}</option>`).join('')}</select></label></details></section>`;}
 function reservePanel(){const rows=available(),ui=c.ui;if(!rows.length)return '<p class="p01-help" data-p01-reserve-empty>Aucun ingrédient indiqué comme disponible dans votre réserve. Vous pouvez choisir une recette de votre grimoire.</p>';return `<p class="p01-help">Retrouvez des recettes utilisant au moins un ingrédient sélectionné. Vérifiez les quantités et les autres ingrédients nécessaires. Aucune nouvelle recette n’est générée.</p><div class="p01-filter-chips">${rows.map(i=>button('p01-reserve-ingredient',esc(i.name),`data-reserve-id="${esc(i.id)}" aria-pressed="${(ui.p01Reserve||[]).includes(i.id)}"`)).join('')}</div>`;}
 function results(){
  const ui=c.ui,holder=$('#recipesContainer');if(!holder)return;
  const rows=eligible();let shown=rows;
  if(ui.p01Mode==='random'){
   const fingerprint=JSON.stringify(rows.map(r=>r.id));if(ui.p01RandomFingerprint!==fingerprint||!rows.some(r=>r.id===ui.selected)){ui.selected=rows.length?rows[Math.floor(Math.random()*rows.length)].id:null;ui.p01RandomFingerprint=fingerprint;}
   shown=rows.filter(r=>r.id===ui.selected);
  }
  if(ui.p01Mode!=='random'&&!rows.some(r=>r.id===ui.selected))ui.selected=null;
  holder.hidden=!ui.p01Mode;holder.replaceChildren();
  if(ui.p01Mode){const h=document.createElement('h2');h.textContent=ui.p01Mode==='random'?'Le choix de Dobby':ui.p01Mode==='reserve'?'Recettes de votre grimoire avec ces ingrédients':'Choisir parmi mes recettes';holder.append(h);if(!shown.length){const p=document.createElement('p');p.className='p01-help';p.textContent=ui.p01Mode==='reserve'?'Aucune recette enregistrée ne correspond à ces ingrédients et filtres. La création automatique depuis la réserve n’est pas disponible.':'Aucune recette ne correspond à ces critères.';holder.append(p);}
   for(const r of shown){const card=document.createElement('article');card.className='p01-recipe';card.dataset.p01Recipe=r.id;card.dataset.selected=String(ui.selected===r.id);const minutes=window.DobbyRecipeImport?.totalMinutes?.(r)??r.minutes,meta=[r.category,Number.isFinite(Number(minutes))&&minutes!==null?Number(minutes)+' min':null].filter(Boolean);card.innerHTML=`<div class="p01-recipe-body"><div class="p01-recipe-visual"><img alt="${esc(r.name)}"></div><div><h3>${esc(r.name||'Recette sans titre')}</h3>${meta.length?'<p>'+esc(meta.join(' · '))+'</p>':''}</div></div>${button('p01-select',ui.selected===r.id?symbol('check_circle')+' Recette sélectionnée':'Choisir cette recette',`data-id="${esc(r.id)}" data-p01-select="${esc(r.id)}" aria-pressed="${ui.selected===r.id}"`)}${!Number.isFinite(Number(r.servings))||Number(r.servings)<=0?'<p class="p01-help">Portions de référence à compléter avant planification.</p>':''}`;const image=card.querySelector('img');if(r.catalogue)image.loading='lazy';c.recipeVisual(image,r,true);holder.append(card);}
  }
  const save=$('[data-p01-save]'),r=data.recipes.find(r=>r.id===ui.selected),total=Number(ui.adult)+Number(ui.children);if(save)save.disabled=!ui.p01Mode||!r||!ui.p01GuestsConfirmed||!Number.isFinite(Number(r.servings))||Number(r.servings)<=0||total<1||total>20;
 }
 function render(view,snapshot,context){
  document.body.classList.toggle('p01-pick',view==='pick');if(view!=='pick')return false;document.body.classList.remove('e07-cuisine','e07-shop');const header=$('body > header');if(header)header.dataset.e01Chrome='true';c=context;data=snapshot;const ui=c.ui;ui.date||=today();ui.p01WeekStart||=monday(ui.date);ui.p01Vegetables||=[];loadCounts();window.history.replaceState({cuisine:'pick'},'','#pick?date='+encodeURIComponent(ui.date)+'&slot='+encodeURIComponent(ui.slot)+(ui.component==='dessert'?'&component=dessert':''));
  const main=$('main'),hero=main.querySelector('img')?.parentElement.cloneNode(true),title=main.querySelector('h1')?.cloneNode(true)||document.createElement('h1');
  main.className='p01-main cu-enter';main.dataset.p01Pick='';main.replaceChildren();
  if(hero){const image=hero.querySelector('img'),shade=hero.querySelector('.inset-0')||document.createElement('div'),badge=document.createElement('span');hero.className='p01-hero';hero.dataset.p01Hero='';badge.className='p01-hero-label';badge.textContent='Choix du repas';hero.replaceChildren(...[image,shade,badge].filter(Boolean));main.append(hero);}
  title.className='p01-title';title.textContent=ui.component==='dessert'?'Choisir un dessert':'Choisir un repas';main.append(title);const content=document.createElement('div');content.className='p01-content';content.innerHTML=calendar()+counts()+`<section class="p01-panel p01-modes" aria-labelledby="p01-mode-title"><h2 id="p01-mode-title">Comment choisir ?</h2>${[['library','menu_book','Choisir parmi mes recettes'],['random','auto_awesome','Dobby choisit pour nous'],['reserve','kitchen','Création depuis la réserve']].map(([mode,icon,label])=>button('p01-mode',symbol(icon)+esc(label),`data-p01-mode="${mode}" data-mode="${mode}" aria-pressed="${ui.p01Mode===mode}"`)).join('')}</section>${filters()}<section class="p01-panel" data-p01-reserve ${ui.p01Mode==='reserve'?'':'hidden'}><h2>Dans votre réserve</h2>${reservePanel()}</section><section id="recipesContainer" class="p01-results" ${ui.p01Mode?'':'hidden'}></section><div class="p01-actions">${button('p01-save','Enregistrer dans le planning','data-p01-save disabled')}${button('taverne',symbol('arrow_back')+' Retour à la Taverne')}</div>`;main.append(content);const preferences=content.querySelector('[data-p01-preferences]');if(preferences)preferences.addEventListener('toggle',()=>{if(preferences.isConnected)ui.p01PreferencesOpen=preferences.open;});const disclosure=content.querySelector('.p01-vegetables');if(disclosure){disclosure.open=!!ui.p01VegetablesOpen;disclosure.addEventListener('toggle',()=>{if(disclosure.isConnected)ui.p01VegetablesOpen=disclosure.open;});}results();return true;
 }
 async function action(a,el,context){
  if(!a.startsWith('p01-'))return false;c=context;data=c.E.read();const ui=c.ui;
  window.DobbyArchivesUI?.authorizeRecipe('pick',data,ui);
  if(a==='p01-week-shift'){const delta=Number(el.dataset.delta);ui.p01WeekStart=dayAt(ui.p01WeekStart,delta);ui.date=dayAt(ui.date,delta);ui.p01CountsKey=null;resetSelection();}
  else if(a==='p01-current-week'){ui.p01WeekStart=monday(today());ui.date=today();ui.p01CountsKey=null;resetSelection();}
  else if(a==='p01-day'){ui.date=el.dataset.date;ui.p01CountsKey=null;resetSelection();}
  else if(a==='p01-slot'){ui.slot=el.dataset.slot;ui.p01CountsKey=null;resetSelection();}
  else if(a==='p01-count'){
   ui[el.dataset.key]=Math.max(0,Number(ui[el.dataset.key])+Number(el.dataset.delta));
   if(!ui.p01ExpectedMeal&&ui.p01Household.unknown)ui.p01GuestsConfirmed=false;
  }
  else if(a==='p01-confirm-guests')ui.p01GuestsConfirmed=true;
  else if(a==='p01-mode'){ui.p01Mode=el.dataset.mode;ui.p01Reserve??=available().map(i=>i.id);resetSelection();}
  else if(a==='p01-filter'){el.dataset.filter==='dessert'?ui.p01Dessert=!ui.p01Dessert:el.dataset.filter==='diet'?ui.p01Diet=!ui.p01Diet:ui.p01Protein=ui.p01Protein===el.dataset.filter?'':el.dataset.filter;resetSelection();}
  else if(a==='p01-vegetable'){const set=new Set(ui.p01Vegetables||[]);set.has(el.dataset.vegetable)?set.delete(el.dataset.vegetable):set.add(el.dataset.vegetable);ui.p01Vegetables=[...set];ui.p01VegetablesOpen=true;resetSelection();}
  else if(a==='p01-reserve-ingredient'){const set=new Set(ui.p01Reserve||[]);set.has(el.dataset.reserveId)?set.delete(el.dataset.reserveId):set.add(el.dataset.reserveId);ui.p01Reserve=[...set];resetSelection();}
  else if(a==='p01-select')ui.selected=el.dataset.id;
  else if(a==='p01-save'){
   if(!ui.p01GuestsConfirmed)throw Error('Confirmez les convives avant de planifier ce repas.');
   const r=data.recipes.find(r=>r.id===ui.selected);if(!r||!ui.p01Mode)throw Error('Choisissez une recette avant de planifier le repas.');
   const expected=ui.p01ExpectedMeal,prior=data.state.planned?.[ui.date+'-'+ui.slot+(ui.component==='dessert'?'-dessert':'')]||null;if(JSON.stringify(prior)!==JSON.stringify(expected))throw Error('Ce créneau a changé. Ouvrez à nouveau le jour avant de confirmer.');
   if(active(prior)&&!window.confirm('Remplacer le repas déjà prévu le '+nice(ui.date)+' '+ui.slot+' ?'))return true;
   const result=c.E.planRecipe({id:r.id,date:ui.date,slot:ui.slot,component:ui.component,adult:Number(ui.adult),children:Number(ui.children),expectedMeal:expected,replaceConfirmed:!!prior});if(result===false)throw Error('Le repas n’a pas pu être confirmé.');await c.open('taverne');c.notice('Repas planifié. Les courses restent inchangées.');return true;
  }else return false;
  await c.render();return true;
 }
 function input(event,context){if(event.target.id!=='p01-search')return false;c={...c,...context};c.ui.p01Query=event.target.value;resetSelection();results();return true;}
 function change(event,context){if(event.target.id!=='p01-starch')return false;c={...c,...context};c.ui.p01Starch=event.target.value;resetSelection();c.render();return true;}
 return Object.freeze({render,action,enter,input,change});
})();
