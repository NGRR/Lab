(() => {
'use strict';

const GITHUB_EDITOR = 'https://github.com/NGRR/Lab/edit/main/qr/destinos.json';
const STORAGE_KEY = 'ngrr-lab-qr-studio-v2';
const QR_MODELS = ['dynamic','direct'];
const ROOT = new URL('./', location.href);
const $ = (id) => document.getElementById(id);
const ALLOWED_DOTS = ['square','dots','rounded','extra-rounded','classy','classy-rounded'];
const ALLOWED_EYES = ['square','dot','rounded','extra-rounded','classy'];
const ALLOWED_PUPILS = ['square','dot','rounded'];
const DEFAULT_STYLE = {
  preset: 'editorial', dots: 'square', eyes: 'square', pupils: 'square',
  foreground: '#171717', finder: '#171717', background: '#fffaf1',
  gradient: false, gradientEnd: '#235965'
};
const PRESETS = {
  editorial: {...DEFAULT_STYLE},
  tinta: {...DEFAULT_STYLE, preset:'tinta', background:'#ffffff'},
  ocre: {...DEFAULT_STYLE, preset:'ocre', dots:'rounded', eyes:'extra-rounded', pupils:'dot', background:'#F28E3B'},
  celeste: {...DEFAULT_STYLE, preset:'celeste', dots:'rounded', eyes:'extra-rounded', pupils:'rounded', foreground:'#13282c', finder:'#13282c', background:'#8fd0dd'},
  carbon: {...DEFAULT_STYLE, preset:'carbon', dots:'classy', eyes:'square', foreground:'#171717', finder:'#171717', background:'#ece9e2'},
  bicolor: {...DEFAULT_STYLE, preset:'bicolor', dots:'classy-rounded', eyes:'extra-rounded', pupils:'rounded', gradient:true, gradientEnd:'#235965'}
};
const COLOR_FIELDS = ['foreground','finder','background','gradientEnd'];
const LABELS = {editorial:'Editorial',tinta:'Monocromo',ocre:'Ocre',celeste:'Celeste',carbon:'Grafito',bicolor:'Dos tintas'};

let published = null;
let draft = null;
let selected = '01';
let qr = null;
let renderTimer = null;

function color(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}
function asStyle(input) {
  const s = input && typeof input === 'object' ? input : {};
  return {
    preset: typeof s.preset === 'string' && (s.preset in LABELS || s.preset === 'personalizado') ? s.preset : DEFAULT_STYLE.preset,
    dots: ALLOWED_DOTS.includes(s.dots) ? s.dots : DEFAULT_STYLE.dots,
    eyes: ALLOWED_EYES.includes(s.eyes) ? s.eyes : DEFAULT_STYLE.eyes,
    pupils: ALLOWED_PUPILS.includes(s.pupils) ? s.pupils : DEFAULT_STYLE.pupils,
    foreground: color(s.foreground, DEFAULT_STYLE.foreground),
    finder: color(s.finder, DEFAULT_STYLE.finder),
    background: color(s.background, DEFAULT_STYLE.background),
    gradient: s.gradient === true,
    gradientEnd: color(s.gradientEnd, DEFAULT_STYLE.gradientEnd)
  };
}
function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !raw.destinations || typeof raw.destinations !== 'object') {
    throw Error('El JSON debe contener destinations.');
  }
  const rows = Object.entries(raw.destinations);
  if (rows.length === 0 || rows.length > 300) throw Error('Cantidad de códigos fuera del límite (1–300).');
  const destinations = {};
  for (const [id, entry] of rows) {
    if (!/^[0-9]{2,4}$/.test(id) || !entry || typeof entry !== 'object') throw Error('Identificador inválido: ' + id);
    const label = String(entry.label || ('QR ' + id)).trim().slice(0,100);
    const url = String(entry.url || '').trim();
    if (url && !validURL(url)) throw Error('Destino inválido en QR ' + id + '. Solo HTTPS.');
    if (entry.active && !url) throw Error('QR ' + id + ' está activo y no tiene URL.');
    destinations[id] = {
      label: label || ('QR ' + id),
      url,
      active: entry.active !== false,
      mode: QR_MODELS.includes(entry.mode) ? entry.mode : 'dynamic',
      backupBoth: entry.backupBoth !== false,
      style: asStyle(entry.style)
    };
  }
  return {version:2,destinations};
}
function validURL(input) {
  try {
    const u = new URL(input);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password;
  } catch { return false; }
}
function getDynamicURL(id) {
  if (id === '01') return new URL('01/', ROOT).href;
  return new URL('r/?id=' + encodeURIComponent(id), ROOT).href;
}
function getURL(id, mode) {
  const item = draft?.destinations?.[id];
  const choice = mode || item?.mode || 'dynamic';
  return choice === 'direct' ? (item?.url || '') : getDynamicURL(id);
}
function record() { return draft.destinations[selected]; }
function setMessage(text, kind='info') {
  $('message').textContent = text;
  $('message').dataset.kind = kind;
}
function changed() {
  return !published || JSON.stringify(draft) !== JSON.stringify(published);
}
function store() {
  try {
    if (changed()) localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    else localStorage.removeItem(STORAGE_KEY);
  } catch { setMessage('No se pudo guardar el borrador local en este navegador. Exporta el JSON.', 'warning'); }
  updateStatus();
}
function updateStatus() {
  const dirty = changed();
  $('draft-state').textContent = dirty ? 'BORRADOR LOCAL · NO PUBLICADO' : 'CONFIGURACIÓN PUBLICADA';
  $('draft-state').dataset.dirty = String(dirty);
  $('publish-note').textContent = dirty
    ? 'Los cambios aún no están activos en los QR públicos. Descarga el JSON y publícalo en GitHub.'
    : 'Estás viendo la configuración publicada. Puedes probar el destino y exportar el QR.';
}
function appendText(parent, tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}
function renderList() {
  const list = $('qr-list');
  list.replaceChildren();
  const ids = Object.keys(draft.destinations).sort((a,b)=>Number(a)-Number(b));
  for (const id of ids) {
    const item = draft.destinations[id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'entry';
    button.dataset.selected = String(id === selected);
    button.setAttribute('aria-current', id === selected ? 'true' : 'false');
    const swatch = document.createElement('span');
    swatch.className = 'entry-swatch';
    const style=asStyle(item.style);
    swatch.style.background = style.background;
    swatch.style.color = style.foreground;
    const mini = appendText(swatch, 'span', '▦', 'entry-mini');
    mini.setAttribute('aria-hidden','true');
    const body = document.createElement('span');
    body.className = 'entry-body';
    appendText(body, 'span', id + ' / ' + item.label, 'entry-title');
    const publishedRecord = !!published?.destinations?.[id];
    appendText(body, 'span', (item.mode==='direct' ? 'Directo' : 'Dinámico') + ' · ' + (item.active ? 'Activo' : 'Inactivo') + (publishedRecord ? ' · Publicado' : ' · Borrador'), 'entry-sub');
    button.append(swatch, body);
    button.addEventListener('click', () => select(id));
    list.append(button);
  }
  $('total-count').textContent = String(ids.length).padStart(2,'0');
}
function select(id) {
  if (!draft.destinations[id]) return;
  selected = id;
  const item=record(),style=asStyle(item.style);
  $('qr-id').textContent=id;
  $('qr-label').value=item.label;
  $('qr-url').value=item.url;
  $('qr-active').checked=item.active;
  $('qr-mode-direct').checked=item.mode==='direct';
  $('qr-mode-dynamic').checked=item.mode!=='direct';
  $('backup-both').checked=item.backupBoth!==false;
  $('encoded-url').textContent=getURL(id);
  $('test-link').href=getURL(id)||'#';
  $('mode-description').textContent=item.mode==='direct'
    ? 'El QR contiene la URL final. Si cambia la dirección tendrás que imprimir un QR nuevo.'
    : 'El QR abre LAB / QR y consulta el destino vigente. Depende de la continuidad de la URL de LAB.';
  $('backup-hint').textContent=item.backupBoth!==false
    ? 'Se archivarán ambas variantes (directo y dinámico) al publicar el JSON.'
    : 'Solo se archivará la variante seleccionada al publicar el JSON.';
  $('delete').disabled=!!published?.destinations?.[id];
  $('delete').title=$('delete').disabled?'Los QR publicados no se pueden eliminar desde este panel.':'Eliminar borrador';
  $('legacy-note').hidden=id!=='01';
  syncStyleControls(style);
  renderList();
  schedulePreview();
}
function syncStyleControls(s) {
  for (const key of ['dots','eyes','pupils']) $(key).value=s[key];
  for (const key of COLOR_FIELDS) $(key).value=s[key];
  $('gradient').checked=s.gradient;
  $('gradientEnd').disabled=!s.gradient;
  $('preset-name').textContent=LABELS[s.preset]||'Personalizado';
  for (const button of $('presets').querySelectorAll('[data-preset]')) {
    button.dataset.selected=String(button.dataset.preset===s.preset);
    button.setAttribute('aria-pressed', String(button.dataset.preset===s.preset));
  }
}
function setField(key,value) {
  const item=record();
  if (key==='label') item.label=String(value).slice(0,100);
  else if(key==='url') item.url=String(value).trim();
  else if(key==='active') item.active=!!value;
  else if(key==='mode') item.mode=QR_MODELS.includes(value)?value:'dynamic';
  else if(key==='backupBoth') item.backupBoth=!!value;
  else {
    item.style=asStyle(item.style);
    if(key in item.style) item.style[key]=value;
    item.style.preset='personalizado';
  }
  store();
  renderList();
  if(key==='active'||key==='label'||key==='url'||key==='mode'||key==='backupBoth'){
    checkEntry();
    $('mode-description').textContent=item.mode==='direct'
      ? 'El QR contiene la URL final. Si cambia la dirección tendrás que imprimir un QR nuevo.'
      : 'El QR abre LAB / QR y consulta el destino vigente. Depende de la continuidad de la URL de LAB.';
    $('backup-hint').textContent=item.backupBoth
      ? 'Se archivarán ambas variantes (directo y dinámico) al publicar el JSON.'
      : 'Solo se archivará la variante seleccionada al publicar el JSON.';
  } else syncStyleControls(asStyle(item.style));
  if(!['label','active','backupBoth'].includes(key)){
    $('encoded-url').textContent=getURL(selected)||'Configura una URL HTTPS';
    $('test-link').href=getURL(selected)||'#';
    schedulePreview();
  }
}
function checkEntry() {
  const item=record();
  let text='',problem=false;
  if (!item.label.trim()) {text='Escribe un nombre para este código.';problem=true;}
  else if (!validURL(item.url)) {text='El destino debe ser una URL HTTPS válida antes de publicar.';problem=true;}
  else if(!item.active) text='Código desactivado: si ya fue impreso, no llevará a su destino.';
  $('entry-warning').textContent=text;
  $('entry-warning').hidden=!text;
  $('entry-warning').dataset.error=String(problem);
  return !problem;
}
function create() {
  let id=null;
  for(let i=1;i<=9999;i++){
    const candidate=String(i).padStart(2,'0');
    if(!draft.destinations[candidate]){id=candidate;break}
  }
  if(!id){setMessage('No quedan identificadores disponibles.', 'error');return}
  draft.destinations[id]={label:'Nuevo producto '+id,url:'',active:false,mode:'dynamic',backupBoth:true,style:{...DEFAULT_STYLE}};
  store();select(id);
  setMessage('QR '+id+' creado como borrador. Completa su destino y publícalo antes de imprimir.', 'info');
  $('qr-label').focus();$('qr-label').select();
}
function duplicate() {
  const source=record(), old=selected;
  create();
  const id=selected;
  draft.destinations[id]={...structuredClone(source),label:source.label+' / copia',active:false};
  store();select(id);setMessage('Se duplicó el diseño de '+old+' en el nuevo QR '+id+'.', 'info');
}
function remove() {
  if(published?.destinations?.[selected])return;
  const id=selected;
  if(!confirm('Eliminar el borrador QR '+id+' de este navegador?'))return;
  delete draft.destinations[id];
  const next=Object.keys(draft.destinations).sort((a,b)=>Number(a)-Number(b))[0];
  if(!next){draft.destinations[id]={label:'QR '+id,url:'',active:false,mode:'dynamic',backupBoth:true,style:{...DEFAULT_STYLE}};setMessage('Debe permanecer al menos un código.', 'warning');return}
  store();select(next);
  setMessage('Borrador QR '+id+' eliminado.', 'info');
}
function toRGB(hex) {
  const s=hex.replace('#','');
  const a=[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255);
  return a.map(x=>x<=0.04045 ? x/12.92 : Math.pow((x+0.055)/1.055,2.4));
}
function luminance(hex){const [r,g,b]=toRGB(hex);return .2126*r+.7152*g+.0722*b}
function contrast(a,b){const l=luminance(a),r=luminance(b);return (Math.max(l,r)+.05)/(Math.min(l,r)+.05)}
function contrastStatus(style) {
  const colors=[style.foreground,style.finder];
  if(style.gradient)colors.push(style.gradientEnd);
  const min=Math.min(...colors.map(c=>contrast(c,style.background)));
  const warning=min<4.5;
  $('contrast-score').textContent=min.toFixed(1)+':1';
  $('contrast-score').dataset.low=String(warning);
  $('contrast-warning').hidden=!warning;
  $('download-svg').disabled=warning;
  $('download-png').disabled=warning;
}
function qrOptions(item,id,mode) {
  const st=asStyle(item.style);
  const dotsOptions={type:st.dots};
  if(st.gradient)dotsOptions.gradient={
    type:'linear',rotation:0.3,
    colorStops:[{offset:0,color:st.foreground},{offset:1,color:st.gradientEnd}]
  };
  else dotsOptions.color=st.foreground;
  return {
    width:960,height:960,type:'svg',data:getURL(id,mode),
    margin:96,qrOptions:{typeNumber:0,errorCorrectionLevel:'H',mode:'Byte'},
    dotsOptions,cornersSquareOptions:{type:st.eyes,color:st.finder},
    cornersDotOptions:{type:st.pupils,color:st.finder},
    backgroundOptions:{color:st.background}
  };
}
function schedulePreview() {
  clearTimeout(renderTimer);
  renderTimer=setTimeout(renderPreview,90);
}
function renderPreview() {
  const item=record();
  checkEntry();
  const style=asStyle(item.style);
  contrastStatus(style);
  $('preview-title').textContent=item.label || ('QR '+selected);
  $('preview-id').textContent='QR / '+selected;
  const payload=getURL(selected);
  $('encoded-url').textContent=payload||'Ingresa una URL HTTPS';
  const preview=$('qr-preview');
  preview.replaceChildren();
  if(typeof window.QRCodeStyling!=='function'){
    appendText(preview,'p','Error: motor QR no disponible. Comprueba la conexión o la biblioteca local.','preview-error');
    qr=null;
    $('download-svg').disabled=true;$('download-png').disabled=true;
    setMessage('No se cargó la biblioteca de generación QR.', 'error');
    return;
  }
  try{
    if(!payload||(item.mode==='direct'&&!validURL(payload)))throw Error('Configura una URL HTTPS para generar el QR directo.');
    qr=new window.QRCodeStyling(qrOptions(item,selected));
    qr.append(preview);
    // qr-code-styling sets pixel width/height, but no viewBox. When CSS
    // scales the SVG viewport, the 960-unit drawing otherwise gets clipped.
    const svg = preview.querySelector('svg');
    if (svg && !svg.hasAttribute('viewBox')) {
      const width = Number(svg.getAttribute('width')) || 960;
      const height = Number(svg.getAttribute('height')) || 960;
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    }
    $('print-note').textContent='QR real · corrección H · margen de seguridad de 4 módulos o más · SVG/PNG';
  }catch(error){
    qr=null;
    $('download-svg').disabled=true;$('download-png').disabled=true;
    appendText(preview,'p','No se pudo generar el código: '+error.message,'preview-error');
  }
}
function applyPreset(name) {
  if(!PRESETS[name])return;
  record().style={...PRESETS[name]};
  store();syncStyleControls(record().style);schedulePreview();
}
function exportDocument(){
  const doc=normalize(draft);
  if(Object.entries(doc.destinations).some(([id,o])=>o.active&&!validURL(o.url)))throw Error('Hay códigos activos sin URL HTTPS.');
  return doc;
}
function saveBlob(blob,name){
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function downloadJSON(){
  try {
    const contents=JSON.stringify(exportDocument(),null,2)+'\n';
    saveBlob(new Blob([contents],{type:'application/json;charset=utf-8'}),'destinos.json');
    setMessage('Configuración exportada. Todavía debes publicarla en GitHub.', 'info');
  }catch(error){setMessage(error.message,'error')}
}
async function downloadQR(extension){
  if(!qr)return;
  if($('contrast-score').dataset.low==='true'){setMessage('Aumenta el contraste antes de exportar.','error');return}
  const name='lab-qr-'+selected+'-'+(record().mode==='direct'?'directo':'dinamico');
  try {
    if(extension==='svg'){
      const raw=await qr.getRawData('svg');
      if(!raw)throw Error('Sin archivo SVG');
      const clean=window.LabQRSvgCompat.flatten(await raw.text());
      saveBlob(new Blob([clean],{type:'image/svg+xml;charset=utf-8'}),name+'.svg');
    } else {
      await qr.download({name,extension});
    }
    setMessage('Descargado '+name+'.'+extension+'. Comprueba la lectura antes de imprimir.', 'info');
  }catch(error){setMessage('Error al exportar: '+error.message,'error')}
}

async function downloadBackup(){
  const item=structuredClone(record());
  const id=selected;
  if(typeof window.JSZip!=='function'){
    setMessage('No se cargó el motor ZIP. Revisa la biblioteca local.', 'error');return;
  }
  if($('contrast-score').dataset.low==='true'){
    setMessage('Corrige el contraste antes de respaldar.', 'error');return;
  }
  const modes=item.backupBoth?['direct','dynamic']:[item.mode];
  if(modes.includes('direct')&&!validURL(item.url)){
    setMessage('No es posible generar el QR directo sin URL HTTPS.', 'error');return;
  }
  const button=$('download-backup');button.disabled=true;
  try{
    const zip=new window.JSZip(),directory=zip.folder('qr-'+id);
    const metadata={
      schema:'lab-qr-backup-v1',id,label:item.label,selectedMode:item.mode,
      backupBoth:item.backupBoth,createdAt:new Date().toISOString(),
      urls:{direct:item.url,dynamic:getDynamicURL(id)},
      style:asStyle(item.style),
      engine:'qr-code-styling 1.5.0',canvasPx:960,marginPx:96,
      errorCorrection:'H', qrEncoding:'byte',generator:'NGRR/Lab/qr',
      warning:'Un código directo ya impreso no se puede actualizar remotamente. La variante dinámica depende de la URL de LAB.'
    };
    for(const mode of modes){
      const instance=new window.QRCodeStyling(qrOptions(item,id,mode));
      const name=mode==='direct'?'directo':'dinamico';
      const svg=await instance.getRawData('svg');
      const png=await instance.getRawData('png');
      if(!svg||!png)throw Error('No se obtuvieron los archivos del modo '+name);
      const svgText=await svg.text();
      const adjusted=window.LabQRSvgCompat.flatten(svgText);
      directory.file(name+'.svg',adjusted);
      directory.file(name+'.png',await png.arrayBuffer());
    }
    directory.file('manifest.json',JSON.stringify(metadata,null,2)+'\n');
    directory.file('info.txt',[
      'LAB / QR - FICHA TECNICA',
      'Identificador: '+id,
      'Producto: '+item.label,
      'Fecha de respaldo (UTC): '+metadata.createdAt,
      'Modo seleccionado: '+(item.mode==='direct'?'DIRECTO':'DINAMICO'),
      'Respaldo de ambos: '+(item.backupBoth?'SI':'NO'),
      'URL directa: '+item.url,
      'URL dinamica: '+getDynamicURL(id),
      'Formatos: SVG, PNG',
      'Tamaño PNG: 960 x 960 px',
      'Margen: 96 px',
      'Correccion de errores: H',
      'Forma modulos: '+item.style.dots,
      'Forma marcos: '+item.style.eyes,
      'Forma centros: '+item.style.pupils,
      'Tinta: '+item.style.foreground,
      'Esquinas: '+item.style.finder,
      'Fondo: '+item.style.background,
      'Degradado: '+(item.style.gradient?'SI a '+item.style.gradientEnd:'NO'),
      'Motor: qr-code-styling 1.5.0',
      'ADVERTENCIA: El QR directo es inmutable una vez impreso. La version dinamica requiere que LAB siga accesible.',
      ''
    ].join('\n'));
    const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
    saveBlob(blob,'lab-qr-'+id+'-respaldo.zip');
    setMessage('Respaldo descargado. Para conservarlo en GitHub publica destinos.json.', 'info');
  }catch(e){setMessage('No se pudo crear el respaldo: '+e.message,'error')}
  finally{button.disabled=false}
}

async function importJSON(file){
  if(!file)return;
  try{
    const text=await file.text();
    const obj=normalize(JSON.parse(text));
    if(!confirm('Importar este JSON sustituirá el borrador local actual. ¿Continuar?'))return;
    draft=obj; selected=Object.keys(draft.destinations).sort()[0];
    store();select(selected);
    setMessage('Archivo importado como borrador local. Falta publicarlo en GitHub.', 'info');
  }catch(error){setMessage('No se pudo importar: '+error.message,'error')}
}
function resetDraft(){
  if(!confirm('¿Descartar los cambios locales y recuperar la configuración publicada?'))return;
  draft=structuredClone(published);
  store();selected=Object.keys(draft.destinations).sort()[0];
  select(selected);setMessage('Borrador local restablecido.', 'info');
}
function bind(){
  $('add').addEventListener('click',create);
  $('duplicate').addEventListener('click',duplicate);
  $('delete').addEventListener('click',remove);
  $('qr-label').addEventListener('input',e=>setField('label',e.target.value));
  $('qr-url').addEventListener('change',e=>setField('url',e.target.value));
  $('qr-active').addEventListener('change',e=>setField('active',e.target.checked));
  for(const mode of QR_MODELS){
    $('qr-mode-'+mode).addEventListener('change',e=>{if(e.target.checked)setField('mode',mode)});
  }
  $('backup-both').addEventListener('change',e=>setField('backupBoth',e.target.checked));
  for(const key of ['dots','eyes','pupils'])
    $(key).addEventListener('change',e=>setField(key,e.target.value));
  for(const key of COLOR_FIELDS)
    $(key).addEventListener('input',e=>setField(key,e.target.value));
  $('gradient').addEventListener('change',e=>setField('gradient',e.target.checked));
  $('presets').addEventListener('click',e=>{
    const preset=e.target.closest('[data-preset]')?.dataset.preset;
    if(preset)applyPreset(preset);
  });
  $('download-svg').addEventListener('click',()=>downloadQR('svg'));
  $('download-png').addEventListener('click',()=>downloadQR('png'));
  $('download-backup').addEventListener('click',downloadBackup);
  $('download-json').addEventListener('click',downloadJSON);
  $('import-json').addEventListener('change',e=>{importJSON(e.target.files?.[0]);e.target.value=''});
  $('reset-draft').addEventListener('click',resetDraft);
  $('github-edit').href=GITHUB_EDITOR;
  $('copy-entry').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(getURL(selected));setMessage('URL del QR copiada.', 'info')}
    catch{setMessage(getURL(selected), 'info')}
  });
  $('copy-json').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(JSON.stringify(exportDocument(),null,2)+'\n');setMessage('JSON copiado. Pégalo en el editor de GitHub y confirma el commit.', 'info')}
    catch(e){setMessage('No se pudo copiar: '+e.message,'error')}
  });
}
async function init(){
  bind();
  try{
    const response=await fetch('./destinos.json?v='+Date.now(),{cache:'no-store'});
    if(!response.ok)throw Error('HTTP '+response.status);
    published=normalize(await response.json());
    let cached=null;
    try{const raw=localStorage.getItem(STORAGE_KEY);if(raw)cached=normalize(JSON.parse(raw))}catch{localStorage.removeItem(STORAGE_KEY)}
    draft=cached||structuredClone(published);
    selected=draft.destinations['01']?'01':Object.keys(draft.destinations).sort()[0];
    updateStatus();select(selected);
  }catch(error){
    $('app').hidden=true;
    $('fatal').hidden=false;
    $('fatal').textContent='No se pudo consultar destinos.json: '+error.message;
  }
}
init();
})();
