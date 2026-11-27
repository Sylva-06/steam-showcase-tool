const fs = require('node:fs');
const path = require('node:path');
const root=path.resolve(__dirname,'../..');
const { _electron }=require(path.join(root,'web/node_modules/playwright-core'));
const { expect }=require(path.join(root,'web/node_modules/@playwright/test'));
const exe=process.env.DESKTOP_PACKAGED_EXE;
const version=exe?'packaged':'development';
const mode=process.argv[2]||'video-throttled';
const result=path.join(root,'desktop/test-results',process.env.DESKTOP_SWITCH_REPORT || 'creation-switch');
const profile=path.join(result,'profile-'+Date.now());
fs.mkdirSync(profile,{recursive:true});

(async()=>{
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:exe||require(path.join(root,'desktop/node_modules/electron')),args:[...(exe?[]:[path.join(root,'desktop')]),'--desktop-test-profile='+profile,'--desktop-test-hidden','--disable-gpu'],env});
 try{
 const p=await app.firstWindow();
 const errors=[];const checks=[];p.on('pageerror',e=>errors.push(e.message));
 await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0];win.setContentSize(1320,830);win.webContents.setBackgroundThrottling(false);});
 const cdp=await p.context().newCDPSession(p);
 if(mode.includes('throttled'))await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await expect(p.locator('.creation-tabs button')).toHaveCount(3);
 await p.locator('.preview-settings-trigger').click();
 await expect(p.locator('.nav-version')).toHaveText(`V${require('../package.json').version}`);
 await expect(p.getByRole('button', {name:'打开使用说明', exact:true})).toHaveCount(0);
 await expect(p.getByRole('button', {name:'打开最近导出文件夹', exact:true})).toBeVisible();
 await p.keyboard.press('Escape');
 const advanced = p.getByTestId('advanced-options');
 const advancedSummary = p.getByTestId('advanced-options-summary');
 await expect(advancedSummary).toContainText('推荐默认值');
 await expect(advanced.locator('.advanced-options-groups')).not.toBeVisible();
 await advancedSummary.focus();
 await advancedSummary.press('Enter');
 await expect(advanced.locator('.advanced-options-groups')).toBeVisible();
 await advancedSummary.scrollIntoViewIfNeeded();
 const advancedImage = await app.evaluate(async ({BrowserWindow}) => {
  const contents = BrowserWindow.getAllWindows()[0].webContents;
  return (await contents.capturePage(undefined, {stayHidden:true, stayAwake:true})).toPNG();
 });
 fs.writeFileSync(path.join(result, version+'-advanced.png'), Buffer.from(advancedImage));
 await advancedSummary.press('Space');
 await expect(advanced.locator('.advanced-options-groups')).not.toBeVisible();
 checks.push('settings omits the external guide and advanced options can be opened and closed with the keyboard');
 if(mode.includes('video')){
  await p.locator('.panel-convert input[type=file]').setInputFiles(path.join(root,'web/public/samples/sample-clip.mp4'));
  await expect.poll(()=>p.locator('.cut-preview video').evaluate(v=>v.currentTime)).toBeGreaterThan(0);
 }
 const report=await p.evaluate(async()=>{
  const selectors=['.panel-convert','.music-workspace','.studio-upload-panel'];
  const tabs=[...document.querySelectorAll('.creation-tabs button')];
  const dims=()=>({width:document.documentElement.clientWidth,headingX:document.querySelector('.studio-workspace-heading').getBoundingClientRect().left,modeX:tabs[0].getBoundingClientRect().left});
  const checkpoint=()=>new Promise(resolve=>setTimeout(resolve,0));
  const video=()=>document.querySelector('.cut-preview video');
  const hits=[];
  for(const next of [1,2,0,2,1,0,1,2,0,2,1,0]){
   const before=dims(), start=performance.now();
   tabs[next].click();
   let visibleAt;
   for(let n=0;n<30;n++){
    await checkpoint();
    if(tabs[next].getAttribute('aria-pressed')==='true'&&document.querySelector(selectors[next])?.getBoundingClientRect().height>0){
     visibleAt=performance.now();
     break;
    }
   }
   await new Promise(resolve=>setTimeout(resolve,80));
   hits.push({next,commitMs:visibleAt===undefined?null:Math.round((visibleAt-start)*10)/10,
    videoPaused:video()?.paused??null,before,after:dims()});
  }
  return hits;
 });
 expect(report.every(x=>x.commitMs!==null)).toBe(true);
 expect(report.every(x=>x.before.modeX===x.after.modeX&&x.before.width===x.after.width)).toBe(true);
 checks.push('switching across all three panels keeps the workspace geometry stable');
 if(mode.includes('video')){
  expect(report.every(x=>x.videoPaused===(x.next!==0))).toBe(true);
  checks.push('the cut video pauses on both other tabs and resumes on return');
 }
 const tabs=p.locator('.creation-tabs button');
 await tabs.nth(1).click();
 await p.getByLabel('歌名',{exact:true}).fill('Tab switch test');
 await tabs.nth(2).click();
 await p.locator('.steam-type-option').filter({has:p.locator('input[value=screenshot]')}).click();
 await tabs.nth(0).click();
 await tabs.nth(1).click();
 await expect(p.getByLabel('歌名',{exact:true})).toHaveValue('Tab switch test');
 await p.locator('.music-editor details summary').first().click();
 await p.locator('.music-editor input[type=url]').fill('https://example.com/song');
 const live=p.locator('.music-preview .guide-player-preview');
 await expect(live.getByRole('link',{name:'点我听歌'})).toBeVisible();
 await p.locator('.music-editor select').filter({has:p.locator('option[value=center]')}).selectOption('center');
 const rowsOf=preview=>preview.evaluate(element=>{
  const bounds=element.getBoundingClientRect();
  return [...element.children].map(row=>{
   const rect=row.getBoundingClientRect();
   return {text:row.textContent,width:rect.width/bounds.width,left:(rect.left-bounds.left)/bounds.width,align:getComputedStyle(row).textAlign};
  });
 });
 const screenshot=async name=>{
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const bytes=await app.evaluate(async({BrowserWindow})=>{
   const contents=BrowserWindow.getAllWindows()[0].webContents;
   return (await contents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG();
  });
  fs.writeFileSync(path.join(result,name),Buffer.from(bytes));
 };
 await p.locator('.music-editor details summary').first().click();
 await screenshot(version+'-music-live.png');
 for(const alignment of ['center','right']){
  await p.locator('.music-editor details summary').first().click();
  await p.locator('.music-editor select').filter({has:p.locator('option[value=center]')}).selectOption(alignment);
  await p.locator('.music-editor details summary').first().click();
  const expected=await rowsOf(live);
  await p.locator('.music-template-trigger').click();
  const template=p.locator('.music-template-grid button[aria-pressed=true]').locator('.guide-player-preview');
  const actual=await rowsOf(template);
  expect(actual.map(row=>row.text)).toEqual(expected.map(row=>row.text));
  expect(actual).toHaveLength(5);
  for(const [index,row] of actual.entries()){
   expect(row.width).toBeCloseTo(index<2?24/34:1,2);
   expect(row.width).toBeCloseTo(expected[index].width,2);
   expect(row.left).toBeCloseTo(0,2);
   expect(row.align).toBe(alignment);
  }
  await expect(template.locator('a')).toHaveCount(0);
  if(alignment==='center')await screenshot(version+'-music-templates.png');
  await p.keyboard.press('Escape');
 }
 checks.push('live and template previews match tutorial row widths, alignment, and link text');
 const uploadHelp = p.locator('.music-upload-help');
 await uploadHelp.locator('summary').click();
 await expect(uploadHelp.locator('a[href^="https://steamcommunity.com/"]')).toBeVisible();
 await expect(uploadHelp.getByRole('link', {name:'打开排版教程 ↗'})).toHaveAttribute('href', 'https://www.xiaoheihe.cn/app/bbs/link/d4a3710fc06c');
 await expect(uploadHelp.locator('img')).toHaveCount(0);
 await uploadHelp.locator('summary').click();
 await tabs.nth(2).click();
 await expect(p.locator('input[value=screenshot]')).toBeChecked();
 checks.push('music edits and upload options survive repeated switches');
 await p.locator('.preview-settings-trigger').click();
 await p.locator('.nav-language').selectOption('en');
 await p.keyboard.press('Escape');
 const mismatch=()=>p.locator('.creation-tabs').evaluate(group=>{
  const tab=group.querySelector('button[aria-pressed=true]').getBoundingClientRect();
  const underline=group.querySelector('.selection-track').getBoundingClientRect();
  const center = rect => rect.left + rect.width / 2;
  return Math.max(Math.abs(center(tab)-center(underline)),Math.abs(underline.width-32));
 });
 await expect.poll(mismatch).toBeLessThan(2);
 checks.push('the compact underline stays centered after the buttons resize');
 await p.locator('[data-onboarding-target="nav-resources"]').click();
 const rules = p.locator('.format-example');
 await expect(rules.locator('.format-source')).toContainText('[h1]');
 await expect(rules.locator('.format-rendered .steam-heading-h1')).toBeVisible();
 await expect(rules.locator('a[href$="/comment/Profile/formattinghelp"]')).toBeVisible();
 await expect(rules.locator('img')).toHaveCount(0);
 checks.push('upload links and formatting examples work without third-party screenshots');
 expect(errors).toEqual([]);
 const summary={version,mode,profile,checks,errors,measuredAt:new Date().toISOString(),windowCssPixels:[1320,830],switches:report.length,shiftCount:report.filter(x=>x.before.modeX!==x.after.modeX||x.before.width!==x.after.width).length,maxCommitMs:Math.max(...report.map(x=>x.commitMs)),backgroundVideoUnpaused:report.filter(x=>x.next!==0&&x.videoPaused===false).length,report};
 fs.writeFileSync(path.join(result,version+'-'+mode+'.json'),JSON.stringify(summary,null,2));
 const {report:_,...totals}=summary;console.log(totals);
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
