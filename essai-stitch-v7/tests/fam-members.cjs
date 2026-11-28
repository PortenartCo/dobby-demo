/* FAM-02–14 presentation contract. Fictional records, no network backend. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const origin=process.env.DOBBY_TEST_ORIGIN||'http://127.0.0.1:8863';
const output=path.resolve(process.env.DOBBY_FAM_EVIDENCE||path.join(__dirname,'../../docs/dobby-v7/evidence/fam01-24'),'members');
const records=[
 {id:'fam-ui-child',name:'TEST — Louise Lune',firstName:'Louise',lastName:'Lune',nickname:'Loulou',memberCategory:'child',birthdate:'2018-12-03',notes:'Observer les étoiles',avatar:'👤',magicProfile:{version:1,houseId:'ravenclaw',avatarId:'portrait-11'}},
 {id:'fam-ui-baby',name:'TEST — Bébé',firstName:'Émile',memberCategory:'baby',birthdate:'2026-11-14',avatar:'👤',magicProfile:{version:1,houseId:'hufflepuff'}},
 {id:'fam-ui-pet',name:'TEST — Plume',firstName:'Plume',memberCategory:'pet',species:'Chat',birthdate:'2020-11-20',avatar:'🐈',magicProfile:{version:1,houseId:'slytherin'}},
 {id:'fam-ui-legacy',name:'TEST — Identité historique complète',birthdate:'1990-01-05',avatar:'👤'},
 {id:'fam-ui-parent',name:'TEST — Parent',firstName:'Camille',lastName:'Foyer',memberCategory:'parent',avatar:'👤',magicProfile:{version:1,houseId:'gryffindor'}}
];
(async()=>{fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});const results=[];try{for(const width of [320,390,1440]){
 const context=await browser.newContext({viewport:{width,height:920},locale:'fr-BE',timezoneId:'UTC',reducedMotion:'reduce'});await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 await page.goto(origin+'/essai-stitch-v7/famille.html');await page.waitForFunction(()=>window.DobbyFamilyStitch?.ready);
 if(!await page.evaluate(()=>Boolean(window.DobbyFamilyMembersReview)))await page.addScriptTag({url:origin+'/essai-stitch-v7/family-members-review.js'});
 await page.addStyleTag({url:origin+'/essai-stitch-v7/family-members-review.css'});
 await page.evaluate(records=>DobbyFamilyStitchEngine.evaluate('st.familyMembers=p.records;st.famHealth=[];st.sharedHealthVisits=[];st.familyEvents=[];st.v23HealthMemberId="";save();',{records}),records);
 await page.evaluate(()=>DobbyFamilyStitch.open('members'));
 assert.equal(await page.locator('main.fam-members-page #members-list .member-card').count(),5,'Controller delegates to the member adapter');assert.equal(await page.locator('body > header').count(),1);assert.equal(await page.locator('main header[data-e01-context]').count(),0);assert.equal(await page.locator('body > nav').count(),1);
 assert.equal(await page.locator('[data-fa-member="fam-ui-child"] [data-avatar-id="portrait-11"]').isVisible(),true,'Child member card displays its selected portrait');
 await page.locator('#search-input').fill('Loulou');assert.equal(await page.locator('#members-list .member-card').count(),1);await page.locator('#clear-search-btn').click();assert.equal(await page.locator('#members-list .member-card').count(),5);
 await page.locator('[data-fa-member="fam-ui-child"]').click();await page.waitForFunction(()=>document.body.dataset.familyView==='member-detail');assert.equal(await page.locator('main [data-member-id="fam-ui-child"]').count()>0||await page.locator('main').textContent().then(t=>t.includes('Louise')),true,'Member card opens its individual detail');
 await page.evaluate(()=>DobbyFamilyStitch.open('members'));await page.locator('.fam-members-back').click();await page.waitForFunction(()=>document.body.dataset.familyView==='salon');await page.evaluate(()=>DobbyFamilyStitch.open('members'));
 await page.screenshot({path:path.join(output,'members-integrated-'+width+'.png'),fullPage:true});
 await page.evaluate(records=>{
  window.__famUi={view:'members',person:null,memberNew:false,query:''};
  const button=(action,label,values={})=>{const b=document.createElement('button');b.type='button';b.className='fa-button';b.textContent=label;b.dataset.faAction=action;for(const[k,v]of Object.entries(values))b.dataset[k]=v;return b;};
  window.__famContext={data:{...DobbyFamilyStitchEngine.read(),members:records},ui:__famUi,main:document.querySelector('body > main'),button,E:{memberPermissions(){return{canEdit:false,canCreate:false,reason:'Compte de test sans association vérifiée.'};},rewardSummary(){return{total:120,credits:[],grade:{label:'Grade par défaut'}};}}};
  DobbyFamilyMembersReview.renderMembers(__famContext);
 },records);
 assert.equal(await page.locator('body > main h1').textContent(),'Membres de la Maisonnée');
 assert.equal(await page.locator('.fam-members-back[data-fa-action="salon"]').count(),1);
 assert.equal(await page.locator('#members-list .member-card').count(),5);
 assert.equal(await page.locator('#members-list [data-fa-action="member-detail"][data-origin="members"]').count(),5);
 assert.equal(await page.locator('#members-list [data-house="ravenclaw"]').evaluate(el=>el.style.getPropertyValue('--fam-house-surface')),'#142239');
 assert.equal(await page.locator('[data-fa-member="fam-ui-child"] [data-avatar-id="portrait-11"]').count(),1,'E05 portrait retained');
 assert.equal(await page.locator('[data-fa-member="fam-ui-legacy"] .fam-member-category').count(),0,'Legacy role stays unassigned');
 assert.equal(await page.locator('[data-fa-member="fam-ui-legacy"] .dobby-rune-badge,[data-fa-member="fam-ui-legacy"] .fam-member-grade').count(),0,'No inferred legacy grade');
 assert.equal(await page.locator('#members-list .fam-member-grade').count(),0,'A balance alone does not invent confirmed grade history');
 assert.equal(await page.locator('#add-member-btn').isDisabled(),true);
 assert.equal(await page.locator('#fam-upcoming-birthdays li').count(),3);
 assert.ok(!/Grimoire & reliques complètes|Consulter la fiche|Grimoire personnel|Coffre des Documents|Contacts d’urgence/.test(await page.locator('body > main').textContent()));
 await page.locator('#invite-member-btn').click();assert.equal(await page.locator('#fam-invite-panel').isVisible(),true);assert.equal(await page.getByRole('button',{name:'Envoyer l’invitation',exact:true}).isDisabled(),true);assert.equal(await page.locator('#fam-invite-panel input').isDisabled(),true);await page.locator('#invite-member-btn').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'List has no horizontal overflow');
 await page.screenshot({path:path.join(output,'members-'+width+'.png'),fullPage:true});
 // Isolated view fixture permits input only to test form semantics. No save is invoked.
 await page.evaluate(()=>{__famUi.memberNew=true;__famUi.person=null;__famUi.memberDraft=null;__famContext.E.memberPermissions=()=>({canEdit:true,canCreate:true});DobbyFamilyMembersReview.renderMemberEdit(__famContext);});
 assert.equal(await page.locator('#member-category').getAttribute('type'),'hidden');
 assert.equal(await page.locator('#member-category').inputValue(),'child');
 const portraits=page.locator('#member-form .dobby-avatar-portrait');
 assert.equal(await portraits.count(),24,'All valid child portraits are visible before selecting one');
 const fallback=page.getByText('Utiliser l’avatar choisi',{exact:true});
 assert.ok(await fallback.evaluate(label=>{
  const text=document.createRange();text.selectNodeContents(label.lastChild);
  const rect=text.getBoundingClientRect();return rect.width>0&&rect.left>=0&&rect.right<=innerWidth;
 }),'The emoji fallback label is inside the viewport');
 await portraits.evaluateAll(async faces=>{
  for(const face of faces){
   if(face.getBoundingClientRect().width<32)throw Error('Portrait has no usable image area');
   const url=getComputedStyle(face).backgroundImage.slice(5,-2),image=new Image();
   if(new URL(url).origin!==location.origin)throw Error('Portrait must be served by the application');
   image.src=url;await image.decode();
   if(image.naturalWidth!==1254||image.naturalHeight!==1254)throw Error('Portrait atlas did not decode');
  }
 });
 await page.locator('#member-firstname').fill('Noémie');await page.locator('#member-lastname').fill('Soleil');await page.locator('#member-nickname').fill('Nono');await page.locator('#member-birthdate').fill('2017-02-12');await page.locator('#member-notes').fill('Histoire du soir');
 let draft=await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft());assert.deepEqual({...draft},{name:'Noémie Soleil',firstName:'Noémie',lastName:'Soleil',nickname:'Nono',birthdate:'2017-02-12',notes:'Histoire du soir',species:'',avatar:'👤',memberCategory:'child',magicAvatarId:''});
 await page.locator('#member-form [name=magicAvatarId][value=portrait-9]').check();
 assert.equal((await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft())).magicAvatarId,'portrait-9');
 if(width===390){
  await page.locator('#member-portrait').evaluate(group=>scrollTo(0,Math.max(0,scrollY+group.getBoundingClientRect().top-88)));
  await page.screenshot({path:path.join(output,'child-portrait-picker-390.png')});
 }
 await fallback.click();
 assert.equal((await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft())).magicAvatarId,'');
 await page.locator('#member-firstname').fill('A'.repeat(70));await page.locator('#member-lastname').fill('B'.repeat(20));assert.equal(await page.locator('#member-form').evaluate(form=>form.checkValidity()),false,'Combined identity length cannot be truncated by native writer');await page.locator('#member-firstname').fill(' Noémie ');await page.locator('#member-lastname').fill(' Soleil ');assert.equal((await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft())).name,'Noémie Soleil');
 await page.evaluate(()=>{__famUi.memberCategory='pet';__famUi.memberDraft={memberCategory:'pet',avatar:'🐾'};DobbyFamilyMembersReview.renderMemberEdit(__famContext);});
 assert.equal(await page.locator('#member-lastname,#member-nickname').count(),0,'Pet form has its own identity fields');assert.equal(await page.locator('#member-species').isVisible(),true);await page.locator('#member-firstname').fill('Brume');await page.locator('#member-species').fill('Lapin');await page.locator('#member-breed').fill('Bélier');draft=await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft());assert.equal(draft.name,'Brume');assert.equal(draft.species,'Lapin');assert.equal(draft.breed,'Bélier');assert.equal(draft.memberCategory,'pet');assert.equal(await page.locator('#member-birthdate').getAttribute('required'),null);
 assert.equal(await page.locator('main select').count(),1,'Pet avatar only; no magic catalogue');
 const save=page.locator('[data-fa-action="member-save"]');assert.equal(await save.textContent(),'Enregistrer le membre');assert.equal(await save.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(249, 187, 95)');await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));const rect=await save.boundingBox(),dock=await page.locator('body > nav').boundingBox();assert.ok(rect.y+rect.height<=(dock?.y||920),'Gold save is above the fixed dock');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Form has no horizontal overflow');
 await page.screenshot({path:path.join(output,'member-create-pet-'+width+'.png'),fullPage:true});
 await page.evaluate(()=>{__famUi.memberNew=false;__famUi.memberDraft=null;__famUi.person='fam-ui-legacy';DobbyFamilyMembersReview.renderMemberEdit(__famContext);});
 assert.equal(await page.locator('body > main h1').textContent(),'Modifier le membre');assert.equal(await page.locator('#member-firstname').inputValue(),'TEST — Identité historique complète');assert.equal(await page.locator('#member-lastname').inputValue(),'');assert.equal(await page.locator('#member-category').inputValue(),'');draft=await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft());assert.equal(draft.name,'TEST — Identité historique complète');assert.equal(Object.hasOwn(draft,'memberCategory'),false);
 assert.equal(await page.locator('.fam-member-form-actions [data-fa-action="member-detail"][data-person="fam-ui-legacy"]').textContent(),'Annuler');
 await page.evaluate(()=>{__famUi.memberOrigin='salon';DobbyFamilyMembersReview.renderMemberEdit(__famContext);});assert.equal(await page.locator('.fam-member-form-actions [data-fa-action="member-detail"]').getAttribute('data-origin'),'salon','Cancel retains the original individual-detail origin');
 await page.evaluate(()=>{__famUi.person='fam-ui-child';DobbyFamilyMembersReview.renderMemberEdit(__famContext);});assert.equal(await page.locator('#member-notes').inputValue(),'Observer les étoiles');assert.equal(await page.locator('#member-lastname').inputValue(),'Lune');
 await page.evaluate(()=>{__famContext.data.members.find(m=>m.id==='fam-ui-child').birthdate='12/03/2018';DobbyFamilyMembersReview.renderMemberEdit(__famContext);});assert.equal((await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft())).birthdate,'12/03/2018','Unsupported legacy date is preserved');assert.equal(await page.locator('#member-form').evaluate(form=>form.checkValidity()),false);await page.getByRole('button',{name:'Effacer l’ancienne date',exact:true}).click();assert.equal((await page.evaluate(()=>DobbyFamilyMembersReview.memberDraft())).birthdate,'','Only explicit clearing removes the legacy date');
 await page.evaluate(()=>{__famContext.E.memberPermissions=()=>({canCreate:false,canEdit:false,reason:'Compte de test sans association vérifiée.'});DobbyFamilyMembersReview.renderMemberEdit(__famContext);});assert.equal(await page.locator('#member-firstname').isDisabled(),true);assert.equal(await page.locator('[data-fa-action="member-save"]').isDisabled(),true);assert.ok((await page.locator('#fam-member-permission').textContent()).includes('association vérifiée'));
 await page.screenshot({path:path.join(output,'member-edit-blocked-'+width+'.png'),fullPage:true});
 // Date validation, ordering, year rollover and leap-day occurrence are deterministic.
 assert.deepEqual(await page.evaluate(()=>DobbyFamilyMembersReview.birthdays([{id:'bad',birthdate:'2000-02-30'},{id:'future',birthdate:'2030-01-01'},{id:'late',birthdate:'2000-12-20'},{id:'today',birthdate:'2000-12-15'},{id:'next',birthdate:'2000-01-02'}],new Date(2026,11,15)).map(r=>[r.member.id,r.date.getFullYear(),r.date.getMonth()+1,r.date.getDate()])),[['today',2026,12,15],['late',2026,12,20],['next',2027,1,2]]);
 assert.deepEqual(await page.evaluate(()=>DobbyFamilyMembersReview.birthdays([{id:'leap',birthdate:'2000-02-29'}],new Date(2027,0,1)).map(r=>[r.date.getMonth()+1,r.date.getDate()])),[[2,28]]);
 await page.evaluate(()=>DobbyFamilyStitch.open('mission-edit'));
 await page.locator('#quest-title').fill('TEST — Portrait dans la mission');
 await page.getByRole('button',{name:'Suivant',exact:true}).click();
 const missionPortrait=page.locator('#assignee-selector [data-dobby-avatar="fam-ui-child"] [data-avatar-id="portrait-11"]');
 await missionPortrait.waitFor();
 await missionPortrait.evaluate(async face=>{const img=new Image();img.src=getComputedStyle(face).backgroundImage.slice(5,-2);await img.decode();});
 await page.getByRole('checkbox',{name:'TEST — Louise Lune',exact:true}).check();
 if(width===390)await page.locator('#assignee-selector').screenshot({path:path.join(output,'mission-portrait-390.png')});
 assert.deepEqual(errors,[]);results.push({width,integration:true,list:true,forms:true,legacy:true,permissionUi:true,invitationBlocked:true,noOverflow:true,screenshots:width===390?6:4});console.log('FAM_MEMBERS_PASS '+width+'px controller, list, categories, identity, notes, E05 avatar/house, legacy, denied UI, invitation dependency, birthdays, mobile save and mission attribution');await context.close();
 }fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({scope:'UI contracts; permission allow fixture never writes; native authorization covered separately',results},null,2));}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
