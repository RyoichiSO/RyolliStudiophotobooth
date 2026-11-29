const $=id=>document.getElementById(id);
const FILTERS={
  Normal:'none',
  'B&W':'grayscale(1) contrast(1.1)',
  Sepia:'sepia(.9) contrast(1.05)',
  Vintage:'sepia(.5) saturate(1.4) contrast(.9) brightness(1.05) hue-rotate(-10deg)',
  Noir:'grayscale(1) contrast(1.6) brightness(.9)',
  Vivid:'saturate(1.8) contrast(1.15)',
  Fade:'contrast(.8) brightness(1.15) saturate(.7)',
  Warm:'sepia(.3) saturate(1.3) hue-rotate(-15deg)',
  Cool:'saturate(1.1) hue-rotate(15deg) brightness(1.05)',
  Dreamy:'blur(1px) brightness(1.15) saturate(1.3)'
};
const PAPERS={Cream:{bg:'#F8F5ED',ink:'#1E130E'},Blue:{bg:'#8EBADC',ink:'#1E130E'},Yellow:{bg:'#F7D88D',ink:'#1E130E'},Dark:{bg:'#1E130E',ink:'#F8F5ED',light:true}};
let paper='Cream';
const logoDark=new Image(),logoLight=new Image();
logoDark.src='logo-dark.png';logoLight.src='logo-light.png';
let filter='Normal', photos=[], tplImg=null, busy=false;
const v=$('v'), strip=$('strip');

/* filters UI */
Object.keys(FILTERS).forEach(n=>{
  const b=document.createElement('button');b.className='chip'+(n===filter?' on':'');b.textContent=n;
  b.onclick=()=>{filter=n;[...$('filters').children].forEach(c=>c.classList.toggle('on',c===b));v.style.filter=FILTERS[n]==='none'?'':FILTERS[n];render();if(photos.length)staleQR()};
  $('filters').appendChild(b);
});

/* camera */
let stream=null, devices=[], facing='user';
const PK='pb-cam';
const getPref=()=>{try{return JSON.parse(localStorage.getItem(PK))||{}}catch(e){return{}}};
let pref=getPref(), firstStart=true;
async function startCam(deviceId){
  if(firstStart){firstStart=false;
    if(pref.res)$('res').value=pref.res;
    if(pref.facing)facing=pref.facing;
    if(deviceId===undefined)deviceId=pref.deviceId;}
  if(stream)stream.getTracks().forEach(t=>t.stop());
  const q=+$('res').value;
  const video={facingMode:facing};
  if(q){video.width={ideal:q*16/9};video.height={ideal:q}}
  if(deviceId)video.deviceId={exact:deviceId};
  try{
    try{stream=await navigator.mediaDevices.getUserMedia({video,audio:false})}
    catch(err){
      if(deviceId&&err.name==='OverconstrainedError'){delete video.deviceId;stream=await navigator.mediaDevices.getUserMedia({video,audio:false})}
      else throw err}
    v.srcObject=stream;$('msg').style.display='none';
    const t=stream.getVideoTracks()[0],s=t.getSettings();
    if(s.facingMode)facing=s.facingMode;
    $('mirror').checked=(pref.deviceId&&pref.deviceId===s.deviceId&&typeof pref.mirror==='boolean')?pref.mirror:facing!=='environment';applyMirror();
    await listCams(s.deviceId);setupZoom(t);
  }catch(e){
    $('msg').style.display='block';
    $('msg').textContent=!window.isSecureContext?'Camera needs https or localhost.':'Camera blocked or not found. Allow access in your browser settings.';
  }
}
async function listCams(cur){
  devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
  $('camSel').innerHTML=devices.map((d,i)=>`<option value="${d.deviceId}">${d.label||'Camera '+(i+1)}</option>`).join('');
  if(cur)$('camSel').value=cur;
  showDefault();
}
function showDefault(){
  const o=[...$('camSel').options].find(x=>x.value===pref.deviceId);
  $('defInfo').textContent=pref.deviceId?'Default: '+(o?o.textContent:'saved camera (not found)'):'No default set';
}
$('setDef').onclick=()=>{
  pref={deviceId:$('camSel').value,facing,res:$('res').value,mirror:$('mirror').checked};
  try{localStorage.setItem(PK,JSON.stringify(pref))}catch(e){}
  showDefault();
};
$('clrDef').onclick=()=>{pref={};try{localStorage.removeItem(PK)}catch(e){}showDefault()};
function setupZoom(t){
  const cap=t.getCapabilities?t.getCapabilities():{};
  if(cap.zoom){const z=$('zoom');z.min=cap.zoom.min;z.max=cap.zoom.max;z.step=cap.zoom.step||.1;z.value=t.getSettings().zoom||cap.zoom.min;$('zoomWrap').style.display='flex'}
  else $('zoomWrap').style.display='none';
}
$('zoom').oninput=e=>{const t=stream&&stream.getVideoTracks()[0];if(t)t.applyConstraints({advanced:[{zoom:+e.target.value}]}).catch(()=>{})};
function applyMirror(){v.classList.toggle('nomirror',!$('mirror').checked)}
$('mirror').onchange=applyMirror;
$('camSel').onchange=e=>startCam(e.target.value);
$('res').onchange=()=>startCam($('camSel').value);
$('flip').onclick=()=>{facing=facing==='user'?'environment':'user';
  const cur=devices.length>1?null:$('camSel').value;startCam(cur)};
startCam();

/* template */
let slots=null, tplMode='alpha';
function components(m,W,H){
  const out=[],stack=new Int32Array(W*H),min=W*H*0.015;
  for(let s=0;s<m.length;s++){
    if(m[s]!==1)continue;
    let sp=0,area=0,x0=W,y0=H,x1=0,y1=0;stack[sp++]=s;m[s]=2;
    while(sp){
      const p=stack[--sp],px=p%W,py=(p-px)/W;area++;
      if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py;
      if(px>0&&m[p-1]===1){m[p-1]=2;stack[sp++]=p-1}
      if(px<W-1&&m[p+1]===1){m[p+1]=2;stack[sp++]=p+1}
      if(py>0&&m[p-W]===1){m[p-W]=2;stack[sp++]=p-W}
      if(py<H-1&&m[p+W]===1){m[p+W]=2;stack[sp++]=p+W}
    }
    const bw=x1-x0+1,bh=y1-y0+1;
    if(area>min&&area/(bw*bh)>0.6)out.push({x:x0,y:y0,w:bw,h:bh});
  }
  return out.sort((a,b)=>Math.abs(a.y-b.y)>a.h/2?a.y-b.y:a.x-b.x);
}
function detect(img){
  const W=img.naturalWidth,H=img.naturalHeight,cv=document.createElement('canvas');
  cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
  let d;try{d=x.getImageData(0,0,W,H).data}catch(e){return null}
  for(const mode of ['alpha','opaque']){
    const m=new Uint8Array(W*H);let cnt=0;
    for(let i=0,p=0;i<d.length;i+=4,p++){
      const hit=mode==='alpha'?d[i+3]<30:(d[i+3]>200&&d[i]>=250&&d[i+1]>=250&&d[i+2]>=250);
      if(hit){m[p]=1;cnt++}
    }
    if(!cnt)continue;
    const boxes=components(m,W,H);
    if(boxes.length)return{slots:boxes,mode};
  }
  return null;
}
function setTemplate(img){
  tplImg=img;const r=img?detect(img):null;
  slots=r?r.slots:null;tplMode=r?r.mode:'alpha';
  const n=slots?slots.length:0;
  if(n){
    if(![...$('shots').options].some(o=>+o.value===n)){const o=document.createElement('option');o.textContent=n;$('shots').appendChild(o)}
    $('shots').value=n;
  }
  $('shots').disabled=!!n;
  $('layoutRow').style.display=n?'none':'flex';
  $('tplInfo').textContent=img?(n?`Found ${n} photo windows in your template, so photos are placed automatically.`:'No photo windows found. Use the layout sliders to line photos up.'):'';
  photos=photos.slice(0,n||+$('shots').value);
  updateAutoOption();
  render();dots();
}
$('tpl').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const img=new Image();img.onload=()=>setTemplate(img);img.src=URL.createObjectURL(f);
};
$('resetTpl').onclick=()=>{$('tpl').value='';setTemplate(null)};
['mt','mb','ms','mg','shots'].forEach(i=>$(i).oninput=()=>{render();dots()});

function dots(){
  const n=+$('shots').value;$('dots').innerHTML='';
  for(let i=0;i<n;i++){const d=document.createElement('i');if(i<photos.length)d.className='on';$('dots').appendChild(d)}
}
dots();

/* strip rendering */
/* ---- canvas filter support check + fallback for Safari/iOS ---- */
const NATIVE_FILTER=(()=>{try{
  const a=document.createElement('canvas');a.width=a.height=1;
  const x=a.getContext('2d');if(!('filter' in x))return false;
  x.filter='invert(1)';x.fillStyle='#000';x.fillRect(0,0,1,1);
  return x.getImageData(0,0,1,1).data[0]>200;
}catch(e){return false}})();

function filterOps(str){const o=[];str.replace(/([\w-]+)\(([^)]*)\)/g,(m,n,v)=>{o.push([n,parseFloat(v)]);return m});return o}

function opMatrix(n,v){
  const k=1-Math.min(Math.max(v,0),1);
  if(n==='grayscale')return[.2126+.7874*k,.7152-.7152*k,.0722-.0722*k,.2126-.2126*k,.7152+.2848*k,.0722-.0722*k,.2126-.2126*k,.7152-.7152*k,.0722+.9278*k];
  if(n==='sepia')return[.393+.607*k,.769-.769*k,.189-.189*k,.349-.349*k,.686+.314*k,.168-.168*k,.272-.272*k,.534-.534*k,.131+.869*k];
  if(n==='saturate')return[.213+.787*v,.715-.715*v,.072-.072*v,.213-.213*v,.715+.285*v,.072-.072*v,.213-.213*v,.715-.715*v,.072+.928*v];
  if(n==='hue-rotate'){const r=v*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    return[.213+c*.787-s*.213,.715-c*.715-s*.715,.072-c*.072+s*.928,.213-c*.213+s*.143,.715+c*.285+s*.14,.072-c*.072-s*.283,.213-c*.213-s*.787,.715-c*.715+s*.715,.072+c*.928+s*.072];}
  return null;
}

function applyOps(d,ops){
  for(const [n,v] of ops){
    const m=opMatrix(n,v);
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2];
      if(m){d[i]=m[0]*r+m[1]*g+m[2]*b;d[i+1]=m[3]*r+m[4]*g+m[5]*b;d[i+2]=m[6]*r+m[7]*g+m[8]*b}
      else if(n==='contrast'){d[i]=(r-127.5)*v+127.5;d[i+1]=(g-127.5)*v+127.5;d[i+2]=(b-127.5)*v+127.5}
      else if(n==='brightness'){d[i]=r*v;d[i+1]=g*v;d[i+2]=b*v}
    }
  }
}

function filteredSource(p){
  const f=FILTERS[filter];
  if(f==='none'||NATIVE_FILTER)return p;
  if(p._fk===filter)return p._fc;           // cached
  const c=document.createElement('canvas');c.width=p.width;c.height=p.height;
  const x=c.getContext('2d');x.drawImage(p,0,0);
  const im=x.getImageData(0,0,c.width,c.height);
  applyOps(im.data,filterOps(f));x.putImageData(im,0,0);
  p._fk=filter;p._fc=c;return c;
}

function drawPhoto(c,p,x,y,w,h){
  const src=filteredSource(p);
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  if(NATIVE_FILTER)c.filter=FILTERS[filter];
  const r=Math.max(w/p.width,h/p.height),dw=p.width*r,dh=p.height*r;
  c.drawImage(src,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
  c.restore();
  if(NATIVE_FILTER)c.filter='none';
}
function render(){
  const n=slots?slots.length:+$('shots').value;
  const W=tplImg?tplImg.naturalWidth:600, H=tplImg?tplImg.naturalHeight:Math.round(600*(n*0.36+0.55));
  strip.width=W;strip.height=H;
  const c=strip.getContext('2d');
  if(tplImg&&slots){
    if(tplMode==='opaque')c.drawImage(tplImg,0,0,W,H);
    slots.forEach((s,i)=>{
      if(tplMode==='alpha'){c.fillStyle='#1E130E';c.fillRect(s.x,s.y,s.w,s.h)}
      if(photos[i])drawPhoto(c,photos[i],s.x,s.y,s.w,s.h);
    });
    if(tplMode==='alpha')c.drawImage(tplImg,0,0,W,H);
    return;
  }
  if(!tplImg){
    c.fillStyle=PAPERS[paper].bg;c.fillRect(0,0,W,H);
  }
  const mt=H*$('mt').value/100, mb=H*$('mb').value/100, ms=W*$('ms').value/100, gap=H*$('mg').value/100;
  const sw=W-2*ms, sh=(H-mt-mb-gap*(n-1))/n;
  for(let i=0;i<n;i++){
    const x=ms,y=mt+i*(sh+gap);
    c.fillStyle='#1E130E';c.fillRect(x,y,sw,sh);
    if(photos[i])drawPhoto(c,photos[i],x,y,sw,sh);
  }
  if(tplImg)c.drawImage(tplImg,0,0,W,H);
  else{
    const P=PAPERS[paper],lg=P.light?logoLight:logoDark,cy=H-mb*.58;
    if(lg.complete&&lg.naturalWidth){const lw=W*.62,lh=lw*lg.naturalHeight/lg.naturalWidth;c.drawImage(lg,(W-lw)/2,cy-lh/2,lw,lh)}
    c.fillStyle=P.ink;c.textAlign='center';
    c.font=`600 ${W*.034}px Montserrat, system-ui, sans-serif`;
    c.fillText(new Date().toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}).toUpperCase(),W/2,H-mb*.14);
  }
}
render();

/* capture */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function snap(){
  const c=document.createElement('canvas');c.width=v.videoWidth||1280;c.height=v.videoHeight||960;
  const x=c.getContext('2d');if($('mirror').checked){x.translate(c.width,0);x.scale(-1,1)}x.drawImage(v,0,0,c.width,c.height);
  return c;
}
function beep(f,d){try{const a=new (window.AudioContext||window.webkitAudioContext)(),o=a.createOscillator(),g=a.createGain();o.frequency.value=f;o.connect(g);g.connect(a.destination);g.gain.value=.1;o.start();o.stop(a.currentTime+d)}catch(e){}}
$('go').onclick=async()=>{
  if(busy||!v.videoWidth){return}
  busy=true;$('go').disabled=true;photos=[];qrReset();$('qrBtn').textContent='📱 Show QR code';render();dots();
  const n=+$('shots').value,secs=Math.max(1,+$('secs').value||3);
  for(let i=0;i<n;i++){
    for(let s=secs;s>0;s--){$('count').textContent=s;beep(520,.12);await wait(1000)}
    $('count').textContent='';beep(980,.25);
    $('flash').style.transition='none';$('flash').style.opacity=1;
    photos.push(snap());render();dots();
    await wait(60);$('flash').style.transition='opacity .4s';$('flash').style.opacity=0;
    await wait(900);
  }
  busy=false;$('go').disabled=false;$('go').textContent='AGAIN!';await saveStrip(true);publishQR();
};
$('clear').onclick=()=>{photos=[];qrReset();$('qrBtn').textContent='📱 Show QR code';render();dots()};
const blobOf=()=>new Promise(r=>strip.toBlob(r,'image/png'));
$('dl').onclick=async()=>{
  const a=document.createElement('a');a.download='photostrip-'+Date.now()+'.png';a.href=URL.createObjectURL(await blobOf());a.click();
};
$('share').onclick=async()=>{
  const f=new File([await blobOf()],'photostrip.png',{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[f]}))try{await navigator.share({files:[f],title:'My photo strip'})}catch(e){}
  else $('dl').click();
};

/* gallery (IndexedDB) */
const db=()=>new Promise((res,rej)=>{const r=indexedDB.open('photobooth',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('strips',{keyPath:'id'});
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(mode,fn)=>{const d=await db();return new Promise((res,rej)=>{const t=d.transaction('strips',mode),r=fn(t.objectStore('strips'));t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error)})};
async function saveStrip(auto){
  if(!photos.length)return;
  const blob=await blobOf();
  try{await tx('readwrite',s=>s.put({id:Date.now(),blob}));await loadGallery()}
  catch(e){alert('Could not save in this browser.')}
}
async function loadGallery(){
  let items=[];try{items=await tx('readonly',s=>s.getAll())}catch(e){}
  items=items.filter(i=>i.blob).sort((a,b)=>b.id-a.id);
  $('gcount').textContent=items.length?'('+items.length+')':'';
  const g=$('gallery');g.innerHTML='';
  items.forEach(it=>{
    const u=URL.createObjectURL(it.blob),d=document.createElement('div');d.className='g';
    d.innerHTML=`<img src="${u}" alt="Saved strip"><div class="row"><a class="btn" download="photostrip-${it.id}.png" href="${u}">⬇</a><button class="btn">🗑</button></div>`;
    d.querySelector('button').onclick=async()=>{await tx('readwrite',s=>s.delete(it.id));loadGallery()};
    g.appendChild(d);
  });
}
$('save').onclick=()=>saveStrip(false);
loadGallery();

/* PWA */
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
let inst=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();inst=e;$('install').style.display='inline-block'});
$('install').onclick=async()=>{if(inst){inst.prompt();inst=null;$('install').style.display='none'}};

/* strip colors + brand fonts */
Object.entries(PAPERS).forEach(([n,p])=>{
  const b=document.createElement('button');b.className='chip sw'+(n===paper?' on':'');b.title=n;b.style.background=p.bg;
  b.onclick=()=>{paper=n;[...$('papers').children].forEach(c=>c.classList.toggle('on',c===b));render();if(photos.length)staleQR()};
  $('papers').appendChild(b);
});
logoDark.onload=logoLight.onload=render;
if(document.fonts){Promise.all([document.fonts.load('600 20px Montserrat'),document.fonts.load('500 20px Fredoka')]).then(render).catch(()=>{})}

/* ===== GIF encoder (self-contained) ===== */
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function gifPalette(){const p=new Uint8Array(768);let i=0;
  for(let r=0;r<6;r++)for(let g=0;g<7;g++)for(let b=0;b<6;b++){p[i++]=Math.round(r*51);p[i++]=Math.round(g*255/6);p[i++]=Math.round(b*51)}
  return p}
function gifQuantize(d,w,h){
  const o=new Uint8Array(w*h);
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
    const t=BAYER[(y&3)*4+(x&3)]/16-.47,q=p*4;
    let r=Math.round(d[q]/255*5+t*.9),g=Math.round(d[q+1]/255*6+t*.9),b=Math.round(d[q+2]/255*5+t*.9);
    r=r<0?0:r>5?5:r;g=g<0?0:g>6?6:g;b=b<0?0:b>5?5:b;
    o[p]=r*42+g*6+b}
  return o}
function gifLZW(idx){
  const clear=256,eoi=257,out=[],dict=new Int16Array(4096*256);
  let size=9,next=258,cur=0,nb=0;
  const emit=c=>{cur|=c<<nb;nb+=size;while(nb>=8){out.push(cur&255);cur>>=8;nb-=8}};
  dict.fill(-1);emit(clear);let prefix=idx[0];
  for(let i=1;i<idx.length;i++){
    const k=idx[i],key=(prefix<<8)|k;
    if(dict[key]>=0){prefix=dict[key];continue}
    emit(prefix);
    dict[key]=next++;
    if(next>(1<<size)&&size<12)size++;
    if(next>=4096){emit(clear);dict.fill(-1);size=9;next=258}
    prefix=k}
  emit(prefix);emit(eoi);if(nb>0)out.push(cur&255);
  return out}
function buildGif(frames,w,h,delayCs){
  const b=[],u16=n=>b.push(n&255,(n>>8)&255);
  'GIF89a'.split('').forEach(c=>b.push(c.charCodeAt(0)));
  u16(w);u16(h);b.push(0xF7,0,0);
  gifPalette().forEach(v=>b.push(v));
  b.push(0x21,0xFF,0x0B);'NETSCAPE2.0'.split('').forEach(c=>b.push(c.charCodeAt(0)));b.push(3,1,0,0,0);
  for(const f of frames){
    b.push(0x21,0xF9,4,0x04);u16(delayCs);b.push(0,0);
    b.push(0x2C);u16(0);u16(0);u16(w);u16(h);b.push(0);
    b.push(8);const data=gifLZW(gifQuantize(f,w,h));
    for(let i=0;i<data.length;i+=255){const ch=data.slice(i,i+255);b.push(ch.length);for(const v of ch)b.push(v)}
    b.push(0)}
  b.push(0x3B);return new Uint8Array(b)}

/* ===== GIF of the photos only ===== */
function gifAspect(){
  if(slots&&slots[0])return slots[0].w/slots[0].h;
  const n=+$('shots').value,W=600,H=Math.round(600*(n*0.36+0.55));
  const mt=H*$('mt').value/100,mb=H*$('mb').value/100,ms=W*$('ms').value/100,gap=H*$('mg').value/100;
  return (W-2*ms)/((H-mt-mb-gap*(n-1))/n)}
async function makeGifBlob(gw=480){
  await new Promise(r=>setTimeout(r,30));
  const gh=Math.max(2,Math.round(gw/gifAspect())),cv=document.createElement('canvas');
  cv.width=gw;cv.height=gh;const c=cv.getContext('2d',{willReadFrequently:true}),frames=[];
  for(const p of photos){c.fillStyle='#1E130E';c.fillRect(0,0,gw,gh);drawPhoto(c,p,0,0,gw,gh);frames.push(c.getImageData(0,0,gw,gh).data)}
  return new Blob([buildGif(frames,gw,gh,80)],{type:'image/gif'})}
/* ===== QR: upload the strip + GIF, show a code that opens the guest page ===== */
const toB64=blob=>new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(String(f.result).split(',')[1]);f.onerror=rej;f.readAsDataURL(blob)});
async function stripJpeg(maxBytes){
  const t=document.createElement('canvas');t.width=strip.width;t.height=strip.height;
  const x=t.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,t.width,t.height);x.drawImage(strip,0,0);
  let b;
  for(const q of [.92,.85,.75,.65,.55]){
    b=await new Promise(r=>t.toBlob(r,'image/jpeg',q));
    if(b.size<=maxBytes)break}
  return b}

let qrToken=0;            // bumps whenever the strip changes, so late uploads never show a stale code
function drawQR(text){
  const q=qrcode(0,'M');q.addData(text);q.make();
  const n=q.getModuleCount(),cv=$('qr'),c=cv.getContext('2d'),px=Math.floor(480/n);
  cv.width=cv.height=n*px;
  c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);c.fillStyle='#1E130E';
  for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))c.fillRect(k*px,r*px,px,px)}
function qrReset(){qrToken++;$('qrcard').hidden=true;$('qrBtn').disabled=false}
async function publishQR(){
  if(!photos.length){alert('Take your photos first, then show the QR code.');return}
  const my=++qrToken,card=$('qrcard'),msg=$('qrMsg');
  card.hidden=false;card.classList.add('busy');$('qrRetry').hidden=true;$('qrBtn').disabled=true;
  msg.textContent='This takes a few seconds…';
  const fail=t=>{if(my!==qrToken)return;card.classList.add('busy');$('qrBusy').textContent='Couldn\u2019t make the link';msg.textContent=t;$('qrRetry').hidden=false;$('qrBtn').disabled=false};
  try{
    $('qrBusy').textContent='Getting your link…';
    const gif=await makeGifBlob(400),jpg=await stripJpeg(1500000);
    if((gif.size+jpg.size)*1.34>4300000){fail('The photos are too big to share. Try a smaller template.');return}
    const r=await fetch('/api/share',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({gif:await toB64(gif),strip:await toB64(jpg)})});
    if(my!==qrToken)return;
    if(r.status===404||r.status===405){fail('The QR page needs the Vercel API, so it won\u2019t work on a plain local server.');return}
    if(!r.ok){let d='';try{d=(await r.json()).error||''}catch(e){}fail(d||'Something went wrong. Please try again.');return}
    const out=await r.json();
    if(my!==qrToken)return;
    drawQR(out.url);card.classList.remove('busy');
    msg.textContent='Photos stay online for '+out.days+' days.';
    $('qrBtn').disabled=false;$('qrBtn').textContent='📱 New QR code';
  }catch(e){fail('Check the internet connection and try again.')}}
$('qrBtn').onclick=publishQR;$('qrRetry').onclick=publishQR;

function staleQR(){if(!$('qrcard').hidden){qrReset();$('qrBtn').textContent='📱 Update QR code'}}

/* ===== PRINT: size, copies, paper mode, auto-fit to custom template ===== */
const PSIZES={'2x6':[2,6],'3x4':[3,4],'6x4':[6,4]};
const STD_SIZES=[[2,6],[4,6],[3,4],[6,4]];
function autoSize(){
  const a=tplImg.naturalWidth/tplImg.naturalHeight;
  let best=STD_SIZES[0],bd=1e9;
  STD_SIZES.forEach(s=>{const d=Math.abs(s[0]/s[1]-a)/a;if(d<bd){bd=d;best=s}});
  if(bd<.06)return best;
  const L=6;return a<1?[+(L*a).toFixed(2),L]:[L,+(L/a).toFixed(2)]}
function updateAutoOption(){
  const sel=$('pSize');let o=sel.querySelector('option[value="auto"]');
  if(tplImg){
    const [w,h]=autoSize();
    if(!o){o=document.createElement('option');o.value='auto';sel.insertBefore(o,sel.firstChild)}
    o.textContent=`Match my template (${w} × ${h} in)`;sel.value='auto';
  }else if(o){const was=sel.value==='auto';o.remove();if(was)sel.value='2x6'}
  togglePhotoPick()}
function togglePhotoPick(){const v=$('pSize').value;$('pPhotoWrap').style.display=(v==='3x4'||v==='6x4')?'flex':'none'}
$('pSize').onchange=togglePhotoPick;
(function(){$('pPhoto').innerHTML='<option value="last">Last photo</option>'+[1,2,3,4,5,6].map(n=>`<option value="${n}">Photo ${n}</option>`).join('')})();
function printSpec(){
  const v=$('pSize').value;
  if(v==='auto'&&tplImg){const [wi,hi]=autoSize();return{kind:'auto',wi,hi}}
  const k=PSIZES[v]?v:'2x6';return{kind:k,wi:PSIZES[k][0],hi:PSIZES[k][1]}}
function printCanvas(spec){
  const cv=document.createElement('canvas');
  cv.width=Math.round(spec.wi*300);cv.height=Math.round(spec.hi*300);
  const c=cv.getContext('2d'),W=cv.width,H=cv.height,P=PAPERS[paper];
  c.fillStyle=spec.kind==='auto'?'#fff':P.bg;c.fillRect(0,0,W,H);
  if(spec.kind==='auto'){c.drawImage(strip,0,0,W,H);return cv}
  if(spec.kind==='2x6'){
    const r=Math.min(W/strip.width,H/strip.height),dw=strip.width*r,dh=strip.height*r;
    c.drawImage(strip,(W-dw)/2,(H-dh)/2,dw,dh);return cv}
  const m=W*(spec.kind==='3x4'?.06:.05),ww=W-2*m,wh=spec.kind==='3x4'?ww:H*.74;
  const sel=$('pPhoto').value,idx=sel==='last'?photos.length-1:Math.min(+sel-1,photos.length-1);
  c.fillStyle='#1E130E';c.fillRect(m,m,ww,wh);
  drawPhoto(c,photos[idx],m,m,ww,wh);
  const lg=P.light?logoLight:logoDark,fh=H-m-wh,cy=m+wh+fh/2;
  if(lg.complete&&lg.naturalWidth){
    const ar=lg.naturalWidth/lg.naturalHeight,lw=Math.min(W*.5,fh*.55*ar),lh=lw/ar;
    c.drawImage(lg,(W-lw)/2,cy-lh/2,lw,lh)}
  return cv}
function printCSS(wi,hi,mode){
  const base=`@media print{
    html,body{background:#fff!important;margin:0!important;padding:0!important}
    body>*:not(#printSheet){display:none!important}
    #printSheet{position:static!important;margin:0!important;padding:0!important}
    #printSheet img{display:block!important;flex:none;width:${wi}in!important;height:${hi}in!important;max-width:none!important;break-inside:avoid}`;
  if(mode==='exact')return base+`
    @page{size:${wi}in ${hi}in;margin:0}
    #printSheet{display:block!important}
    #printSheet img{break-after:page}
    #printSheet img:last-child{break-after:auto}}`;
  return base+`
    @page{size:8.5in 11in;margin:.25in}
    #printSheet{display:flex!important;flex-wrap:wrap;gap:.25in;align-content:flex-start}}`}
$('print').onclick=async()=>{
  if(!photos.length){alert('Take photos before printing.');return}
  const btn=$('print'),spec=printSpec(),mode=$('pMode').value;
  const copies=Math.max(1,Math.min(10,+$('pCopies').value||1));
  btn.disabled=true;
  try{
    const url=printCanvas(spec).toDataURL('image/png'),sheet=$('printSheet'),imgs=[];
    sheet.innerHTML='';
    for(let i=0;i<copies;i++){const im=new Image();im.alt='Print copy '+(i+1);im.src=url;sheet.appendChild(im);imgs.push(im)}
    await Promise.all(imgs.map(i=>i.decode()));
    let st=$('printStyle');
    if(!st){st=document.createElement('style');st.id='printStyle';document.head.appendChild(st)}
    st.textContent=printCSS(spec.wi,spec.hi,mode);
    window.print();
  }catch(e){alert('Could not prepare the print.')}
  finally{btn.disabled=false}};