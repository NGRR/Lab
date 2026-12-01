const { chromium } = require('playwright-core');
const jsQR = require('jsqr');
const sharp = require('sharp');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

(async()=>{
const base=process.cwd();
const server=http.createServer((req,res)=>{
  try{
    const pathURL=new URL(req.url,'http://127.0.0.1');
    const rel=decodeURIComponent(pathURL.pathname).replace(/^\/Lab\//,'');
    let file=path.resolve(base,rel);
    if(!file.startsWith(base+path.sep)&&file!==base){res.writeHead(403);res.end();return}
    if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
    const type=file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(400);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const baseURL='http://127.0.0.1:'+server.address().port+'/Lab/qr/';
const browser = await chromium.launch({
  headless:true,
  executablePath:'/usr/bin/google-chrome',
  args:['--no-sandbox','--disable-dev-shm-usage']
});
try {
  const page = await browser.newPage({viewport:{width:1280,height:1080},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const url=baseURL;
  await page.goto(url,{waitUntil:'networkidle',timeout:30000});
  await page.waitForTimeout(800);
  console.log('Initial status',await page.locator('#message').textContent());
  console.log('Fatal',await page.locator('#fatal').textContent());
  console.log('Page errors',errors);
  await page.locator('#qr-preview svg').waitFor({timeout:12000});
  assert.equal(await page.locator('#total-count').textContent(),'01');
  const expected=baseURL+'01/';
  assert.equal((await page.locator('#encoded-url').textContent()).trim(),expected);
  for(const preset of ['editorial','tinta','ocre','celeste','carbon','bicolor']){
    await page.locator('[data-preset="'+preset+'"]').click();
    await page.waitForTimeout(350);
    await page.locator('#qr-preview svg').waitFor();
    const svgText = await page.locator('#qr-preview svg').evaluate(el=>el.outerHTML);
    const image = await sharp(Buffer.from(svgText)).png().toBuffer();
    const raw = await sharp(image).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    console.log('Image',preset,raw.info.width,raw.info.height,'SVG',svgText.slice(0,180));
    const decoded=jsQR(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height);
    assert.equal(decoded?.data,expected, 'QR did not scan: '+preset);
    console.log('Decoded',preset,decoded.data);
    const viewportSvg=await page.locator('#qr-preview svg').evaluate(el=>({
      viewBox:el.getAttribute('viewBox'),
      clientWidth:el.getBoundingClientRect().width,
      clientHeight:el.getBoundingClientRect().height
    }));
    assert.equal(viewportSvg.viewBox,'0 0 960 960','SVG responsive viewBox missing: '+preset);
    assert.ok(Math.abs(viewportSvg.clientWidth-viewportSvg.clientHeight)<1,'SVG aspect ratio changed: '+preset);
    const rendered=await page.locator('#qr-preview').screenshot();
    const renderedRaw=await sharp(rendered).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const renderedDecoded=jsQR(new Uint8ClampedArray(renderedRaw.data),renderedRaw.info.width,renderedRaw.info.height);
    assert.equal(renderedDecoded?.data,expected,'Visible QR was clipped or unreadable: '+preset);
    console.log('Decoded visible QR',preset,renderedDecoded.data);
  }
  await page.setViewportSize({width:390,height:844});
  for(const preset of ['editorial','ocre','celeste']){
    await page.locator('[data-preset="'+preset+'"]').click();
    await page.waitForTimeout(400);
    const screenshot=await page.locator('#qr-preview').screenshot();
    const rawMobile=await sharp(screenshot).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const decodedMobile=jsQR(new Uint8ClampedArray(rawMobile.data),rawMobile.info.width,rawMobile.info.height);
    assert.equal(decodedMobile?.data,expected,'Visible QR unreadable on mobile: '+preset);
    console.log('Decoded mobile QR',preset,decodedMobile.data);
  }
  await page.locator('[data-preset="bicolor"]').click();
  await page.waitForTimeout(350);
  // Test Illustrator-friendly vector export for all six presets, including gradient.
  for(const preset of ['editorial','tinta','ocre','celeste','carbon','bicolor']){
    await page.locator('[data-preset="'+preset+'"]').click();
    await page.waitForTimeout(300);
    const d=page.waitForEvent('download');
    await page.locator('#download-svg').click();
    const file=await d;
    const markup=fs.readFileSync(await file.path(),'utf8');
    assert.ok(!/clipPath|clip-path=|<mask\b/.test(markup),'SVG export has clip mask '+preset);
    const raster=await sharp(Buffer.from(markup)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const read=jsQR(new Uint8ClampedArray(raster.data),raster.info.width,raster.info.height);
    assert.equal(read?.data,expected,'Illustrator SVG unreadable '+preset);
  }
  for (const ext of ['svg','png']) {
    const exportEvent=page.waitForEvent('download');
    await page.locator('#download-'+ext).click();
    const exported=await exportEvent;
    assert.match(exported.suggestedFilename(),new RegExp('lab-qr-01-dinamico\\.'+ext+'$'));
    const bytes=require('node:fs').readFileSync(await exported.path());
    if(ext==='svg'){
      const markup=bytes.toString('utf8');
      assert.ok(!/clipPath|clip-path=|<mask\b/.test(markup),'SVG export still has clipping masks');
      assert.ok(markup.includes('viewBox='),'SVG missing viewBox');
    }
    const raw=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const scanned=jsQR(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height);
    assert.equal(scanned?.data,expected,'QR download did not scan: '+ext);
    console.log('Decoded downloaded',ext,scanned.data);
  }
  assert.equal(await page.locator('#qr-mode-dynamic').isChecked(),true);
  await page.locator('#qr-mode-direct').check();
  await page.waitForTimeout(350);
  assert.equal((await page.locator('#encoded-url').textContent()).trim(),'https://otrapersona-cl.github.io/escucha/');
  const directSvg=await page.locator('#qr-preview svg').evaluate(el=>el.outerHTML);
  const directRaw=await sharp(Buffer.from(directSvg)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(jsQR(new Uint8ClampedArray(directRaw.data),directRaw.info.width,directRaw.info.height)?.data,'https://otrapersona-cl.github.io/escucha/');
  await page.locator('#qr-mode-dynamic').check();
  await page.waitForTimeout(350);
  const backupEvent=page.waitForEvent('download');
  await page.locator('#download-backup').click();
  const backupFile=await backupEvent;
  assert.equal(backupFile.suggestedFilename(),'lab-qr-01-respaldo.zip');
  const JSZip=require('/tmp/qr-qa/node_modules/jszip');
  const backup=await JSZip.loadAsync(fs.readFileSync(await backupFile.path()));
  for(const name of ['qr-01/directo.svg','qr-01/directo.png','qr-01/dinamico.svg','qr-01/dinamico.png','qr-01/info.txt','qr-01/manifest.json'])
    assert.ok(backup.file(name),'Backup missing '+name);
  for(const name of ['qr-01/directo.svg','qr-01/dinamico.svg']){
    const source=await backup.file(name).async('string');
    assert.ok(!/clipPath|clip-path=|<mask\b/.test(source),'Archive SVG clipping: '+name);
    const image=await sharp(Buffer.from(source)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const scanned=jsQR(new Uint8ClampedArray(image.data),image.info.width,image.info.height);
    assert.equal(scanned?.data,name.includes('directo')?'https://otrapersona-cl.github.io/escucha/':expected);
  }
  await page.locator('#add').click();
  assert.equal((await page.locator('#qr-id').textContent()).trim(),'02');
  await page.locator('#qr-label').fill('Producto experimental');
  await page.locator('#qr-url').fill('https://example.org/disco/02');
  await page.locator('#qr-url').press('Tab');
  await page.locator('#qr-active').check();
  assert.match(await page.locator('#draft-state').textContent(),/BORRADOR LOCAL/);
  assert.equal((await page.locator('#encoded-url').textContent()).trim(),baseURL+'r/?id=02');
  const downloadEvent = page.waitForEvent('download');
  await page.locator('#download-json').click();
  const download = await downloadEvent;
  const rawJSON = JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
  assert.equal(rawJSON.destinations['02'].url,'https://example.org/disco/02');
  assert.equal(rawJSON.destinations['01'].url,'https://otrapersona-cl.github.io/escucha/');
  assert.equal(rawJSON.destinations['02'].active,true);
  assert.equal(rawJSON.destinations['01'].mode,'dynamic');
  assert.equal(rawJSON.destinations['01'].backupBoth,true);
  assert.equal(rawJSON.destinations['01'].style.preset,'bicolor');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Multi-code draft, QR scan, and JSON export verified.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exit(1)});
