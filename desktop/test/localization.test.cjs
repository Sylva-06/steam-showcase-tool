const {test}=require('node:test');
const assert=require('node:assert/strict');
const {locales,translateNative}=require('../lib/localization.cjs');
test('native menus and save titles use all supported application languages',()=>{
  assert.deepEqual(locales,['en','uk','cs','es','zh']);
  for(const locale of locales.filter(l=>l!=='zh'))for(const key of ['文件','编辑','视图','帮助','保存制作结果','使用说明','打开素材库文件夹']){
    const text=translateNative(key,locale);assert.ok(text.length>0);assert.doesNotMatch(text,/[\u3400-\u9fff]/);
  }
  assert.equal(translateNative('文件','es'),'Archivo');
  assert.equal(translateNative('文件','zh'),'文件');
});
