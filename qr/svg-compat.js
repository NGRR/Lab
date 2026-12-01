(function(global){
'use strict';
const SVG_NS='http://www.w3.org/2000/svg';
function flatten(source){
  if(typeof source!=='string'||!source.includes('<svg'))throw Error('SVG no válido');
  const doc=new DOMParser().parseFromString(source,'image/svg+xml');
  if(doc.querySelector('parsererror'))throw Error('SVG mal formado');
  const svg=doc.documentElement;
  if(svg.localName!=='svg')throw Error('El documento no es SVG');
  if(!svg.getAttribute('viewBox'))svg.setAttribute('viewBox','0 0 '+(svg.getAttribute('width')||'960')+' '+(svg.getAttribute('height')||'960'));
  if(!svg.getAttribute('xmlns'))svg.setAttribute('xmlns',SVG_NS);
  const clipMap=new Map(Array.from(svg.querySelectorAll('clipPath')).map(node=>[node.id,node]));
  const paints=Array.from(svg.querySelectorAll('[clip-path]'));
  for(const painted of paints){
    const value=painted.getAttribute('clip-path')||'';
    const match=value.match(/^url\(['"]?#([^)'"]+)['"]?\)$/);
    if(!match)throw Error('Máscara de recorte no reconocida');
    const clip=clipMap.get(match[1]);
    if(!clip){
      // qr-code-styling 1.5.0 references a background mask that is not declared.
      if(match[1]!=='clip-path-background-color')throw Error('Máscara SVG desconocida: '+match[1]);
      painted.removeAttribute('clip-path');
      continue;
    }
    if(clip.getAttribute('clipPathUnits')==='objectBoundingBox')throw Error('No se puede convertir una máscara de unidades relativas');
    if(painted.localName!=='rect')throw Error('Solo se admiten recortes de rectángulos QR');
    const fill=painted.getAttribute('fill')||'#000000';
    const group=doc.createElementNS(SVG_NS,'g');
    group.setAttribute('data-qr-region',match[1]);
    for(const child of Array.from(clip.children)){
      if(!['rect','path','circle','ellipse','polygon'].includes(child.localName))throw Error('Forma QR no admitida: '+child.localName);
      const shape=child.cloneNode(true);
      shape.removeAttribute('clip-path');
      if(shape.hasAttribute('clip-rule')){
        shape.setAttribute('fill-rule',shape.getAttribute('clip-rule'));
        shape.removeAttribute('clip-rule');
      }
      shape.setAttribute('fill',fill);
      shape.setAttribute('stroke','none');
      group.appendChild(shape);
    }
    if(!group.children.length)throw Error('Recorte QR vacío');
    painted.replaceWith(group);
  }
  for(const clip of clipMap.values())clip.remove();
  for(const defs of Array.from(svg.querySelectorAll('defs')))if(!defs.children.length)defs.remove();
  if(svg.querySelector('[clip-path],clipPath,mask'))throw Error('El SVG aún tiene máscaras');
  return new XMLSerializer().serializeToString(svg);
}
global.LabQRSvgCompat=Object.freeze({flatten});
})(window);
