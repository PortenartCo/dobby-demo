import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import * as runes from '../family-runes-core.mjs';
import {beforeReviewedAmendment} from '../../essai-stitch-v7/tests/helpers/reviewed-source.cjs';

const source = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const bridge = source('../family-v2.js');
const modules = source('../family-modules.js');
const sql = source('../../sql-proposals/dobby-v2-modules.sql');

test('preview V5 source matches original except isolated storage and approved native extensions through family release', () => {
  const original=source('../../essai-stitch-v5/index.html').replaceAll('\r\n','\n');
  const nativeFile='essai-stitch-v5-famille/index.html';
  const catalogue=JSON.parse(source('../../essai-stitch-v7/tests/fixtures/catalogue-lot3-source-extensions.json'));
  const health=JSON.parse(source('../../essai-stitch-v7/tests/fixtures/health-integration-source-extensions.json'));
  const child=JSON.parse(source('../../essai-stitch-v7/tests/fixtures/child-access-source-extensions.json'));
  const finalization=JSON.parse(source('../../essai-stitch-v7/tests/fixtures/finalisation-familiale-source-extensions.json'));
  assert.ok(finalization.files[nativeFile],'Final household release records the exact V5 source amendment');
  const beforeFinalization=beforeReviewedAmendment(nativeFile,source('../index.html').replaceAll('\r\n','\n'),finalization.files[nativeFile],'Finalisation familiale');
  const beforeChild=beforeReviewedAmendment(nativeFile,beforeFinalization,child.files[nativeFile],'Accès enfant');
  const beforeHealth=beforeReviewedAmendment(nativeFile,beforeChild,health.files[nativeFile],'Santé');
  const composedNative=beforeReviewedAmendment(nativeFile,beforeHealth,catalogue.files[nativeFile],'Catalogue lot 3');
  const contactComposition=JSON.parse(source('./fixtures/settings-archives-contacts-native-composition.json'));
  const contacts=JSON.parse(source('./fixtures/contacts-native-extensions.json'));
  const compositionSha=value=>createHash('sha256').update(value).digest('hex');
  const reverseContactComposition=(text,patches)=>{
    for(const patch of [...patches].reverse()){
      assert.notEqual(patch.before,patch.after);
      assert.equal(text.split(patch.after).length-1,1,'Exact three-source composition amendment: '+patch.label);
      text=text.replace(patch.after,patch.before);
    }
    return text;
  };
  for(const [name,sha]of Object.entries(contactComposition.frozenFixturesSha256))assert.equal(compositionSha(source('./fixtures/'+name)),sha,'Frozen three-source fixture remains exact: '+name);
  assert.equal(compositionSha(composedNative),contactComposition.composedSha256,'Entire Settings + Archives + Contacts native artifact pinned');
  const combinedNative=reverseContactComposition(composedNative,contactComposition.contactsOntoSettingsArchives);
  assert.equal(compositionSha(combinedNative),contactComposition.settingsArchivesParentSha256,'Contacts inversion recovers the entire Settings + Archives merge parent');
  const contactsOnly=reverseContactComposition(composedNative,contactComposition.settingsArchivesOntoContacts);
  assert.equal(compositionSha(contactsOnly),contactComposition.contactsParentSha256,'Settings + Archives inversion recovers the entire Contacts merge parent');
  assert.equal(compositionSha(contactsOnly),contacts.afterSha256,'Published Contacts artifact remains byte-exact');
  const contactsBase=reverseContactComposition(contactsOnly,contacts.patches);
  assert.equal(compositionSha(contactsBase),contacts.beforeSha256,'Contacts native inversions recover every byte of its frozen parent');
  assert.equal(compositionSha(contactsBase),contactComposition.baseSha256,'All three extensions share the same complete historical base');
  const settingsSource=source('./fixtures/settings-backup-native-extensions.json');
  const settings=JSON.parse(settingsSource),settingsSha=value=>createHash('sha256').update(value).digest('hex');
  const combinedProof=JSON.parse(source('./fixtures/settings-archives-native-composition.json'));
  assert.equal(settingsSha(settingsSource),combinedProof.settingsFixtureSha256,'Settings immutable parent amendment preserved');
  assert.equal(settingsSha(combinedNative),combinedProof.composedSha256,'Complete Settings + Archives native artifact pinned');
  let archivePreview=combinedNative;
  for(const patch of [...settings.patches].reverse()){
    assert.equal(archivePreview.split(patch.after).length-1,1,'Exact Settings amendment: '+patch.label);
    archivePreview=archivePreview.replace(patch.after,patch.before);
  }
  const finalArchive=JSON.parse(source('../../essai-stitch-v7/tests/fixtures/archives-final-source-extensions.json'));
  const finalProof=finalArchive.files['essai-stitch-v5-famille/index.html'];
  assert.equal(createHash('sha256').update(archivePreview).digest('hex'),finalProof.afterSha256,'Final binary writer is pinned in full');
  for(const patch of [...finalProof.patches].reverse()){
    assert.equal(archivePreview.split(patch.after).length-1,1,'Exact final native callback extension');
    archivePreview=archivePreview.replace(patch.after,patch.before);
  }
  assert.equal(createHash('sha256').update(archivePreview).digest('hex'),finalProof.beforeSha256,'Only final binary callbacks reversed to PR17 parent');
  const archiveAmendments=JSON.parse(source('./fixtures/archives-main16-native-extensions.json'));
  const sha=value=>createHash('sha256').update(value).digest('hex');
  assert.equal(archiveAmendments.baseCommit,'a4190bb3b1b2fd95995e33dbce09ffb31c77614c');
  assert.equal(sha(source('./fixtures/archives-native-extensions.json')),archiveAmendments.frozenParentFixture.sha256,'Frozen Archives pre-Maison proof remains byte-exact');
  assert.equal(sha(archivePreview),archiveAmendments.afterSha256,'Complete Archives native artifact is pinned');
  let preview=archivePreview;
  for(const amendment of [...archiveAmendments.patches].reverse()){
    assert.notEqual(amendment.after,amendment.before);
    assert.equal(preview.split(amendment.after).length-1,1,'Exact Archives amendment occurs once: '+amendment.label);
    preview=preview.replace(amendment.after,amendment.before);
  }
  assert.equal(sha(preview),archiveAmendments.beforeSha256,'Reversing only eight Archives literals restores the complete immutable main');
  assert.equal(settingsSha(preview),settings.beforeSha256,'Both amendments recover the frozen Settings parent');
  let settingsOnly=preview;
  for(const patch of settings.patches){assert.equal(settingsOnly.split(patch.before).length-1,1);settingsOnly=settingsOnly.replace(patch.before,patch.after);}
  assert.equal(settingsSha(settingsOnly),settings.afterSha256,'Reapplying only Settings recovers its complete reviewed artifact');

  const preparationScript='<script src="./family-preparations.js"></script>';
  assert.equal(preview.split(preparationScript).length-1,1,'Preparation native writer has one exact script inclusion');
  // E05 deliberately extends this one existing writer. Browser e05-native.cjs
  // verifies its preservation, validation and atomic failure behavior.
  const originalMemberWriter=original.match(/  const member=\{id:existing\?\.id\|\|xuid\(\),name,[\s\S]*?st\.v23HealthMemberId=member\.id;v23MemberEdit=null;save\(\);render\(\);return;/)?.[0];
  assert.ok(originalMemberWriter,'Original native member writer boundary');
  const extendedMemberWriter=/  let member;\n  try\{member=window\.DobbyMagicIdentity\.patch[\s\S]*?  render\(\);return;/;
  // FAM operations extend those same native writers. Each literal amendment is
  // pinned to the immutable starting commit; no function or module is skipped.
  const fam=JSON.parse(source('./fixtures/fam-native-extensions.json'));
  assert.equal(fam.baseCommit,'faf89d50555a3201385eae51f9ef5f93c5bf0499');
  let familyNormalized=preview;
  // Maison and the newly merged canonical role amendment affect independent
  // exact literals. Preserve both immutable parent artifacts and their proofs.
  const maisonSource=source('./fixtures/maison-native-extensions.json');
  const maison=JSON.parse(maisonSource),outer=JSON.parse(source('./fixtures/maison-reserves-native-composition.json'));
  const outerSha=value=>createHash('sha256').update(value).digest('hex');
  const nativeRole=JSON.parse(source('./fixtures/reserves-canonical-role-native-extensions.json'));
  const reverseNative=(text,fixture)=>{
    for(const amendment of [...fixture.patches].reverse()){
      assert.equal(text.split(amendment.after).length-1,1,'Exact Maison/Role composition amendment: '+amendment.label);
      text=text.replace(amendment.after,amendment.before);
    }
    return text;
  };
  assert.equal(outerSha(maisonSource),outer.maisonFixtureSha256,'Frozen Maison fixture unchanged');
  assert.equal(contacts.beforeSha256,outer.composedSha256,'Frozen Maison/Role/Contracts parent remains unchanged');
  assert.equal(outerSha(preview),outer.composedSha256,'Complete Maison/Role/Contracts native artifact pinned');
  assert.equal(outerSha(reverseNative(preview,nativeRole)),maison.afterSha256,'Removing Role restores the exact Maison parent artifact');
  familyNormalized=reverseNative(preview,maison);
  assert.equal(outerSha(familyNormalized),outer.reservesSourceSha256,'Removing Maison restores the exact newly merged main artifact');
  assert.equal(outerSha(reverseNative(familyNormalized,nativeRole)),maison.beforeSha256,'Both amendment inversions restore the exact shared Contracts parent');
  // Compose the two independently approved literal amendments. Their frozen
  // JSON fixtures and both complete branch artifacts remain byte-exact.
  const roleSource=source('./fixtures/reserves-canonical-role-native-extensions.json');
  const contractsSource=source('./fixtures/contracts-native-extensions.json');
  const role=JSON.parse(roleSource),contracts=JSON.parse(contractsSource);
  const composition=JSON.parse(source('./fixtures/contracts-reserves-native-composition.json'));
  const composedSha=value=>createHash('sha256').update(value).digest('hex');
  assert.equal(composedSha(roleSource),composition.roleFixtureSha256,'Frozen role fixture is unchanged');
  assert.equal(composedSha(contractsSource),composition.contractsFixtureSha256,'Frozen Contracts fixture is unchanged');
  assert.equal(role.baseCommit,'b77cb9de100a864c8aace8fb9e07053220ccd23a');
  assert.equal(role.approvedCommit,'05c5a359df6a156166a5d5cef6bb4a0ef68a3b45');
  assert.equal(contracts.baseCommit,role.baseCommit);
  assert.equal(composition.baseCommit,role.baseCommit);
  assert.equal(role.patches.length,1);
  assert.equal(contracts.patches.length,1);
  assert.equal(composedSha(familyNormalized),composition.composedSha256,'Complete composed native artifact is pinned');
  const invert=(text,fixture)=>{
    for(const amendment of [...fixture.patches].reverse()){
      assert.notEqual(amendment.after,amendment.before,'Each reviewed amendment changes an exact literal');
      assert.equal(text.split(amendment.after).length-1,1,'Exact composed amendment occurs once: '+amendment.label);
      text=text.replace(amendment.after,amendment.before);
    }
    return text;
  };
  const roleOnly=invert(familyNormalized,contracts),contractsOnly=invert(familyNormalized,role);
  assert.equal(composedSha(roleOnly),role.afterSha256,'Removing Contracts restores the complete reviewed role artifact');
  assert.equal(composedSha(contractsOnly),contracts.afterSha256,'Removing role restores the complete reviewed Contracts artifact');
  familyNormalized=invert(roleOnly,role);
  const contractsNormalized=invert(contractsOnly,contracts);
  assert.equal(composedSha(familyNormalized),role.beforeSha256,'Role reversal restores every byte of its immutable base');
  assert.equal(composedSha(contractsNormalized),contracts.beforeSha256,'Contracts reversal restores every byte of its immutable base');
  assert.equal(familyNormalized,contractsNormalized,'Both inversion orders recover the identical complete historical source');
  assert.equal(composedSha(familyNormalized),composition.beforeSha256,'Composition preserves the shared base before historical proofs');
  // T09 changes only these three frozen literals. Verify the full native bytes
  // before and after inversion; the historical proofs below remain unchanged.
  const dessert=JSON.parse(source('./fixtures/dessert-preparations-native-extensions.json'));
  assert.equal(dessert.baseCommit,'ed0ec7fda5a4bf7a92846ee31e2fba786753a406');
  assert.equal(dessert.approvedCommit,'456a091d61ddd18fecf261b1d71f5f0a227ccc74');
  assert.equal(dessert.patches.length,3);
  const nativeSha=value=>createHash('sha256').update(value).digest('hex');
  assert.equal(nativeSha(familyNormalized),dessert.afterSha256,'Complete native source matches the reviewed T09 artifact');
  for(const amendment of [...dessert.patches].reverse()){
    assert.notEqual(amendment.after,amendment.before,'T09 amendment changes an exact literal');
    assert.equal(familyNormalized.split(amendment.after).length-1,1,'Exact T09 native amendment occurs once: '+amendment.label);
    familyNormalized=familyNormalized.replace(amendment.after,amendment.before);
  }
  assert.equal(nativeSha(familyNormalized),dessert.beforeSha256,'Only the three T09 literals reverse to the complete prior native source');
  // Stitch19/20 extends the canonical member context/writer with server-bound
  // identity and explicit manual choices. Reverse only these exact reviewed
  // literals before applying the earlier FAM source-preservation proof.
  const stitch=JSON.parse(source('./fixtures/stitch19-20-native-extensions.json'));
  assert.equal(stitch.baseCommit,'0f3131f3deb1ff63f3accca9c591521b04f4f212');
  for(const amendment of [...stitch.patches].reverse()){
    assert.equal(familyNormalized.split(amendment.after).length-1,1,'Exact Stitch19/20 native amendment occurs once: '+amendment.label);
    familyNormalized=familyNormalized.replace(amendment.after,amendment.before);
  }
  familyNormalized=familyNormalized.replace(preparationScript,'');
  for(const amendment of [...fam.patches].reverse()){
    assert.equal(familyNormalized.split(amendment.after).length-1,1,'Exact FAM amendment occurs once: '+amendment.label);
    familyNormalized=familyNormalized.replace(amendment.after,amendment.before);
  }
  assert.match(familyNormalized,extendedMemberWriter);
  // Fixed literal amendments, not broad function skips: every byte outside the
  // reviewed E07.3 amendments must still match the original V5 source.
  const amendments=JSON.parse(source('./fixtures/e07-3-native-extensions.json'));
  const sharedTaskRetention={before:"if(t.state==='open'&&!current.has(t.key)){",after:"if(t.state==='open'&&!current.has(t.key)&&!s.runeSyncRequired&&!window.DobbySharedRunesV2?.available?.()){"};
  assert.equal(preview.split(sharedTaskRetention.after).length-1,1,'Shared task retention has one native boundary');
  let e073Normalized=familyNormalized.replace(sharedTaskRetention.after,sharedTaskRetention.before);
  const e074=JSON.parse(source('./fixtures/e07-4-native-extensions.json'));
  for(const amendment of [...e074.patches].reverse()){assert.equal(e073Normalized.split(amendment.after).length-1,amendment.occurrences||1,'Each E07.4 amendment occurs exactly once');e073Normalized=e073Normalized.replaceAll(amendment.after,amendment.before);}
  for(const amendment of amendments.patches){assert.equal(e073Normalized.split(amendment.after).length-1,1,'Each approved amendment occurs exactly once');e073Normalized=e073Normalized.replaceAll(amendment.after,amendment.before);}
  const normalized=e073Normalized.replace(extendedMemberWriter,originalMemberWriter).replace('<script src="./family-profile.js?v=20261110-e06-1"></script>\n','').replaceAll('\r\n','\n').replaceAll('dobby-v5-familial-preview-20261108','dobby-stitch-preview-20261105')
    .replaceAll('dobby-v5-familial-files-20261108','dobby-stitch-preview-files-20261105')
    .replaceAll('./stitch-v5.js?v=20261110-e06-1','./stitch-v5.js?v=20261107-1')
    .replace("/* DOBBY_BOOT_ROUTE_SAFE_V1 */\nwindow.__dobbyStartupRoute = { page: st.page, detail: st.detail };\nst.page = 'home';\nst.detail = null;\n", '');
  assert.equal(normalized===original.replaceAll('\r\n','\n'),true,'Every native source byte outside the exact approved amendments is preserved');
  assert.match(preview,/dobby-v5-familial-preview-20261108/);
  assert.match(preview,/dobby-v5-familial-files-20261108/);
  assert.doesNotMatch(preview,/indexedDB\.open\('dobby-stitch-preview-files-20261105'/);
  assert.match(preview,/stitch-v5\.js\?v=20261110-e06-1/);
  const loader=source('../stitch-v5.js');
  assert.match(loader,/family-v2\.js\?v=20261110-e06-1/);
  assert.match(loader,/family-modules\.js\?v=20261110-runes-1/);
  assert.match(loader,/family-agenda\.js\?v=20261108-7/);
  assert.match(loader,/family-agenda\.css\?v=20261108-7/);
  assert.match(loader,/family-missions\.js\?v=20261110-runes-1/);
  assert.match(loader,/family-missions\.css\?v=20261108-7/);
  assert.match(loader,/family-files\.js\?v=20261108-9/);
  assert.match(loader,/family-files\.css\?v=20261108-9/);
  assert.match(loader,/family-health\.js\?v=20261108-7/);
  assert.match(loader,/family-health\.css\?v=20261108-7/);
});


test('Stitch V5 integration adds shared panier without removing original preparation UI', async () => {
  const listeners = [];
  const sandbox = {
    st:{page:'shop',extraPage:'',planned:{},shopFinal:null,extras:[]},
    drawShop:()=>'<div id="original-v5-shopping">Préparation V5 originale</div>',
    render:()=>{},save:()=>{},
    document:{
      addEventListener:(type,handler)=>listeners.push(type),
      getElementById:()=>null,
      createElement:()=>({id:'',hidden:false,innerHTML:''}),
      body:{append:()=>{}},activeElement:null
    },
    window:{addEventListener:()=>{}},
    setInterval:()=>0,
    queueMicrotask:fn=>Promise.resolve().then(fn),
    console
  };
  vm.runInNewContext(bridge,sandbox);
  const html = sandbox.drawShop();
  assert.match(html,/Le panier commun/);
  assert.match(html,/original-v5-shopping/);
  assert.match(html,/Connecter mon foyer/);
  assert.ok(listeners.includes('submit'));
  assert.ok(listeners.includes('change'));
});

test('module adapter fails closed when Supabase modules table is missing', async () => {
  let provider;
  const sandbox={
    st:{page:'family',familyDocs:[],famHealth:[{id:'test',name:'privé'}]},
    document:{addEventListener:()=>{}},
    window:{DobbyRunesReady:Promise.resolve(runes),DobbyFamilyUI:{
      getContext:()=>({userId:'u1',householdId:'h1'}),
      meta:async()=>null,
      putMeta:async()=>{},
      authorized:async()=>{ const error=Error('Table absent'); error.status=404;throw error; },
      esc:String,repaint:()=>{},showMessage:()=>{},openModal:()=>{},
      registerModules:x=>{provider=x;}
    }},
    clearTimeout:()=>{},setTimeout:()=>0,localStorage:{setItem:()=>{}},confirm:()=>true,
    save:()=>{},render:()=>{},console
  };
  vm.runInNewContext(modules,sandbox);
  assert.ok(provider);
  await provider.start();
  const html=provider.html();
  assert.match(html,/Erreur HTTP 404 sur les modules familiaux/);
  assert.match(html,/Données locales \(non synchronisées\)/);
  assert.match(html,/Rendez-vous médicaux et santé/);
  assert.doesNotMatch(html,/data-fm-action="activate"/);
});

test('module schema enforces household isolation and excludes health and attachments', () => {
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/WITH CHECK \(/);
  assert.match(sql,/household_id = dobby_v2_modules\.household_id/);
  assert.doesNotMatch(sql,/module IN \([^)]*'health'/s);
  assert.doesNotMatch(sql,/module IN \([^)]*'documents'/s);
  assert.match(modules,/attachmentName/);
});

test('preview denies cross-household browser reuse and drops unauthorized session', () => {
  assert.match(bridge,/deviceHouseholdId/);
  assert.match(bridge,/deviceHousehold !== hh/);
  assert.match(bridge,/profil de navigateur distinct/);
  assert.match(bridge,/await delMeta\('session'\)/);
});


test('family events and selected medical visits share the household without uploading private famHealth',()=>{
  assert.match(modules,/keys:\['familyMembers','famContacts','famLists','familyEvents','sharedHealthVisits','sharedFamilyNotes','familyPreparationTemplates','familyEventPreparations'\]/);
  assert.doesNotMatch(modules,/keys:\[[^\]]*'famHealth'/);
});


test('manual missions remain separate from automatic tasks',()=>{
  assert.match(modules,/keys:\['autoTasks','manualMissions','runeCredits'\]/);
});

test('binary file uploads do not use the JSON modules API',()=>{
  const files=source('../family-files.js');
  const bucketSql=source('../../sql-proposals/dobby-family-files.sql');
  assert.match(bridge,/storageFetch/);
  assert.match(bridge,/storage\/v1\/object/);
  assert.match(files,/api\.storageFetch\('POST',path,file\)/);
  assert.match(files,/api\.storageFetch\('GET',d\.cloudPath\)/);
  assert.match(files,/DobbyFamilyContracts\.removeAttachment\(d\.id,'legacy-cloud'\)/);
  assert.doesNotMatch(files,/api\.storageFetch\('DELETE',d\.cloudPath\)/,'Published shared bytes survive metadata removal until distinct physical cleanup');
  assert.match(bucketSql,/dobby-family-files/);
  assert.match(bucketSql,/m\.household_id::text=\(storage\.foldername\(name\)\)\[1\]/);
  assert.match(bucketSql,/public=false/);
  assert.doesNotMatch(files,/\bservice_role\b/);
});

test('shared health visits do not automatically upload previous local health records',()=>{
  assert.match(modules,/keys:\['familyMembers','famContacts','famLists','familyEvents','sharedHealthVisits','sharedFamilyNotes','familyPreparationTemplates','familyEventPreparations'\]/);
  assert.doesNotMatch(modules,/keys:\[[^\]]*'famHealth'/);
  const health=source('../family-health.js');
  assert.match(health,/sharedHealthVisits/);
  assert.doesNotMatch(health,/st\.famHealth\s*=/);
});


test('the general document panel excludes historical health documents even if previously shared', () => {
  const files = source('../family-files.js');
  const sandbox = {
    st: {page:'documents', familyDocs:[
      {id:'private-health', title:'Fiche privée', category:'Santé'},
      {id:'shared-health', title:'Fiche santé choisie', category:'Santé', sharedToHousehold:true},
      {id:'shared-insurance', title:'Contrat maison', category:'Assurances'}
    ]},
    window: {DobbyFamilyUI: {esc:String, getContext:()=>null, isModuleActive:()=>false}},
    drawDocuments:()=>'<div>Vue V5 initiale</div>',
    docEdit:null, docNoteEdit:null, docDetail:null,
    document: {addEventListener:()=>{}},
    render:()=>{}, save:()=>{}, console
  };
  vm.runInNewContext(files, sandbox);
  assert.equal(sandbox.window.DobbyFamilyFiles.sharedCount(), 1);
  const html = sandbox.drawDocuments();
  assert.match(html, /Contrat maison/);
  assert.doesNotMatch(html, /Fiche privée|Fiche santé choisie/);
  assert.equal(sandbox.st.familyDocs.length, 3);
  assert.match(html, /Vue V5 initiale/);
});
