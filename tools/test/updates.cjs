/* Node + Playwright-Core · prüft die gebaute Einzeldatei mit simulierten GitHub-Antworten. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,isMobile:true});
    const errors=[],requests=[];
    page.on('pageerror',err=>errors.push(err.message));
    const release=(tag,name='voxel-strike.html')=>({tag_name:tag,prerelease:true,assets:[{name,state:'uploaded',size:99,browser_download_url:'https://example.invalid/'}]});
    let data=[release('v0.0.1'),release('v10.0.1'),release('v9.99.9'),release('v11.0.0','voxel-strike.apk'),
      {...release('v12.0.0'),draft:true},release('v13.0.0/evil')];
    await page.route('https://api.github.com/repos/theAC1/voxel-strike/releases**',route=>{
      requests.push(route.request().url());
      return route.fulfill({status:data?200:403,json:data||{},headers:{'Access-Control-Allow-Origin':'*'}});
    });
    const url=pathToFileURL(path.resolve(process.env.WEB_FILE||'dist/voxel-strike.html')).href;
    await page.goto(url);
    const link=page.locator('#mainFoot button');
    await page.waitForFunction(()=>UI.mainFoot.textContent.includes('10.0.1'));
    await link.tap();
    await page.evaluate(()=>{HTMLAnchorElement.prototype.click=function(){window.downloadURL=this.href;};});
    await page.locator('#updateGet').tap();
    assert.equal(await page.evaluate(()=>window.downloadURL),'https://github.com/theAC1/voxel-strike/releases/download/v10.0.1/voxel-strike.html');
    console.log('OK  Beta, Versionsvergleich, Entwürfe, Plattformfilter und festes Downloadziel');
    data=null;
    await page.locator('#updateCheck').tap();
    await page.waitForFunction(()=>UI.updateHint.textContent.includes('fehlgeschlagen'));
    assert.equal(requests.length,2);
    data=[release('v0.0.1')];
    await page.locator('#updateCheck').tap();
    await page.waitForFunction(()=>UI.updateStatus.textContent.includes('aktuelle Version'));
    assert.ok(await page.locator('#updateGet').isHidden());
    await page.locator('#updateAuto').uncheck();
    await page.evaluate(()=>localStorage.removeItem('voxelstrike.release.voxel-strike.html'));
    await page.reload();
    await link.tap();
    assert.equal(requests.length,3);
    await page.locator('#updateCheck').tap();
    await page.waitForFunction(()=>!UI.updateCheck.disabled);
    assert.equal(requests.length,4);
    await page.locator('#updateAuto').check();
    await page.reload();await link.waitFor();
    assert.equal(requests.length,4);
    assert.deepEqual(errors,[]);
    console.log('OK  Netzwerkfehler, kein Downgrade, manuelle Prüfung, Opt-out und Cache');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
