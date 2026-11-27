const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const ID = /^[A-Za-z0-9_-]{16,64}$/;
const TYPES = { 'image/gif': ['.gif'], 'image/png': ['.png'], 'image/jpeg': ['.jpg','.jpeg'], 'image/webp': ['.webp'], 'image/bmp': ['.bmp'] };
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function bytes(value, max) {
  if (!(value instanceof Uint8Array) && !(value instanceof ArrayBuffer)) throw Error('无效的文件内容。');
  if (!value.byteLength || value.byteLength > max) throw Error('文件大小超出范围。');
  return Buffer.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value);
}
function imageMatches(buffer, type) {
  if (type==='image/gif') return /^GIF8[79]a$/.test(buffer.toString('ascii',0,6));
  if (type==='image/png') return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type==='image/jpeg') return buffer[0]===255 && buffer[1]===216;
  if (type==='image/webp') return buffer.toString('ascii',0,4)==='RIFF' && buffer.toString('ascii',8,12)==='WEBP';
  return type==='image/bmp' && buffer.toString('ascii',0,2)==='BM';
}
function safeName(name) {
  const result=String(name??'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[. ]+$/,'').slice(0,120);
  if (!result || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(result)) throw Error('无效的作品文件名。');
  return result;
}
function requireId(id) { if (typeof id!=='string' || !ID.test(id)) throw Error('无效的作品记录。'); }

function createDiskLibrary({dataDirectory,defaultRoot,io=fs}) {
  const indexFile=path.join(dataDirectory,'artwork-index','index.json');
  const thumbRoot=path.join(dataDirectory,'artwork-index','thumbnails');
  let queue=Promise.resolve();
  const run=task=>{const result=queue.then(task);queue=result.catch(()=>{});return result;};
  async function readIndex() {
    let raw;
    try {raw=await io.readFile(indexFile,'utf8');} catch(e) {if(e.code==='ENOENT')return {version:1,root:defaultRoot,entries:[]};throw e;}
    const value=JSON.parse(raw);
    if(value.version!==1 || !path.isAbsolute(value.root) || !Array.isArray(value.entries))throw Error('作品目录记录损坏，原文件未改动。');
    for(const entry of value.entries){
      requireId(entry.id);
      if(!path.isAbsolute(entry.folder) || !Array.isArray(entry.files))throw Error('无效的作品目录记录。');
      for(const file of entry.files)if(!path.isAbsolute(file.path) || path.dirname(file.path)!==entry.folder || !TYPES[file.type]?.includes(path.extname(file.path).toLowerCase()) || !/^[a-f0-9]{64}$/.test(file.sha256))throw Error('无效的作品文件记录。');
    }
    return value;
  }
  async function atomic(file,data) {
    await io.mkdir(path.dirname(file),{recursive:true});
    const temporary=file+'.'+process.pid+'.'+crypto.randomBytes(5).toString('hex')+'.tmp';
    try {await io.writeFile(temporary,data,{flag:'wx'});await io.rename(temporary,file);}
    catch(e){await io.unlink(temporary).catch(()=>{});throw e;}
  }
  const writeIndex=index=>atomic(indexFile,JSON.stringify(index,null,2));
  function find(index,id){requireId(id);const entry=index.entries.find(e=>e.id===id);if(!entry)throw Error('找不到这条作品记录。');return entry;}
  async function exists(file){try{return (await io.stat(file)).isFile();}catch(e){if(e.code==='ENOENT')return false;throw e;}}
  async function verify(file){
    const data=await io.readFile(file.path);
    if(data.length!==file.size || hash(data)!==file.sha256)throw Error('作品文件已被修改，请重新定位正确文件。');
    return data;
  }
  async function describe(entry){return {...entry,files:await Promise.all(entry.files.map(async file=>({...file,missing:!await exists(file.path)})))};}
  function thumbnailPath(id,index){requireId(id);if(!Number.isSafeInteger(index)||index<0||index>63)throw Error('无效的缩略图。');return path.join(thumbRoot,`${id}-${index}.png`);}
  async function dropThumbnails(entries){for(const entry of entries)for(let i=0;i<entry.files.length;i++)await io.unlink(thumbnailPath(entry.id,i)).catch(()=>{});}
  return {
    info:()=>run(async()=>({root:(await readIndex()).root,indexDirectory:path.dirname(indexFile)})),
    setRoot:directory=>run(async()=>{
      if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('无效的保存文件夹。');
      await io.mkdir(directory,{recursive:true});
      const probe=path.join(directory,'.artwork-write-'+crypto.randomBytes(8).toString('hex'));
      await io.writeFile(probe,'',{flag:'wx'});await io.unlink(probe);
      const index=await readIndex();index.root=directory;await writeIndex(index);return directory;
    }),
    list:()=>run(async()=>Promise.all((await readIndex()).entries.sort((a,b)=>b.createdAt-a.createdAt).map(describe))),
    save:input=>run(async()=>{
      requireId(input?.id);
      if(!['workshop','showcase','featured','guide'].includes(input.preset) || !Array.isArray(input.files) || !input.files.length || input.files.length>64 || !Number.isFinite(input.createdAt) || ![1,2,3].includes(input.workshopRows) || !Number.isSafeInteger(input.workshopParts) || input.workshopParts<1 || input.workshopParts>64)throw Error('无效的作品数据。');
      let total=0;
      const names=new Set();
      const files=input.files.map(file=>{
        const name=safeName(file.name),buffer=bytes(file.bytes,128*1024*1024);
        if(!TYPES[file.type]?.includes(path.extname(name).toLowerCase()) || !imageMatches(buffer,file.type) || names.has(name.toLowerCase()))throw Error('无效或重复的图片文件。');
        names.add(name.toLowerCase());total+=buffer.length;
        if(!Number.isSafeInteger(file.width)||!Number.isSafeInteger(file.height)||file.width<1||file.height<1||file.width>65535||file.height>65535)throw Error('无效的图片尺寸。');
        const thumb=file.thumbnail?bytes(file.thumbnail,1024*1024):null;
        if(thumb&&!imageMatches(thumb,'image/png'))throw Error('无效的预览图片。');
        return {name,buffer,thumbnail:thumb,type:file.type,width:file.width,height:file.height,finalFps:file.finalFps,finalQuality:file.finalQuality,status:file.status,sha256:hash(buffer)};
      });
      if(total>512*1024*1024)throw Error('单组作品过大。');
      const index=await readIndex(),existing=index.entries.find(e=>e.id===input.id);
      if(existing){
        if(existing.files.length!==files.length||existing.files.some((f,i)=>f.sha256!==files[i].sha256))throw Error('作品记录与已有文件不一致，原文件未改动。');
        for(const file of existing.files)await verify(file);
        return describe(existing);
      }
      const base=safeName(String(input.sourceName||'作品').replace(/\.[^.]+$/,'')).slice(0,60);
      const folder=path.join(index.root,`${base}__${input.id}`);
      await io.mkdir(folder,{recursive:true});
      const record={id:input.id,createdAt:input.createdAt,sourceName:String(input.sourceName||'').slice(0,300),preset:input.preset,workshopParts:input.workshopParts,workshopRows:input.workshopRows,complete:input.complete===true,folder,notes:String(input.notes||'').slice(0,1000),...(input.musicText?{musicText:{title:String(input.musicText.title||'').slice(0,1000),description:String(input.musicText.description||'').slice(0,20000)}}:{}),files:[]};
      for(let i=0;i<files.length;i++){
        const file=files[i],destination=path.join(folder,file.name);
        if(await exists(destination)){
          if(hash(await io.readFile(destination))!==file.sha256)throw Error('目标位置已有不同内容的同名文件，未覆盖。');
        }else await io.writeFile(destination,file.buffer,{flag:'wx'});
        const meta={name:file.name,path:destination,type:file.type,size:file.buffer.length,width:file.width,height:file.height,finalFps:file.finalFps,finalQuality:file.finalQuality,status:file.status,sha256:file.sha256};
        await verify(meta);
        if(file.thumbnail)await atomic(thumbnailPath(input.id,i),file.thumbnail);
        record.files.push(meta);
      }
      if(record.musicText){
        for(const [name,value] of [['title.txt',record.musicText.title],['description.txt',record.musicText.description]]){
          const file=path.join(folder,name);
          if(await exists(file)){if(await io.readFile(file,'utf8')!==value)throw Error('目标位置已有不同的配套文字，未覆盖。');}
          else await io.writeFile(file,value,{flag:'wx'});
        }
      }
      index.entries.push(record);await writeIndex(index);
      return describe(record);
    }),
    readFile:(id,number)=>run(async()=>{
      const entry=find(await readIndex(),id),file=entry.files[number];
      if(!Number.isSafeInteger(number)||!file)throw Error('找不到这个作品文件。');
      return {bytes:new Uint8Array(await verify(file)),type:file.type,name:file.name};
    }),
    readThumbnail:(id,number)=>run(async()=>{
      const entry=find(await readIndex(),id);if(!entry.files[number])throw Error('找不到预览。');
      try{return new Uint8Array(await io.readFile(thumbnailPath(id,number)));}catch(e){if(e.code==='ENOENT')return null;throw e;}
    }),
    folder:id=>run(async()=>{const entry=find(await readIndex(),id);if(!(await io.stat(entry.folder)).isDirectory())throw Error('作品文件夹不存在，请重新定位。');return entry.folder;}),
    filePath:(id,number)=>run(async()=>{const entry=find(await readIndex(),id),file=entry.files[number];if(!Number.isSafeInteger(number)||!file||!await exists(file.path))throw Error('文件找不到，请重新定位。');return file.path;}),
    updateNotes:(id,notes)=>run(async()=>{const index=await readIndex(),entry=find(index,id);entry.notes=String(notes??'').replace(/\r\n?/g,'\n').trim().slice(0,1000);await writeIndex(index);}),
    remove:id=>run(async()=>{const index=await readIndex(),entry=find(index,id);index.entries=index.entries.filter(e=>e.id!==id);await writeIndex(index);await dropThumbnails([entry]);}),
    clear:()=>run(async()=>{const index=await readIndex(),entries=index.entries;index.entries=[];await writeIndex(index);await dropThumbnails(entries);}),
    relink:(id,directory)=>run(async()=>{
      if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('无效的作品文件夹。');
      const index=await readIndex(),entry=find(index,id),files=[];
      for(const file of entry.files){const next={...file,path:path.join(directory,file.name)};await verify(next);files.push(next);}
      entry.folder=directory;entry.files=files;await writeIndex(index);return describe(entry);
    }),
  };
}
module.exports={createDiskLibrary};
