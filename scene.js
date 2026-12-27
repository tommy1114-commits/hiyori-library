import * as THREE from 'three';
import {PAGE_SIZE,planLibrary,SHELF,facePoint,verticalSpineLayout} from './layout.mjs';
import {imageForTexture,urlOk} from './cover-service.mjs';
import {OrbitControls} from './vendor/OrbitControls.js';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), Y=V(0,1,0);
const clamp=THREE.MathUtils.clamp;
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function texture(c){let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
function woodTexture(end=false,seed=43){
 const c=canvas(256,1024),g=c.getContext('2d'),r=rng(seed);g.fillStyle='#b9824c';g.fillRect(0,0,c.width,c.height);
 if(end){for(let i=0;i<100;i++){g.strokeStyle=i%3?'#8b572a38':'#e5bd8360';g.lineWidth=1+r()*2;g.beginPath();g.ellipse(110,520,10+i*3,30+i*10,.12,0,Math.PI*2);g.stroke()}}
 else{for(let i=0;i<900;i++){const x=r()*256,w=.15+r()*2, bend=(r()-.5)*9;g.strokeStyle=r()<.54?`rgba(97,53,22,${r()*.23})`:`rgba(255,220,162,${r()*.24})`;g.lineWidth=w;g.beginPath();g.moveTo(x,-10);g.bezierCurveTo(x+bend,280,x-bend,720,x+bend*.4,1034);g.stroke()}for(let i=0;i<35;i++){let x=r()*256;g.strokeStyle='#7b48183b';g.lineWidth=.7;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x-8,300,x+10,600,x+1,1024);g.stroke()}}
 return texture(c)
}
function pageTex(){const c=canvas(128,128),g=c.getContext('2d');g.fillStyle='#e7dfca';g.fillRect(0,0,128,128);let r=rng(9);for(let y=0;y<128;y+=2){g.strokeStyle=`rgba(105,92,72,${r()*.28})`;g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke()}return texture(c)}
function lines(g,t,x,y,width,maxLines=5,lineH=33){let line='',rows=[];for(const char of t){if(g.measureText(line+char).width>width&&line){rows.push(line);line=char}else line+=char}if(line)rows.push(line);rows=rows.slice(0,maxLines);rows.forEach((r,i)=>g.fillText(r,x,y+i*lineH))}
function bookTexture(book,spine=false,high=false){
 const scale=high?2:spine?1:.4,c=canvas((spine?96:384)*scale,512*scale),g=c.getContext('2d'),color=/^#[0-9a-f]{6}$/i.test(book.color)?book.color:'#62796c';g.scale(scale,scale);g.fillStyle=color;g.fillRect(0,0,c.width/scale,c.height/scale);
 let r=rng(8);for(let i=0;i<2800;i++){g.fillStyle=r()<.5?'#ffffff0c':'#0000000d';g.fillRect(r()*c.width/scale,r()*c.height/scale,1+r()*2,1)}
 g.strokeStyle='#e0d0a970';g.lineWidth=1.5;g.strokeRect(10,12,c.width/scale-20,c.height/scale-24);
 const rgb=color.match(/[0-9a-f]{2}/gi)?.map(x=>parseInt(x,16))||[90,100,90];g.fillStyle=(rgb[0]*.299+rgb[1]*.587+rgb[2]*.114)>158?'#282827':'#f6ead3';g.textAlign='center';
 if(spine){const layout=verticalSpineLayout(book.title);g.font='bold '+layout.font+'px "Noto Sans TC", "Microsoft JhengHei", sans-serif';g.textBaseline='middle';for(const item of layout.glyphs)if(item.char.trim())g.fillText(item.char,item.x,item.y);g.font='11px "Noto Sans TC", sans-serif';let a=book.author||'';while(g.measureText(a).width>72&&a.length>1)a=a.slice(0,-1);g.fillText(a,48,457,72);g.fillRect(18,24,60,2);g.fillRect(18,486,60,2)}
 else{g.font='bold 27px sans-serif';lines(g,book.title,192,107,306,6,37);g.font='17px sans-serif';lines(g,book.author||'',192,365,300,2,23);g.font='12px sans-serif';g.fillText('書名示意・封面待補',192,475)}
 return texture(c)
}
// A continuous rectangular, solid ribbon along the spline; four sides and capped ends.
export function solidStrip(points,binormal,width,thick,segments=50){
 const path=new THREE.CatmullRomCurve3(points),pos=[],uv=[],idx=[];const axis=binormal.clone().normalize();
 for(let i=0;i<=segments;i++){
 const t=i/segments,p=path.getPoint(t),tan=path.getTangent(t).normalize(),normal=new THREE.Vector3().crossVectors(tan,axis).normalize();
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
 for(const [a,b] of corners){const q=p.clone().addScaledVector(axis,a*width/2).addScaledVector(normal,b*thick/2);pos.push(q.x,q.y,q.z);uv.push((a+1)/2,t)}
 if(i){for(let j=0;j<4;j++){let a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=i*4+(j+1)%4,d=i*4+j;idx.push(a,b,d,b,c,d)}}
 }
 idx.push(0,3,2,0,2,1);let z=segments*4;idx.push(z,z+1,z+2,z,z+2,z+3);
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
}
export {PAGE_SIZE};
export class Sculpture {
 constructor(host,{onSelect,onAuto,onReady,onError,onMode}){
 this.host=host;Object.assign(this,{onSelect,onAuto,onReady,onError,onMode});this.motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;this.auto=false;this.mode='panorama';this.books=[];this.bookMap=new Map();this.clock=new THREE.Clock();this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#e7e8e5');
 try{this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})}catch(e){onError?.(e);return}
 const mobile=matchMedia('(pointer: coarse)').matches;this.mobile=mobile;
 this.renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.35:1.7));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.07;this.renderer.outputColorSpace=THREE.SRGBColorSpace;host.append(this.renderer.domElement);
 this.camera=new THREE.PerspectiveCamera(37,1,.025,150);this.camera.position.set(10,8,12);
 this.controls=new OrbitControls(this.camera,this.renderer.domElement);Object.assign(this.controls,{enableDamping:true,dampingFactor:.085,enablePan:true,screenSpacePanning:true,zoomToCursor:true,minPolarAngle:.12,maxPolarAngle:Math.PI*.62,minDistance:.27,maxDistance:90,rotateSpeed:.64,zoomSpeed:.92,panSpeed:.9,autoRotateSpeed:.22,maxTargetRadius:25});
 this.controls.addEventListener('start',()=>{this.tween=null;this.setAuto(false);this.pointerActive=true});this.controls.addEventListener('end',()=>{this.pointerActive=false});
 this.scene.add(new THREE.HemisphereLight('#fff7e8','#9b8c74',2.1));const sun=new THREE.DirectionalLight('#fff0d9',3.2);sun.position.set(-7,13,8);sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.2,far:42});sun.shadow.bias=-.00018;sun.shadow.normalBias=.025;sun.shadow.radius=4;this.scene.add(sun,sun.target);this.sun=sun;const fill=new THREE.DirectionalLight('#e4edf0',1.05);fill.position.set(5,6,-5);this.scene.add(fill);
 try{let env=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(this.renderer);this.scene.environment=pmrem.fromScene(env,.07).texture;this.scene.environmentIntensity=.39;env.dispose();pmrem.dispose()}catch{}
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#e7e8e5',roughness:.91}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;this.scene.add(floor);
 this.root=new THREE.Group();this.root.position.y=.72;this.scene.add(this.root);this.structure=new THREE.Group();this.root.add(this.structure);this.bookLayer=new THREE.Group();this.root.add(this.bookLayer);
 this.wood=woodTexture();this.end=woodTexture(true);this.pages=pageTex();this.bookGeometry=new THREE.BoxGeometry(1,1,1);this.bookShape=this.bookGeometry.clone();const ix=this.bookShape.index.array,groups=this.bookShape.groups.slice(),index=[];this.bookShape.clearGroups();for(const [material,faces] of [[0,[0,2,3]],[1,[1]],[2,[4]],[3,[5]]]){const start=index.length;for(const face of faces){const g=groups[face];index.push(...ix.slice(g.start,g.start+g.count))}this.bookShape.addGroup(start,index.length-start,material)}this.bookShape.setIndex(index);this.woodMat=new THREE.MeshStandardMaterial({map:this.wood,color:'#d3ad79',roughness:.75});this.endMat=new THREE.MeshStandardMaterial({map:this.end,color:'#cfa474',roughness:.83});this.slatMat=new THREE.MeshStandardMaterial({map:this.wood,color:'#e9c18a',roughness:.72,side:THREE.DoubleSide});this.boardMat=this.woodMat.clone();this.boardMat.color.set('#edc48f');this.paperMat=new THREE.MeshStandardMaterial({map:this.pages,color:'#fff8e9',roughness:.94});
 this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.renderer.domElement.addEventListener('pointerdown',e=>{this.down={x:e.clientX,y:e.clientY,time:performance.now(),id:e.pointerId}});
 this.renderer.domElement.addEventListener('pointerup',e=>{const d=this.down;this.down=null;if(!d||d.id!==e.pointerId||e.button>0||Math.hypot(e.clientX-d.x,e.clientY-d.y)>7||performance.now()-d.time>800)return;const hit=this.pick(e);if(hit){let double=this.lastTap?.id===hit.userData.book.id&&performance.now()-this.lastTap.time<420;this.lastTap={id:hit.userData.book.id,time:performance.now()};this.onSelect?.(hit.userData.book);if(double)this.focusBook(hit.userData.book.id)}});
 this.renderer.domElement.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||this.pointerActive)return;this.renderer.domElement.style.cursor=this.pick(e)?'pointer':'grab'});
 this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.onError?.(new Error('WebGL context lost'))});
 this.prefMotion=matchMedia('(prefers-reduced-motion: reduce)');this.prefMotion.addEventListener?.('change',e=>{if(e.matches){this.setMotion(false);document.getElementById('motion')?.setAttribute('aria-pressed','false')}});
 this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(host);this.resize();this.onReady?.();this.loop()
 }
 local(p,face){return V(...facePoint(...p,face))}
 build(plan){
  for(const o of [...this.structure.children]){o.removeFromParent();if(o.isInstancedMesh)o.dispose();else o.geometry?.dispose();if(o.userData.label){o.material.map?.dispose();o.material.dispose()}}
  // Reuse one cube geometry and instanced series of straight wooden members.
  for(const [kind,mat] of [['board',this.boardMat],['rail',this.woodMat],['brace',this.woodMat],['post',this.woodMat]]){
   const parts=plan.wood.filter(w=>w.kind===kind);const cube=new THREE.InstancedMesh(this.bookGeometry,kind==='post'?[mat,mat,this.endMat,this.endMat,mat,mat]:mat,parts.length);const obj=new THREE.Object3D();
   parts.forEach((w,i)=>{obj.position.copy(this.local([w.x,w.y,w.z],w.face));obj.rotation.set(0,w.face*Math.PI/2,0);obj.scale.set(w.w,w.h,w.d);obj.updateMatrix();cube.setMatrixAt(i,obj.matrix)});cube.computeBoundingBox();cube.computeBoundingSphere();cube.castShadow=cube.receiveShadow=true;this.structure.add(cube)
  }
  // Solid parallel S-shaped and horizontal ribbons, held entirely behind the
  // book bays. Waves deliberately differ on each side and rise above the upper tier.
  const geos=[],top=plan.height;
  for(let face=0;face<4;face++){
   const axis=this.local([0,0,1],face),sign=face%2?1:-1;
   for(let tier=0;tier<plan.levels-1;tier++){
    const y=tier*SHELF.step+.32,flip=(tier+face)%2?1:-1;
    for(let i=0;i<9;i++){
     const z=.94+i*.068;
     const path=[[-1.98,y,z],[-1.15,y+flip*.33,z],[-.25,y-flip*.15,z],[.76,y-flip*.32,z],[1.98,y+.11,z]].map(p=>this.local(p,face));
     geos.push(solidStrip(path,axis,.047,.055,38))
    }
   }
   for(let i=0;i<11;i++){
    const z=.95+i*.078;
    const path=[[-1.7*sign,-.24,z],[-1.17*sign,top*.24,z],[-1.88*sign,top*.45,z],[-.86*sign,top*.68,z],[-1.66*sign,top+.10,z]].map(p=>this.local(p,face));
    geos.push(solidStrip(path,axis,.052,.064,64))
   }
   for(let i=0;i<9;i++){
    const z=-.38+i*.072;const path=[[-1.99,top-.32,z],[-1.02,top+.04,z],[.10,top-.15,z],[1.02,top+.08,z],[1.98,top-.32,z]].map(p=>this.local(p,face));geos.push(solidStrip(path,axis,.048,.047,44))
   }
  }
  const merged=mergeGeometries(geos);geos.forEach(g=>g.dispose());if(merged){merged.computeBoundingBox();const bb=merged.boundingBox;const {min,max}=plan.core;if(bb.min.toArray().some((v,i)=>v<min[i])||bb.max.toArray().some((v,i)=>v>max[i]))console.warn('Curve envelope exceeded',bb);const m=new THREE.Mesh(merged,this.slatMat);m.castShadow=m.receiveShadow=true;this.structure.add(m)}
  for(const label of plan.labels){const {row,face,x,y,z,w,h}=label,c=canvas(960,66),g=c.getContext('2d');g.fillStyle='#d9b17e';g.fillRect(0,0,960,66);g.strokeStyle='#a98150';g.lineWidth=2;g.strokeRect(2,2,956,62);g.fillStyle='#4a3425';g.textAlign='center';g.textBaseline='middle';g.font='bold 42px "Noto Sans TC", sans-serif';const title=row.name+'  ·  '+row.items.length+' 本';g.fillText(title,480,33,920);const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture(c),transparent:false}));m.position.copy(this.local([x,y,z],face));m.rotation.y=row.angle;m.userData.label=true;m.userData.category=row.name;this.structure.add(m)}
 }
 makeBook(p){
  const {book,h,w,t,mode,x,y,z,face}=p,color=/^#[0-9a-f]{6}$/i.test(book.color)?book.color:'#677f6a';
  const base=new THREE.MeshStandardMaterial({color,roughness:.78}),front=new THREE.MeshStandardMaterial({map:bookTexture(book),roughness:.76}),spine=new THREE.MeshStandardMaterial({map:bookTexture(book,true),roughness:.74});
  const mesh=new THREE.Mesh(this.bookShape,[this.paperMat,spine,front,base]);mesh.scale.set(w,h,t);mesh.position.copy(this.local([x,y,z],face));
  const q=new THREE.Quaternion().setFromAxisAngle(Y,face*Math.PI/2),local=new THREE.Quaternion();if(mode==='spine')local.setFromAxisAngle(Y,Math.PI/2);if(mode==='stack')local.setFromAxisAngle(V(1,0,0),-Math.PI/2);mesh.quaternion.copy(q).multiply(local);
  mesh.castShadow=mesh.receiveShadow=true;mesh.userData={book,p,front,base,spine,color,loaded:false,high:false};this.bookLayer.add(mesh);this.books.push(mesh);this.bookMap.set(book.id,mesh)
 }
 // Deferred image loading, with a bounded queue. Real covers retain their aspect ratio.
 async loadImages(mesh,high=false){
  const u=mesh.userData,book=u.book;const level=high?2:1;
  if((u.requested||0)>=level)return;u.requested=level;const size=high?1024:384;
  const assign=async(mat,url,ratio)=>{if(!urlOk(url))return;try{const img=await imageForTexture(url);if(!mesh.parent||u.requested!==level)return;const H=Math.min(size,Math.max(128,img.naturalHeight)),W=Math.max(24,Math.round(H*ratio)),c=canvas(W,H),g=c.getContext('2d');g.fillStyle=u.color;g.fillRect(0,0,W,H);const factor=Math.min(W/img.naturalWidth,H/img.naturalHeight),a=img.naturalWidth*factor,b=img.naturalHeight*factor;g.drawImage(img,(W-a)/2,(H-b)/2,a,b);let old=mat.map;mat.map=texture(c);mat.color.set('#ffffff');mat.needsUpdate=true;old?.dispose();
  if(mat===u.front&&!book.spineCover&&!book.spineColorCustom){try{const pix=canvas(12,12),ctx=pix.getContext('2d');ctx.drawImage(img,0,0,12,12);let rgb=[0,0,0],n=0,d=ctx.getImageData(0,0,12,12).data;for(let i=0;i<d.length;i+=4){if(d[i+3]>220&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>18){rgb[0]+=d[i];rgb[1]+=d[i+1];rgb[2]+=d[i+2];n++}}if(n>5){u.color='#'+rgb.map(x=>Math.round(x/n).toString(16).padStart(2,'0')).join('');const old=u.spine.map;u.spine.map=bookTexture({...book,color:u.color},true,u.high);u.spine.needsUpdate=true;old?.dispose();if(!book.backCover)u.base.color.set(u.color)}}catch{}}
  }catch{}};
  await Promise.all([assign(u.front,book.cover,u.p.w/u.p.h),assign(u.base,book.backCover,u.p.w/u.p.h),assign(u.spine,book.spineCover,u.p.t/u.p.h)])
 }
 improveTextures(){
  const position=this.camera.position,frustum=new THREE.Frustum(),matrix=new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);const list=[];
  for(const mesh of this.books){const u=mesh.userData,world=mesh.getWorldPosition(V()),distance=world.distanceTo(position),near=distance<4.4||mesh===this.selected;if(!near&&!frustum.containsPoint(world))continue;
   if(near&&!u.high&&!u.book.spineCover){u.high=true;const old=u.spine.map;u.spine.map=bookTexture({...u.book,color:u.color},true,true);u.spine.needsUpdate=true;old?.dispose()}
   if((u.requested||0)<(near?2:1))list.push({mesh,near,distance})
  }
  list.sort((a,b)=>a.distance-b.distance);for(const item of list.slice(0,Math.max(0,4-(this.inflight||0)))){this.inflight=(this.inflight||0)+1;this.loadImages(item.mesh,item.near).finally(()=>this.inflight--)}
 }
 setLibrary(books,shelves,options={}){
  if(!this.renderer)return;
  const sig=JSON.stringify([shelves,books.map(b=>[b.id,b.shelf,b.title,b.author,b.pages,b.widthMm,b.heightMm,b.coverWidth,b.coverHeight,b.presentation,b.series,b.volume,b.color,b.cover,b.spineCover,b.backCover]),options.manual]);
  if(sig===this.signature)return this.plan;
  const first=!this.plan;this.signature=sig;this.resetSelection();for(const m of this.books){m.removeFromParent();for(const mat of new Set(m.material)){if(mat===this.paperMat)continue;mat.map?.dispose();mat.dispose()}}this.books=[];this.bookMap.clear();
  const plan=planLibrary(books,shelves,{manual:options.manual,previous:this.plan?.rows||options.previous||[]});if(plan.violations.length)throw Error('Invalid bookshelf layout: '+JSON.stringify(plan.violations));this.plan=plan;
  this.build(plan);plan.placements.forEach(p=>this.makeBook(p));this.look=V(0,.72+plan.height/2,0);this.sun.target.position.copy(this.look);this.sun.position.set(-8,plan.height+9,8);const sh=Math.max(9,plan.height*.75);Object.assign(this.sun.shadow.camera,{left:-sh,right:sh,top:sh,bottom:-sh});this.sun.shadow.camera.updateProjectionMatrix();
  this.controls.cursor.copy(this.look);this.controls.maxTargetRadius=Math.max(12,plan.height*1.6);this.calculateDistance();if(first||this.mode==='panorama')this.reset();this.highlight();return plan
 }
 calculateDistance(){if(!this.plan)return;const aspect=this.camera.aspect,half=Math.max(this.plan.height*.62,4.45/Math.min(aspect,1));this.baseDistance=half/Math.tan(THREE.MathUtils.degToRad((aspect<.85?42:37)/2))*1.20;this.controls.minDistance=this.baseDistance/6;this.controls.maxDistance=this.baseDistance/.3}
 setMode(mode){this.mode=mode;this.camera.fov=mode==='book'?25:(this.camera.aspect<.85?42:37);this.camera.updateProjectionMatrix();this.onMode?.(mode)}
 animateTo(target,position,mode){
  this.setAuto(false);this.setMode(mode);const from=this.camera.position.clone(),origin=this.controls.target.clone();this.tween={from,origin,target,position,start:performance.now()};
  if(!this.motion){this.controls.target.copy(target);this.camera.position.copy(position);this.tween=null;this.protectCamera();this.controls.update()}
 }
 reset(){if(!this.renderer||!this.plan)return;this.calculateDistance();const center=this.look.clone();center.y-=.55*Math.min(1,this.camera.aspect);this.animateTo(center,center.clone().add(V(.68,.28,1).normalize().multiplyScalar(this.baseDistance)),'panorama')}
 focusRow(row,mode='shelf',book=null){
  if(!row)return;const p=book?.userData.p,face=row.face,a=face*Math.PI/2;const local=p?[p.x,p.y,p.z]:[row.items.length?(-SHELF.clearWidth/2+row.used/2):0,row.y+.37,SHELF.front-.12];
  const target=this.local(local,face).add(V(0,this.root.position.y,0)),normal=V(0,.07,1).applyAxisAngle(Y,a).normalize();const distance=mode==='book'?this.baseDistance/6:Math.max(this.baseDistance/3,3.9);this.animateTo(target,target.clone().addScaledVector(normal,distance),mode)
 }
 focusCategory(name){if(!this.plan)return;this.category=name;if(name==='全部'){this.reset();this.highlight();return}const rows=this.plan.categories.get(name);this.highlight();if(rows?.length)this.focusRow(rows[0])}
 focusShelf(){const row=this.selected?.userData.p.row||this.plan?.categories.get(this.category)?.[0]||this.plan?.rows.find(r=>r.name);this.focusRow(row)}
 focusBook(id){if(!this.renderer)return;const b=this.bookMap.get(id)||this.selected||this.books[0];if(!b)return;this.select(b.userData.book.id,false);this.focusRow(b.userData.p.row,'book',b)}
 select(id,focus=true){const b=this.bookMap.get(id);if(!b)return;this.selected=b;this.setAuto(false);this.highlight();if(focus)this.focusRow(b.userData.p.row,'book',b)}
 resetSelection(){this.selected=null;this.highlight()}
 highlight(){for(const m of this.books){const u=m.userData,sel=m===this.selected,cat=this.category&&this.category!=='全部'&&u.book.shelf===this.category;for(const mat of [u.front,u.spine,u.base]){mat.emissive.set(sel?'#d9a454':cat?'#496749':'#000000');mat.emissiveIntensity=sel?.19:cat?.055:0}}}
 pick(e){if(!this.renderer)return;const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);const hit=this.ray.intersectObjects([...this.books,...this.structure.children],false)[0];return hit?.object.userData.book?hit.object:null}
 setAuto(v){this.auto=!!v&&this.motion;if(this.controls)this.controls.autoRotate=this.auto;this.onAuto?.(this.auto)}
 setMotion(v){this.motion=v;if(!v)this.setAuto(false)}
 zoom(mult){if(!this.renderer||!this.plan)return;this.tween=null;const delta=this.camera.position.clone().sub(this.controls.target).multiplyScalar(mult);delta.setLength(clamp(delta.length(),this.controls.minDistance,this.controls.maxDistance));this.camera.position.copy(this.controls.target).add(delta);this.protectCamera();this.controls.update();this.setAuto(false)}
 setAngle(degrees){if(!this.renderer||!this.plan)return;this.tween=null;this.setAuto(false);const target=this.controls.target,sph=new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(target));sph.theta=THREE.MathUtils.degToRad(degrees);this.camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(sph));this.protectCamera();this.controls.update()}
 telemetry(){if(!this.renderer||!this.plan)return null;return {angle:((THREE.MathUtils.radToDeg(this.controls.getAzimuthalAngle())%360)+360)%360,zoom:clamp(100*this.baseDistance/this.controls.getDistance(),30,600),mode:this.mode}}
 resize(){if(!this.renderer)return;const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.camera.aspect=w/h;this.camera.fov=this.mode==='book'?25:w/h<.85?42:37;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.calculateDistance();if(this.plan&&this.mode==='panorama'&&!this.pointerActive)this.reset()}
 // Conservative padded outer box prevents entering books, beams or inner curves.
 protectCamera(){if(!this.plan)return;const p=this.camera.position,top=this.root.position.y+this.plan.height+.45,bottom=this.root.position.y-.55,edge=SHELF.outer+.18;
  if(Math.abs(p.x)<edge&&Math.abs(p.z)<edge&&p.y>bottom&&p.y<top){const last=this.lastCamera||p;const candidates=[{d:edge-p.x,k:'x',v:edge},{d:edge+p.x,k:'x',v:-edge},{d:edge-p.z,k:'z',v:edge},{d:edge+p.z,k:'z',v:-edge},{d:top-p.y,k:'y',v:top},{d:p.y-bottom,k:'y',v:bottom}];const from=candidates.filter(c=>c.v>p[c.k]?last[c.k]>=c.v:last[c.k]<=c.v);const q=(from.length?from:candidates).sort((a,b)=>a.d-b.d)[0];p[q.k]=q.v}
  p.y=Math.max(.15,p.y);this.lastCamera=p.clone()
 }
 loop(){if(!this.renderer)return;requestAnimationFrame(()=>this.loop());const dt=Math.min(this.clock.getDelta(),.05),time=performance.now()/1000;this.root.position.y=THREE.MathUtils.lerp(this.root.position.y,.72+(this.motion&&this.mode==='panorama'?Math.sin(time*.65)*.032:0),.07);
  if(this.tween){const t=this.tween,u=this.motion?clamp((performance.now()-t.start)/740,0,1):1,s=u*u*(3-2*u);this.controls.target.lerpVectors(t.origin,t.target,s);
   // Orbit around the full sculpture during a transition, rather than tunnelling through it.
   const a=new THREE.Spherical().setFromVector3(t.from.clone().sub(this.look)),b=new THREE.Spherical().setFromVector3(t.position.clone().sub(this.look)),delta=Math.atan2(Math.sin(b.theta-a.theta),Math.cos(b.theta-a.theta));const sph=new THREE.Spherical(THREE.MathUtils.lerp(a.radius,b.radius,s),THREE.MathUtils.lerp(a.phi,b.phi,s),a.theta+delta*s);this.camera.position.copy(this.look).add(V().setFromSpherical(sph));if(u>=1){this.camera.position.copy(t.position);this.tween=null}
  }
  this.controls.update(dt);this.protectCamera();this.camera.lookAt(this.controls.target);this.camera.updateMatrixWorld();this.root.updateMatrixWorld(true);if(!this.lastLod||time-this.lastLod>.25){this.lastLod=time;this.improveTextures()}this.renderer.render(this.scene,this.camera)
 }
}
