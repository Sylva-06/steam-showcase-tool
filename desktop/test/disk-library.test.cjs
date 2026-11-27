const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createDiskLibrary}=require('../lib/diskLibrary.cjs');
const base=path.resolve(__dirname,'../test-results/disk-library');
async function fixture(io){await fs.mkdir(base,{recursive:true});const temp=await fs.mkdtemp(path.join(base,'case-')),dataDirectory=path.join(temp,'data'),root=path.join(temp,'works');const store=createDiskLibrary({dataDirectory,defaultRoot:root,...(io?{io}: {})});return{temp,dataDirectory,root,store};}
async function entry(id='abcdefghijklmnopqrstuvwx'){return{id,sourceName:'cover.gif',preset:'guide',createdAt:1,workshopParts:1,workshopRows:1,complete:true,notes:'original notes',files:[{name:'cover.gif',type:'image/gif',width:64,height:64,finalFps:20,finalQuality:100,status:'original',bytes:new Uint8Array(await fs.readFile(path.join(__dirname,'fixtures/test-animation.gif'))),thumbnail:new Uint8Array(await fs.readFile(path.join(__dirname,'fixtures/test-image.png')))}]};}
test('stores a single actual image, tiny preview and metadata; identical retries reuse the folder',async()=>{
 const {store,root,dataDirectory}=await fixture(),input=await entry(),record=await store.save(input);
 assert.deepEqual(await fs.readFile(record.files[0].path),Buffer.from(input.files[0].bytes));
 assert.equal((await store.list()).length,1);assert.equal((await store.readFile(input.id,0)).bytes.length,input.files[0].bytes.length);
 const index=JSON.parse(await fs.readFile(path.join(dataDirectory,'artwork-index/index.json'),'utf8'));
 assert.equal(index.entries[0].files[0].bytes,undefined);assert.equal(index.entries[0].files[0].blob,undefined);
 assert.ok((await store.readThumbnail(input.id,0)).length>0);
 await store.save(input);assert.equal((await fs.readdir(root)).length,1);
 await store.updateNotes(input.id,' updated ');assert.equal((await store.list())[0].notes,'updated');
});
test('serialized concurrent saves retain both records and clearing records preserves the files',async()=>{
 const {store}=await fixture(),a=await entry(),b=await entry('zyxwvutsrqponmlkjihgfedc');
 const records=await Promise.all([store.save(a),store.save(b)]);assert.equal((await store.list()).length,2);
 await store.remove(a.id);assert.equal((await fs.stat(records[0].files[0].path)).isFile(),true);assert.equal((await store.list()).length,1);
 await store.clear();assert.equal((await fs.stat(records[1].files[0].path)).isFile(),true);assert.equal((await store.list()).length,0);
});
test('missing files are visible and relinking verifies every file before changing the record',async()=>{
 const {store,temp}=await fixture(),input=await entry(),record=await store.save(input),newFolder=path.join(temp,'moved');await fs.mkdir(newFolder);
 await fs.rename(record.files[0].path,path.join(newFolder,'cover.gif'));assert.equal((await store.list())[0].files[0].missing,true);
 await assert.rejects(store.filePath(input.id,0),/找不到/);
 const wrong=path.join(temp,'wrong');await fs.mkdir(wrong);await fs.writeFile(path.join(wrong,'cover.gif'),'different');
 await assert.rejects(store.relink(input.id,wrong),/修改/);assert.equal((await store.list())[0].folder,record.folder);
 const next=await store.relink(input.id,newFolder);assert.equal(next.files[0].missing,false);assert.equal(await store.filePath(input.id,0),path.join(newFolder,'cover.gif'));
});
test('an index-write failure leaves the file intact and a retry completes without an extra copy',async()=>{
 let fail=true;const io={...fs,rename:async(a,b)=>{if(fail&&b.endsWith('index.json')){fail=false;throw Object.assign(Error('simulated disk failure'),{code:'EIO'})}return fs.rename(a,b)}};
 const {store,root}=await fixture(io),input=await entry();await assert.rejects(store.save(input),/simulated/);
 const folders=await fs.readdir(root);assert.equal(folders.length,1);const file=path.join(root,folders[0],'cover.gif');assert.deepEqual(await fs.readFile(file),Buffer.from(input.files[0].bytes));
 await store.save(input);assert.equal((await fs.readdir(root)).length,1);assert.equal((await store.list()).length,1);
});
test('rejects unsafe metadata and malformed images without resetting a corrupt index',async()=>{
 const {store,dataDirectory}=await fixture(),input=await entry();
 await assert.rejects(store.save({...input,id:'../../wrong'}));
 await assert.rejects(store.save({...input,files:[{...input.files[0],name:'bad.exe'}]}));
 await assert.rejects(store.save({...input,files:[{...input.files[0],bytes:new Uint8Array([1,2,3])}]}));
 await assert.rejects(store.save({...input,files:[input.files[0],input.files[0]]}));
 await store.save(input);const index=path.join(dataDirectory,'artwork-index/index.json');await fs.writeFile(index,'invalid JSON');
 await assert.rejects(store.list());assert.equal(await fs.readFile(index,'utf8'),'invalid JSON');
});
