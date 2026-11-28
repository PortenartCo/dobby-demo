/* Guided external-AI import. The existing validator, writer, blob store and
   recipes module remain authoritative. No request is sent to an AI service. */
window.DobbyRecipeImport=(()=>{'use strict';
 const base=new URL('./',document.currentScript.src),ready=import(new URL('recipe-import-format.mjs',base));let F,prepared=null,choices={},replaceTM5={},busy=false,message='',generation=0,cacheScope='',activeScope='';
 const mediaCache=new Map(),previewURLs=new Set();ready.then(format=>F=format);
 const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const button=(action,label,extra='')=>`<button type="button" class="cu-button" data-cu-action="e073-import-${action}" ${extra}>${label}</button>`;
 const context=E=>E.evaluate("const c=window.DobbyFamilyUI?.connectionState?.()||{};return JSON.stringify({epoch:c.epoch??null,userId:c.userId??null,householdId:c.householdId??null});");
 const snapshot=E=>E.evaluate('return JSON.stringify({custom,tm:st.tmAdaptations||{}});');
 const normalized=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const nativeRecipe=r=>({name:r.name,category:r.category,source:r.source||'',servings:r.servings,minutes:r.minutes,device:r.thermomix?'tm5':'classic',favorite:!!r.fav,reviewed:r.reviewed===true,ingredients:r.ingredients.map(([name,quantity,unit])=>({name,quantity,unit})),steps:r.steps});
 const totalMinutes=r=>r?.importDetails?.durations&&Object.prototype.hasOwnProperty.call(r.importDetails.durations,'total')?r.importDetails.durations.total:r?.minutes??null;
 function clearPreview(){for(const url of previewURLs)URL.revokeObjectURL(url);previewURLs.clear();}
 function clearCache(){for(const url of mediaCache.values())URL.revokeObjectURL(url);mediaCache.clear();}
 function previewImage(row){if(!row.media?.bytes)return '';const url=URL.createObjectURL(new Blob([row.media.bytes],{type:row.media.type}));previewURLs.add(url);return `<img src="${url}" alt="Photographie sélectionnée pour ${esc(row.native.name)}">`;}
 const mediaTools=import(new URL('recipe-media.mjs',base));
 async function prepareImage(bytes,type,role){
  const {compressRecipeImageInBrowser}=await mediaTools;
  const optimized=await compressRecipeImageInBrowser(bytes,type,role);
  const sha256=await F.sha256(optimized.bytes);
  return {...optimized,key:'recipe-media-'+sha256,sha256,sourceBytes:bytes.byteLength,sourceSha256:await F.sha256(bytes)};
 }
 async function imageFromFile(file,role){
  const zip=await import(new URL('recipe-import-zip.mjs',base));
  if(!file||file.size>zip.RECIPE_ZIP_LIMITS.imageBytes)throw Error('Image attendue : 10 Mo maximum.');
  const bytes=new Uint8Array(await file.arrayBuffer()),{type}=zip.inspectRecipeImage(file.name,bytes);
  return prepareImage(bytes,type,role);
 }
 async function prepare(file,{E}){
  await ready;const token=context(E),original=snapshot(E),parsed=await F.parseFile(file),data=E.read(),names=new Set(),keys=new Set(),targets=new Set();
  for(const row of parsed.entries){if(!row.native)continue;const checked=E.evaluate('return validateBatch(JSON.stringify(p));',{format:'dobby-recipes',version:2,recipes:[row.native]});row.errors.push(...checked.errors);row.warnings.push(...(checked.warnings||[]));
   row.details.fingerprint=await F.sha256(F.canonical({native:row.native,details:row.details,tm5:row.tm5,media:row.mediaPaths}));row.details.key||='sha256:'+row.details.fingerprint;
   const name=normalized(row.native.name)+(parsed.version===1?'|'+row.native.device:'');if(row.native.name&&names.has(name)||keys.has(row.details.key))row.errors.push('Doublon dans le fichier : gardez une seule recette et associez sa variante TM5.');names.add(name);keys.add(row.details.key);
   const existing=data.recipes.find(r=>r.importDetails?.key===row.details.key||r.id===row.details.key)||(row.native.name?data.recipes.find(r=>normalized(r.name)===normalized(row.native.name)&&!!r.thermomix===(row.native.device==='tm5')):null);
   if(existing){if(targets.has(existing.id))row.errors.push('Plusieurs entrées ciblent la même recette existante : gardez une seule action par recette.');targets.add(existing.id);const other=data.recipes.find(r=>r.id!==existing.id&&normalized(r.name)===normalized(row.native.name)&&!!r.thermomix===(row.native.device==='tm5'));if(other&&row.native.name)row.errors.push('Ce nom correspond déjà à une autre recette : choisissez un nom ou une clé d’import sans ambiguïté.');row.existingId=existing.id;row.existingName=existing.name;row.existingCustom=data.customIds.includes(existing.id);row.existingTM5=!!data.state.tmAdaptations?.[existing.id];}
   row.mediaList=[];
   const originals=new Set(),optimized=new Set();
   for(const path of row.mediaPaths||[]){
    const item=parsed.images.get(path);
    if(!item)continue;
    try{
     const media=await prepareImage(item.bytes,item.type,path===row.coverPath?'cover':'step');
     if(row.strictMedia&&(originals.has(media.sourceSha256)||optimized.has(media.sha256)))row.errors.push(path+' : image identique à un autre média de la recette.');
     originals.add(media.sourceSha256);optimized.add(media.sha256);
     if(media.bytes.length>media.target)row.warnings.push(path+' : WebP au-dessus de la cible de poids, conservé pour la lisibilité.');
     row.mediaList.push({...media,path});
    }catch(error){row.errors.push(path+' : '+error.message);}
   }
   row.media=row.mediaList.find(item=>item.path===row.coverPath)||null;row.warnings=[...new Set(row.warnings)];
  }
  if(context(E)!==token||snapshot(E)!==original)throw Error('Le foyer ou le grimoire a changé pendant l’analyse. Recommencez.');
  if(parsed.sourceArchive){const hash=await F.sha256(parsed.sourceArchive.bytes);parsed.sourceArchive={...parsed.sourceArchive,key:'recipe-source-'+hash,sha256:hash};}if(context(E)!==token||snapshot(E)!==original)throw Error('Le foyer ou le grimoire a changé pendant l’analyse. Recommencez.');
  return{...parsed,context:token,snapshot:original,entries:parsed.entries};
 }
 async function preparePhoto(file,id,{E}){
  await ready;const token=context(E),original=snapshot(E),data=E.read(),r=data.recipes.find(r=>r.id===id);if(!r||!data.customIds.includes(id))throw Error('Choisissez une recette ajoutée dans votre Grimoire.');
  const media=await imageFromFile(file,'cover'),hash=media.sha256,native=nativeRecipe(r),details={...(r.importDetails||{version:2,key:r.id,durations:{preparation:null,cooking:null,rest:null,total:r.minutes??null},equipment:[],notes:[],missing:[],uncertain:[]})};details.coverProvenance=null;details.coverDescription='';details.fingerprint=await F.sha256(F.canonical({native,media:hash}));
  if(context(E)!==token||snapshot(E)!==original)throw Error('Le foyer ou le grimoire a changé pendant l’analyse.');return{version:2,fileName:file.name,photoOnly:true,context:token,snapshot:original,errors:[],warnings:[],entries:[{index:0,native,details,tm5:null,errors:[],warnings:[],existingId:id,existingName:r.name,existingCustom:true,media,mediaList:[media]}]};
 }
 const mediaScope=E=>{
  const status=E.win().DobbyFamilyUI?.connectionState?.()||{};
  return context(E)+'|'+status.access+'|'+Boolean(status.verifying)+'|'+Boolean(status.identityVerified)+'|'+Boolean(E.win().DobbyFamilyUI?.isModuleActive?.('recipes'));
 };
 async function hydrate(recipes,{E,steps=true}){
  await ready;const scope=mediaScope(E);if(cacheScope!==scope){clearCache();cacheScope=scope;}activeScope=scope;
  async function urlFor(ref){if(!ref||!/^recipe-media-[a-f0-9]{64}$/.test(ref.key))return null;let url=mediaCache.get(ref.key);if(!url){const engine=E.win();const blob=await engine.houseRead(ref.key).catch(()=>null)||await engine.DobbySharedRecipeImages?.read(ref).catch(()=>null);if(!blob||mediaScope(E)!==scope)return null;const bytes=new Uint8Array(await blob.arrayBuffer());if(await F.sha256(bytes)!==ref.sha256||mediaScope(E)!==scope)return null;url=URL.createObjectURL(blob);mediaCache.set(ref.key,url);}return mediaScope(E)===scope?url:null;}
  const cooking=document.body.dataset.cuisineView==='cook'?
   E.evaluate("return st.cook?{method:st.cookMethod||'classic',index:st.cookStep||0}:null;"):null;
  await Promise.all(recipes.map(async recipe=>{
   if(!cooking){
    const stored = !navigator.onLine && await window.DobbyRecipeOffline?.image(recipe.id, recipe.catalogue ? recipe.image : recipe.localMedia);
    const cover=stored || await urlFor(recipe.localMedia);
    if(cover)recipe.image=cover;
   }
   if(!steps)return;
   recipe.stepImages=[];
   for(const detail of recipe.importDetails?.stepDetails||[]){
    const method=detail.method||'classic';
    if(cooking&&(cooking.method!==method||cooking.index!==detail.stepIndex))continue;
    const images=[];
    for(const ref of detail.images||[]){
     const saved = !navigator.onLine && await window.DobbyRecipeOffline?.image(recipe.id, ref);
     const url=saved || (recipe.catalogue&&ref.url?ref.url:await urlFor(ref));
     if(url)images.push({...ref,url});
    }
    if(mediaScope(E)===scope)recipe.stepImages.push({method,stepIndex:detail.stepIndex,images});
   }
  }));
 }
 async function commit(candidate,selection,{E,valid=()=>true}={}){
  await ready;if(context(E)!==candidate.context||snapshot(E)!==candidate.snapshot)throw Error('Le foyer ou le grimoire a changé : analysez à nouveau le fichier.');
  const rows=[],created=[];let committed=false;
  const guard=()=>{if(!valid()||context(E)!==candidate.context||snapshot(E)!==candidate.snapshot)throw Error('Import annulé ou foyer/grimoire modifié.');};
  async function stage(media){guard();const existing=await E.win().houseRead(media.key);guard();if(existing){if(await F.sha256(new Uint8Array(await existing.arrayBuffer()))!==media.sha256)throw Error('Le fichier local existant ne correspond pas à son empreinte.');guard();}else{guard();await E.win().houseStore(new (E.win().Blob)([media.bytes],{type:media.type}),media.key);created.push(media.key);guard();}return{key:media.key,sha256:media.sha256,type:media.type};}
  try{
   for(const row of candidate.entries){const mode=selection[row.index]||(row.existingId?'skip':'add');if(mode==='skip'){rows.push({mode:'skip'});continue;}if(row.errors.length)throw Error('Corrigez les erreurs avant d’importer cette recette.');if(!['add','replace','tm5'].includes(mode)||mode==='add'&&row.existingId||mode==='replace'&&!row.existingCustom||mode==='tm5'&&(!row.existingId||!row.tm5))throw Error('Choix d’import incompatible.');
    const refs=new Map();for(const media of (row.mediaList||[]).filter(media=>mode!=='tm5'||(row.details.stepDetails||[]).some(d=>d.method==='tm5'&&d.images.some(image=>image.path===media.path))))refs.set(media.path||media.key,{...await stage(media),...(row.mediaDescriptors?.[media.path]||{})});
    const details={...row.details,stepDetails:(row.details.stepDetails||[]).map(d=>({...d,images:(d.images||[]).flatMap(image=>{if(image.key)return[{...image}];const ref=refs.get(image.path);return ref?[{...ref,provenance:image.provenance,description:image.description}]:[];})}))};
    if(candidate.sourceArchive)details.sourceArchive=await stage(candidate.sourceArchive);
    const cover=mode!=='tm5'&&row.media?refs.get(row.media.path||row.media.key):null;if(cover){cover.provenance=cover.provenance??row.details.coverProvenance??null;cover.description=cover.description||row.details.coverDescription||'';}
    rows.push({native:row.native,details,existingId:row.existingId||null,mode,tm5:row.tm5?{...row.tm5,stepDetails:details.stepDetails.filter(d=>d.method==='tm5'),...(details.sourceArchive?{sourceArchive:details.sourceArchive}:{})}:null,replaceTM5:replaceTM5[row.index]===true,media:cover||null,mediaArchive:[...refs.values()].filter(ref=>ref.key!==cover?.key)});
   }
   guard();const result=E.commitRecipeImport({version:2,entries:rows,context:candidate.context,snapshot:candidate.snapshot});committed=true;return result;
  }finally{
   if(!committed){const referenced=E.evaluate('return JSON.stringify({custom,tm:st.tmAdaptations||{}});');const failures=[];for(const key of created){if(referenced.includes(key))continue;try{await E.win().houseRead(key,true);}catch{failures.push(key);}}if(failures.length)throw Error('Import annulé ; le nettoyage de fichiers locaux temporaires ne peut pas être confirmé. Aucune ancienne photo n’a été supprimée.');}
  }
 }
 async function prepareMedia(file,target,{E}){
  await ready;const token=context(E),original=snapshot(E),recipe=E.read().recipes.find(r=>r.id===target?.recipeId);if(!recipe)throw Error('Recette introuvable.');
  if(!['cover','step'].includes(target?.target)||target.provenance!=null&&!['photo-originale','illustration-IA'].includes(target.provenance))throw Error('Cible ou provenance de photo invalide.');
  const method=target.method||'classic';if(target.target==='step'&&(!['classic','tm5'].includes(method)||!Number.isInteger(target.stepIndex)||target.stepIndex<0))throw Error('Étape de photo invalide.');
  const media=await imageFromFile(file,target.target);
  if(context(E)!==token||snapshot(E)!==original)throw Error('Le foyer ou le grimoire a changé pendant la préparation de la photo.');
  const previewURL=URL.createObjectURL(new Blob([media.bytes],{type:media.type}));
  return {...media,recipeId:recipe.id,target:target.target,method,stepIndex:target.stepIndex??null,provenance:target.provenance??null,description:typeof target.description==='string'?target.description.slice(0,400):'',previewURL,context:token,snapshot:original};
 }
 async function saveEdit(payload,id,options,{E}){
  await ready;const token=context(E),original=snapshot(E),media=options.media||[],created=[];let saved=false;
  if(options._context!==undefined&&options._context!==token)throw Error('Le foyer a changé depuis l’ouverture de l’éditeur.');if(options._snapshot!==undefined&&options._snapshot!==original)throw Error('Le grimoire a changé depuis l’ouverture de l’éditeur.');
  for(const m of media)if(m.recipeId!==id||m.context!==token||m.snapshot!==original)throw Error('La recette ou le foyer a changé depuis la préparation des photos.');
  const validation=E.evaluate('return validateBatch(JSON.stringify(p));',payload);if(validation.errors.length)return {errors:validation.errors};
  const guard=()=>{if(context(E)!==token||snapshot(E)!==original)throw Error('Le foyer ou le grimoire a changé pendant l’édition.');};
  try{
   const refs=[];for(const m of media){guard();if(await F.sha256(m.bytes)!==m.sha256)throw Error('La photo préparée ne correspond plus à son empreinte.');guard();const existing=await E.win().houseRead(m.key);guard();if(existing){if(await F.sha256(new Uint8Array(await existing.arrayBuffer()))!==m.sha256)throw Error('La photo locale ne correspond pas à son empreinte.');guard();}else{await E.win().houseStore(new (E.win().Blob)([m.bytes],{type:m.type}),m.key);created.push(m.key);guard();}refs.push({target:m.target,method:m.method,stepIndex:m.stepIndex,ref:{key:m.key,sha256:m.sha256,type:m.type,provenance:m.provenance??null,description:m.description||''}});}
   guard();const result=E.saveRecipe(payload,id,{...options,media:refs,_context:token,_snapshot:original});if(result.errors?.length)throw Error(result.errors.join(' · '));saved=true;return result;
  }finally{
   if(!saved){const referenced=E.evaluate('return JSON.stringify({custom,tm:st.tmAdaptations||{}});');let cleanupFailed=false;for(const key of created)if(!referenced.includes(key)){try{await E.win().houseRead(key,true);}catch{cleanupFailed=true;}}if(cleanupFailed)throw Error('Édition annulée ; le nettoyage des seules nouvelles photos ne peut pas être confirmé.');}
  }
 }
 function render(data,{E}){
  const main=$('main');main.classList.add('e073-import');main.replaceChildren();clearPreview();
  main.innerHTML='<h1>Importer avec mon IA</h1><p>Photographiez vos recettes, utilisez le prompt ci-dessous dans votre IA personnelle, puis récupérez et choisissez le fichier obtenu. DOBBY n’appelle aucune IA et ne reçoit aucun fichier automatiquement.</p><ol><li>Copiez le prompt et transmettez vos photos successives à votre IA.</li><li>Confirmez que toutes vos recettes sont transmises pour obtenir le fichier final.</li><li>Téléchargez le JSON ou le ZIP sur votre appareil, puis sélectionnez-le ici.</li></ol>'+button('copy','Copier le prompt pour mon IA')+'<details class="e073-import-prompt"><summary>Lire ou sélectionner le prompt</summary><textarea id="e073-import-prompt" readonly aria-label="Prompt complet pour mon IA">'+esc(F?.externalPrompt||'Chargement du prompt…')+'</textarea></details><label class="cu-field">Importer mes recettes<input id="e073-import-file" data-e073-import-file="batch" type="file" accept=".json,.zip,application/json,application/zip" '+(busy?'disabled':'')+'></label><p class="e073-import-help">JSON : 2 Mo et 150 recettes maximum. ZIP : 40 Mo, images JPEG/PNG/WebP de 10 Mo maximum chacune. Les photos sont optimisées en WebP avant l’enregistrement. Elles sont envoyées au foyer lors de la synchronisation si le partage Recettes et le service d’images sont actifs.</p>';
  if(message){const p=document.createElement('p');p.className='e073-import-status';p.setAttribute('role','status');p.textContent=message;main.append(p);}
  if(prepared){const section=document.createElement('section');section.dataset.e073ImportPreview='';section.className='e073-import-preview';section.innerHTML='<h2>Vérifier avant d’enregistrer</h2><p>'+esc(prepared.fileName)+' · '+prepared.entries.filter(r=>!r.errors.length).length+' recette(s) admissible(s)</p>';
   for(const row of prepared.entries){const card=document.createElement('article');card.dataset.e073ImportRow=row.index;card.innerHTML=(row.native?'<h3>'+esc(row.native.name||'Recette sans titre — À compléter')+'</h3>':'<h3>Entrée non reconnue</h3>')+previewImage(row)+(row.native?'<p>'+esc(row.native.category)+' · '+(row.native.minutes===null?'Durée totale inconnue':esc(row.native.minutes)+' min')+' · '+esc(row.native.servings??'Portions à compléter')+' portions de référence</p>':'')+(row.tm5?'<p class="e073-import-warning">Thermomix TM5 associé · À vérifier avant utilisation.</p>':'')+(row.existingId?'<p class="e073-import-warning">Doublon possible : '+esc(row.existingName)+'. La recette et ses variantes sont conservées par défaut.</p>':'')+row.errors.map(e=>'<p class="e073-import-error">'+esc(e)+'</p>').join('')+row.warnings.map(w=>'<p class="e073-import-warning">'+esc(w)+'</p>').join('');
    if(!row.errors.length){card.insertAdjacentHTML('beforeend','<label class="cu-field">Action<select data-e073-import-choice="'+row.index+'"><option value="skip">'+(row.existingId?'Conserver l’existante / ignorer cette entrée':'Ignorer cette recette')+'</option>'+(!row.existingId?'<option value="add">Ajouter cette recette</option>':'')+(row.existingCustom?'<option value="replace">'+(prepared.photoOnly?'Ajouter cette photo à la recette':'Remplacer la recette en conservant son historique et ses annotations')+'</option>':'')+(row.existingId&&row.tm5?'<option value="tm5">Ajouter uniquement la variante TM5 à la recette existante</option>':'')+'</select></label>');card.querySelector('select').value=choices[row.index]||(row.existingId?'skip':'add');if(row.existingTM5&&row.tm5)card.insertAdjacentHTML('beforeend','<label class="cu-check"><input type="checkbox" data-e073-import-choice="'+row.index+'" data-e073-import-tm-replace '+(replaceTM5[row.index]?'checked':'')+'> Remplacer aussi l’adaptation TM5 existante (son historique sera conservé)</label>');}section.append(card);
   }
   section.insertAdjacentHTML('beforeend','<label class="cu-check"><input id="e073-import-agree" type="checkbox" '+(busy?'disabled':'')+'> J’ai vérifié les recettes, les avertissements et mes choix avant l’enregistrement.</label>'+button('confirm',busy?'Enregistrement…':'Enregistrer les recettes sélectionnées',busy?'disabled':'')+button('cancel','Annuler cet import'));main.append(section);
  }
  const custom=data.recipes.filter(r=>data.customIds.includes(r.id));if(custom.length){const details=document.createElement('details');details.className='e073-import-photo';details.innerHTML='<summary>Ajouter une photo à une recette enregistrée</summary><label class="cu-field">Recette<select id="e073-import-photo-recipe">'+custom.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')+'</select></label><label class="cu-field">Photo (JPEG, PNG ou WebP)<input type="file" data-e073-import-file="photo" accept="image/jpeg,image/png,image/webp" '+(busy?'disabled':'')+'></label><p>La photo est présentée avant confirmation. Une ancienne photographie n’est pas supprimée.</p>';main.append(details);}
  main.insertAdjacentHTML('beforeend','<div class="e073-import-back">'+button('back','← Retour au Grimoire')+'</div>');
 }
 async function action(name,el,ctx){if(!name.startsWith('e073-import-'))return false;const kind=name.slice(12);
  if(kind==='cancel'){generation++;busy=false;prepared=null;choices={};replaceTM5={};message='Import annulé : aucune recette enregistrée.';clearPreview();await ctx.render();return true;}
  if(kind==='back'){generation++;busy=false;clearPreview();return await ctx.open('recipes'),true;}
  if(kind==='copy'){await ready;try{await navigator.clipboard.writeText(F.externalPrompt);message='Prompt copié. Collez-le dans votre IA personnelle.';}catch{const text=$('#e073-import-prompt');text.closest('details').open=true;text.focus();text.select();message='Copie automatique indisponible. Le prompt est sélectionné : utilisez Copier.';}const p=document.createElement('p');p.setAttribute('role','status');p.textContent=message;el.after(p);return true;}
  if(kind==='confirm'){if(busy)return true;if(!prepared){ctx.notice('Choisissez et analysez un fichier.',true);return true;}if(!$('#e073-import-agree')?.checked){ctx.notice('Confirmez le contrôle des recettes avant l’enregistrement.',true);return true;}const current=++generation;busy=true;message='Enregistrement en cours…';const candidate=prepared;try{const result=await commit(candidate,choices,{E:ctx.E,valid:()=>generation===current&&ctx.ui.view==='recipe-ai'});prepared=null;choices={};replaceTM5={};clearPreview();message=`${result.inserted} recette(s) ajoutée(s), ${result.replaced} remplacée(s), ${result.adapted} adaptation(s) TM5 associée(s), ${result.skipped} entrée(s) conservée(s). Les photographies sont enregistrées sur cet appareil.`;ctx.notice(message);await ctx.open('recipes');}catch(error){message=error.message;ctx.notice(message,true);}finally{busy=false;if(ctx.ui.view==='recipe-ai')await ctx.render();}return true;}
  return true;
 }
 async function change(event,ctx){const el=event.target;if(el.matches('[data-e073-import-choice]')){const index=Number(el.dataset.e073ImportChoice);if(el.hasAttribute('data-e073-import-tm-replace'))replaceTM5[index]=el.checked;else choices[index]=el.value;return;}
  if(!el.matches('[data-e073-import-file]')||busy)return;const file=el.files?.[0];if(!file)return;const current=++generation;busy=true;for(const input of document.querySelectorAll('[data-e073-import-file]'))input.disabled=true;message='Analyse du fichier, sans enregistrement…';const photoID=$('#e073-import-photo-recipe')?.value;try{const result=el.dataset.e073ImportFile==='photo'?await preparePhoto(file,photoID,{E:ctx.E}):await ctx.E.prepareRecipeImport(file);if(current!==generation||ctx.ui.view!=='recipe-ai')return;clearPreview();prepared=result;choices={};replaceTM5={};for(const row of prepared.entries)choices[row.index]=prepared.photoOnly?'replace':row.existingId?'skip':row.errors.length?'skip':'add';message='Analyse terminée. Vérifiez les données et confirmez explicitement les recettes à enregistrer.';}catch(error){if(current===generation){prepared=null;message=error.message;ctx.notice(error.message,true);}}finally{if(current===generation){busy=false;if(ctx.ui.view==='recipe-ai')await ctx.render();}}
 }
 addEventListener('pagehide',()=>{generation++;clearPreview();clearCache();});
 return Object.freeze({ready,prepare,preparePhoto,prepareMedia,saveEdit,hydrate,render,action,change,totalMinutes,commit});
})();
