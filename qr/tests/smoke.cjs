const { chromium } = require('playwright-core');
const jsQR = require('jsqr');
const sharp = require('sharp');
const assert = require('node:assert/strict');

(async()=>{
const browser = await chromium.launch({
  headless:true,
  executablePath:'/usr/bin/google-chrome',
  args:['--no-sandbox','--disable-dev-shm-usage']
});
try {
  const page = await browser.newPage({viewport:{width:1280,height:1080},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const url='https://ngrr.github.io/Lab/qr/';
  await page.goto(url,{waitUntil:'networkidle',timeout:30000});
  await page.locator('#qr-preview svg').waitFor({timeout:20000});
  assert.equal(await page.locator('#total-count').textContent(),'01');
  const expected='https://ngrr.github.io/Lab/qr/01/';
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
  }
  await page.locator('#add').click();
  assert.equal((await page.locator('#qr-id').textContent()).trim(),'02');
  await page.locator('#qr-label').fill('Producto experimental');
  await page.locator('#qr-url').fill('https://example.org/disco/02');
  await page.locator('#qr-url').press('Tab');
  await page.locator('#qr-active').check();
  assert.match(await page.locator('#draft-state').textContent(),/BORRADOR LOCAL/);
  assert.equal((await page.locator('#encoded-url').textContent()).trim(),'https://ngrr.github.io/Lab/qr/r/?id=02');
  const downloadEvent = page.waitForEvent('download');
  await page.locator('#download-json').click();
  const download = await downloadEvent;
  const rawJSON = JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
  assert.equal(rawJSON.destinations['02'].url,'https://example.org/disco/02');
  assert.equal(rawJSON.destinations['01'].url,'https://otrapersona-cl.github.io/escucha/');
  assert.equal(rawJSON.destinations['02'].active,true);
  assert.equal(rawJSON.destinations['01'].style.preset,'bicolor');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Multi-code draft, QR scan, and JSON export verified.');
}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});
