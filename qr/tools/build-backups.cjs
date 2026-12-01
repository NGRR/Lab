'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),sharp=require('sharp'),jsQR=require('jsqr');
const root=path.resolve(__dirname,'..'),outRoot=path.join(root,'backups');
const source='https://ngrr.github.io/Lab/qr/';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const isHTTPS=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
const dynamic=id=>id==='01'?source+'01/':source+'r/?id='+id;
function options(e,data){
  const d=e.style||{},dots={type:d.dots||'square'};
  if(d.gradient===true)dots.gradient={type:'linear',rotation:.3,colorStops:[{offset:0,color:d.foreground||'#171717'},{offset:1,color:d.gradientEnd||'#235965'}]};
  else dots.color=d.foreground||'#171717';
  return {width:960,height:960,type:'svg',data,margin:96,
    qrOptions:{typeNumber:0,errorCorrectionLevel:'H',mode:'Byte'},
    dotsOptions:dots,cornersSquareOptions:{type:d.eyes||'square',color:d.finder||'#171717'},
    cornersDotOptions:{type:d.pupils||'square',color:d.finder||'#171717'},
    backgroundOptions:{color:d.background||'#fffaf1'}
  };
}
async function svgFrom(page,opts){
  return page.evaluate(opts=>{
    const wrap=document.createElement('div');document.body.append(wrap);
    try {
      const qr=new window.QRCodeStyling(opts);qr.append(wrap);
      const svg=wrap.querySelector('svg');
      if(!svg)throw Error('No SVG created');
      svg.setAttribute('viewBox','0 0 960 960');
      svg.setAttribute('preserveAspectRatio','xMidYMid meet');
      return window.LabQRSvgCompat.flatten(svg.outerHTML);
    }finally{wrap.remove()}
  },opts);
}
async function verifiedPNG(svg,expected){
  const png=await sharp(svg).png().toBuffer();
  const a=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(jsQR(new Uint8ClampedArray(a.data),a.info.width,a.info.height)?.data,expected,'QR decoding mismatch');
  return png;
}
async function main(){
  const config=JSON.parse(fs.readFileSync(path.join(root,'destinos.json'),'utf8'));
  const list=Object.entries(config.destinations||{});
  assert.ok(list.length>0&&list.length<=300,'Invalid catalog size');
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage();await page.goto('about:blank');
    await page.addScriptTag({path:path.join(root,'vendor','qr-code-styling-1.5.0.js')});
    await page.addScriptTag({path:path.join(root,'svg-compat.js')});
    assert.equal(await page.evaluate(()=>typeof window.QRCodeStyling),'function');
    for(const [id,e] of list){
      assert.match(id,/^[0-9]{2,4}$/);
      const direct=String(e.url||''),dyn=dynamic(id),mode=e.mode==='direct'?'direct':'dynamic',both=e.backupBoth!==false;
      if(direct&&!isHTTPS(direct))throw Error('Invalid URL '+id);
      if(e.active!==false&&!direct)throw Error('Active code lacks destination '+id);
      const modes=both?['direct','dynamic']:[mode];
      const files=new Map(),fileInfo={};
      for(const kind of modes){
        const url=kind==='direct'?direct:dyn;
        if(!url){fileInfo[kind]={status:'no_direct_url'};continue}
        const svg=Buffer.from(await svgFrom(page,options(e,url)),'utf8');
        const png=await verifiedPNG(svg,url);
        const name=kind==='direct'?'directo':'dinamico';
        files.set(name+'.svg',svg);files.set(name+'.png',png);
        fileInfo[kind]={encodedURL:url,svgSha256:hash(svg),pngSha256:hash(png)};
      }
      const rev=hash(JSON.stringify({id,e,source,renderer:'illustrator-geometry-v1'})).slice(0,16);
      const metadata={
        schema:'lab-qr-backup-v1',id,label:e.label||('QR '+id),
        mode,backupBoth:both,active:e.active!==false,sourceDirect:direct,sourceDynamic:dyn,
        style:e.style||{},technical:{engine:'qr-code-styling 1.5.0',width:960,height:960,marginPx:96,errorCorrection:'H',encoding:'Byte'},
        files:fileInfo,revision:rev,createdAt:new Date().toISOString(),githubCommit:process.env.GITHUB_SHA||'local',
        caveat:'Direct QR cannot be recoded after printing. Dynamic QR depends on the LAB domain.'
      };
      const info=[
        'LAB QR — INFORME TECNICO / RESGUARDO',
        'ID: '+id,'Producto: '+metadata.label,'Fecha UTC: '+metadata.createdAt,
        'Revision: '+rev,'Modo seleccionado: '+mode,'Guardar ambas modalidades: '+(both?'SI':'NO'),
        'Direccion codificada (directo): '+direct,
        'Direccion codificada (dinamico): '+dyn,
        'Tamaño: 960x960 px','Margen: 96 px','Correccion de errores: H',
        'Motor: qr-code-styling 1.5.0',
        'Modulos: '+(e.style?.dots||'square'),'Marcos: '+(e.style?.eyes||'square'),
        'Centros: '+(e.style?.pupils||'square'),
        'Color: '+(e.style?.foreground||'#171717'),'Esquinas: '+(e.style?.finder||'#171717'),
        'Fondo: '+(e.style?.background||'#fffaf1'),'Degradado: '+(e.style?.gradient?'SI':'NO'),
        'Archivos SHA256:'
      ];
      for(const [name,bytes] of files)info.push(' - '+name+': '+hash(bytes));
      info.push('La informacion del QR impreso no se puede modificar.','','');
      files.set('info.txt',Buffer.from(info.join('\n'),'utf8'));
      files.set('manifest.json',Buffer.from(JSON.stringify(metadata,null,2)+'\n','utf8'));
      const dir=path.join(outRoot,id),current=path.join(dir,'current'),version=path.join(dir,'versions',rev);
      fs.mkdirSync(version,{recursive:true});
      fs.rmSync(current,{recursive:true,force:true});fs.mkdirSync(current,{recursive:true});
      for(const [name,bytes] of files){
        fs.writeFileSync(path.join(current,name),bytes);
        const historical=path.join(version,name);
        if(!fs.existsSync(historical))fs.writeFileSync(historical,bytes);
      }
      console.log('BACKUP_OK',id,rev,Array.from(files.keys()).join(','));
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
