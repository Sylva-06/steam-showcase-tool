export const templates = [
  {id:'taiji',name:'太极进度条',description:'最新参考：☯ 进度点、双行歌词、音量与两行控制符号。'},
  {id:'minimal',name:'经典细线',description:'听歌链接、细长进度条与紧凑控制行。'},
  {id:'classic',name:'音量与状态',description:'时间、音量和分行播放状态符号。'},
  {id:'lyric',name:'双行歌词',description:'两行歌词或个签，配轻量播放器。'},
  {id:'ornament',name:'留白排版',description:'歌手、细线与分行控制区。'},
  {id:'custom',name:'自由内容',description:'直接编辑标题和描述，不添加播放器符号。'}
];
export function parseTime(value){
  if(!/^\d{1,3}:[0-5]\d$/.test(value))return NaN;
  const [m,s]=value.split(':').map(Number); return m*60+s;
}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const glyphs={italic:'𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍𝑎𝑏𝑐𝑑𝑒𝑓𝑔ℎ𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧',bold:'𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳',script:'𝒜ℬ𝒞𝒟ℰℱ𝒢ℋℐ𝒥𝒦ℒℳ𝒩𝒪𝒫𝒬ℛ𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵𝒶𝒷𝒸𝒹ℯ𝒻ℊ𝒽𝒾𝒿𝓀𝓁𝓂𝓃ℴ𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏'};
export function fancy(text,style){const glyph=Array.from(glyphs[style]||'');return Array.from(text,c=>{const i=alphabet.indexOf(c);return i>=0&&glyph[i]?glyph[i]:c}).join('')}
function validSongUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!/[[\]\s]/.test(value)}catch{return false}}
// Units are full-width characters. Quarter and hair spaces retain fractional padding.
function textWidth(text){return Array.from(text).reduce((n,c)=>n+(/\p{Mark}|[\u200e\ufe0f]/u.test(c)?0:c==='\u2005'?.25:c==='\u200a'?.0625:/^[\x20-\x7e]$/.test(c.normalize('NFKD'))?.5:1),0)}
function spaces(width){let n=Math.max(0,Math.round(width*16));const full=Math.floor(n/16);n%=16;return '\u3000'.repeat(full)+'\u2005'.repeat(Math.floor(n/4))+'\u200a'.repeat(n%4)}
function lyricRows(value){
 const rows=[];
 for(const line of value.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n')){
  let row='',width=0;
  for(const char of Array.from(line.trim())){const next=textWidth(char);if(width+next>24&&row){rows.push(row);row='';width=0}row+=char;width+=next}
  rows.push(row);
 }
 while(rows.length<2)rows.push('');
 return rows;
}
function listenLink(url,label){return url&&validSongUrl(url)?`[url=https://steamcommunity.com:/linkfilter/?url=${encodeURIComponent(url)}][b][u]${label}[/u][/b][/url]`:''}
function guideRows(fields,bar,control,time,listen,label){
 let controls;
 switch(fields.template){
  case 'classic':controls=[bar,`${control}　${time}　 ─○─`,'ᴴᴰ　⚙　❐　↔　♫'];break;
  case 'lyric':controls=[bar,`${control}　${time}`,'────○　♫'];break;
  case 'ornament':controls=[bar,`◁　${fields.playing==='pause'?'Ⅱ':'▷'}　▷　${time}`,`${fields.artist}　ᴴᴰ`];break;
  case 'minimal':controls=[bar,`${control}　──○　${time}`,'ᴴᴰ　❐　↔　♫'];break;
  default:controls=[bar,`${control}　　 ${time}`,'────○ ☯　　 ᴴᴰ ⚙ ❐ ▭'];
 }
 const rows=lyricRows(fields.lyrics).map(text=>({text,markup:text,width:24}));
 controls.forEach((text,index)=>rows.push({text:text+(index===2&&listen?'　'+label:''),markup:text+(index===2&&listen?'　'+listen:''),width:34}));
 return rows;
}
export function validate(fields){
  if(fields.template==='custom')return[...(!fields.song.trim()&&fields.destination!=='profile'?['请填写标题。']:[]),...(!fields.customContent?.trim()?['请填写描述内容。']:[])];
  const errors=[];const p=parseTime(fields.position),d=parseTime(fields.duration);
  if(!fields.song.trim())errors.push('请填写歌名。');
  if(!Number.isFinite(p)||!Number.isFinite(d)||d===0)errors.push('时间请填写为 分:秒，例如 1:24；总时长应大于零。');
  else if(p>d)errors.push('当前时间不能超过总时长。');
  if(fields.url&&!validSongUrl(fields.url))errors.push('听歌链接需为完整的 HTTP 或 HTTPS 地址，且不含空格、方括号或账号密码。');
  if(fields.destination==='guide'){
   if(lyricRows(fields.lyrics).length>2)errors.push('歌词超出两行，请缩短内容或切换自由内容。');
   if(fields.template==='ornament'&&textWidth(fields.artist)+(fields.url?8:3)>34)errors.push('歌手名称过长，请缩短名称或切换其他样式。');
  }
  return errors;
}
export function buildPlayer(fields, label='点我听歌'){
  if(fields.template==='custom')return{title:fields.song,description:fields.customContent||'',preview:fields.customContent||'',previewText:fields.customContent||'',rows:[],ratio:0};
  const title=fancy(fields.song.trim(),fields.font);
  const d=parseTime(fields.duration),p=parseTime(fields.position),len=Number(fields.barLength);
  const ratio=Number.isFinite(p)&&d>0?Math.max(0,Math.min(1,p/d)):0;
  const point=Math.round(ratio*(len-1));const bar='─'.repeat(point)+(fields.template==='taiji'?'☯':'◉')+'─'.repeat(len-1-point);
  const control=`◄◄　${fields.playing==='pause'?'▐▐':'▶'}　►►`;
  const time=`${fields.position} / ${fields.duration}`;
  const lyrics=fields.lyrics.split('\n').filter(s=>s.trim()).slice(0,2);
  const profile=fields.destination==='profile';
  let lines;
  switch(fields.template){
    case 'taiji':lines=[...lyrics,bar,`${control}　　 ${time}`,'────○ ☯　　 ᴴᴰ ⚙ ❐ ▭'];break;
    case 'classic':lines=[bar,`${control}　${time}　 ─○─`, 'ᴴᴰ　⚙　❐　↔　♫',...lyrics];break;
    case 'lyric':lines=[...lyrics,bar,`${control}　${time}`];break;
    case 'ornament':lines=[fields.artist,bar,`◁　${fields.playing==='pause'?'Ⅱ':'▷'}　▷`,`${time}　　ᴴᴰ`,...lyrics.slice(0,1)];break;
    default:lines=[bar,`${control}　──○　${time}　ᴴᴰ ❐ ↔ ♫`,...lyrics];
  }
  lines=lines.filter(Boolean);
  const listen=listenLink(fields.url,label);
  const rows=profile?[]:guideRows(fields,bar,control,time,listen,label);
  let description;
  if(profile){
    const head=`${fields.artist}《${fields.song}》${listen?' '+listen:''}`;
    description=[head,...lines.map(line=>lyrics.includes(line)?`[b][u]${line}[/u][/b]`:line)].join('\n');
  }else description=rows.map(row=>{
   const remaining=Math.max(0,row.width-textWidth(row.text));
   const left=fields.alignment==='left'?0:fields.alignment==='right'?remaining:remaining/2;
   return '\u200e'+spaces(left)+row.markup+spaces(remaining-left);
  }).join('');
  return{title,description,preview:profile?[`${fields.artist}《${fields.song}》${listen?'　'+label:''}`,...lines].join('\n'):rows.map(row=>row.text).join('\n'),previewText:profile?description:rows.map(row=>row.markup).join('\n'),rows,ratio};
}
