export const PAGE_SIZE=24;
const collator=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'});
const cmp=(a,b)=>collator.compare(a||'',b||'');
export function seriesOf(b){
 const title=b.title.normalize('NFKC').trim();
 if(b.series) return {name:b.series,volume:Number(b.volume)||0};
 const hit=title.match(/^(.*?)\s*[（(](\d{1,3})[）)]\s*$/)||title.match(/^(.*?)\s*第\s*(\d{1,3})\s*[集卷冊]\s*$/)|| (b.shelf==='漫畫'&&title.match(/^(.*?)\s+(\d{1,3})$/));
 return hit?{name:hit[1].trim(),volume:+hit[2]}:{name:title,volume:0};
}
export function makePages(books,shelves,active,q,sort='series'){
 const result=[];q=(q||'').trim().toLocaleLowerCase();
 for(const [i,shelf] of shelves.entries()){
  if(active!=='全部'&&active!==shelf)continue;
  const list=books.filter(b=>b.shelf===shelf&&(!q||[b.title,b.author,b.series,b.isbn].some(t=>String(t||'').toLocaleLowerCase().includes(q))));
  const ix=new Map(list.map((b,i)=>[b.id,i]));
  list.sort((a,b)=>{
   const x=seriesOf(a),y=seriesOf(b);
   if(x.name===y.name&&x.volume!==y.volume&&sort!=='manual')return x.volume-y.volume;
   if(sort==='author')return cmp(a.author,b.author)||cmp(x.name,y.name)||x.volume-y.volume;
   if(sort==='added')return (Number(b.addedAt)||0)-(Number(a.addedAt)||0)||ix.get(a.id)-ix.get(b.id);
   if(sort==='manual')return 0;
   if(sort==='title')return cmp(a.title,b.title);
   return cmp(x.name,y.name)||x.volume-y.volume||cmp(a.title,b.title);
  });
  for(let p=0;p<list.length;p+=PAGE_SIZE)result.push({shelf,face:i%4,books:list.slice(p,p+PAGE_SIZE),categoryPage:Math.floor(p/PAGE_SIZE)+1,categoryPages:Math.ceil(list.length/PAGE_SIZE)});
 }
 return result;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function dimensions(b){
 const manga=b.shelf==='漫畫',art=/藝術|攝影/.test(b.shelf),novel=/小說/.test(b.shelf);
 const h=b.heightMm>0?clamp(b.heightMm/340,.48,.74):manga?.56:art?.71:novel?.65:.67;
 const ratio=b.widthMm>0&&b.heightMm>0?clamp(b.widthMm/b.heightMm,.45,1.1):b.coverWidth>0&&b.coverHeight>0?clamp(b.coverWidth/b.coverHeight,.45,1.1):manga?.64:art?.78:novel?.63:.69;
 const pages=Number(b.pages)|| (manga?192:novel?320:240);
 return {h,w:clamp(h*ratio,.27,.54),t:clamp(.046+pages*.00016,.065,.17)};
}
export function planDisplay(books,recent=[]){
 // Derive the automatic choices from the complete category, then apply explicit
 // overrides. Changing one book never changes the automatic mode of its neighbours.
 const desired=new Map(books.map(b=>[b.id,'spine']));
 const preferred=books.filter(b=>b.cover&&(!seriesOf(b).volume||recent.includes(b.id))).sort((a,b)=>(Number(recent.includes(b.id)||b.favorite)-Number(recent.includes(a.id)||a.favorite)));
 const front=Math.round(books.length*.15),selected=new Set();
 for(const b of [...preferred,...books]){if(selected.size>=front)break;if(selected.has(b.id))continue;desired.set(b.id,'front');selected.add(b.id)}
 const stack=books.findLast(b=>!selected.has(b.id)&&!seriesOf(b).volume);if(stack&&books.length>=15)desired.set(stack.id,'stack');
 for(const b of books)if(['front','spine','stack'].includes(b.presentation))desired.set(b.id,b.presentation);
 return desired;
}
// Upright glyphs in reading order: top-to-bottom, columns from right to left.
// Work in the unscaled 96 × 512 logical spine canvas.
export function verticalSpineLayout(title){
 const verticalForms={'(':'︵',')':'︶','（':'︵','）':'︶','[':'﹇',']':'﹈','【':'︻','】':'︼','《':'︽','》':'︾','〈':'︿','〉':'﹀','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','–':'︱','…':'︙','：':'︓','；':'︔','，':'︐','、':'︑','。':'︒','！':'︕','？':'︖'};
 const chars=Array.from(String(title||'').trim()).map(c=>verticalForms[c]||c);
 const height=382,width=78,top=34;
 let font=30,columns=1,rows=1,step=1;
 for(;font>4;font--){step=font*1.12;rows=Math.max(1,Math.floor(height/step));columns=Math.max(1,Math.ceil(chars.length/rows));if(columns*font*1.14<=width)break}
 const columnStep=font*1.14,firstX=48+(columns-1)*columnStep/2;
 return {font,columns,rows,glyphs:chars.map((char,i)=>({char,x:firstX-Math.floor(i/rows)*columnStep,y:top+(i%rows+.5)*step}))};
}
export function placeRow(books,slot,modes){
 const gap=.025,available=Math.min(slot.w-.30,1.62);
 const meta=books.map(b=>{const d=dimensions(b),mode=modes.get(b.id)||'spine';return {book:b,mode,...d,span:mode==='spine'?d.t:d.w}});
 const total=meta.reduce((s,b)=>s+b.span,0)+gap*Math.max(0,meta.length-1);
 const scale=Math.min(1,available/Math.max(total,.001)),spacing=gap*scale;
 let x=slot.cx-total*scale/2;
 return meta.map(a=>{const h=a.h*scale,w=a.w*scale,t=a.t*scale,span=a.span*scale;const position={...a,h,w,t,span,x:x+span/2,y:slot.y+(a.mode==='stack'?t:h)/2+.009,z:1.76-(a.mode==='spine'?w:a.mode==='stack'?h:t)/2};x+=span+spacing;return position});
}

// Real-world display coordinates, shared by layout, renderer and tests.
// All measures are in scene units: the original book dimensions are never scaled.
export const SHELF = Object.freeze({width:4.4,clearWidth:4.16,inner:2.26,outer:3.12,step:1.02,board:.115,gap:.022,front:3.04,baseLevels:5});
export const facePoint=(x,y,z,face)=>[[x,y,z],[z,y,-x],[-x,y,-z],[-z,y,x]][face];
export function faceBox(x,y,z,w,h,d,face=0){
 const p=facePoint(x,y,z,face),s=face%2?[d,h,w]:[w,h,d];
 return {min:p.map((v,i)=>v-s[i]/2),max:p.map((v,i)=>v+s[i]/2)};
}
export function intersects(a,b,eps=1e-6){return a.min.every((v,i)=>v<b.max[i]-eps&&a.max[i]>b.min[i]+eps)}
export function planLibrary(books,shelves,{manual=false,previous=[]}={}){
 const S=SHELF, rows=[],placements=[],categories=new Map(), categoryNames=[...new Set([...shelves,...books.map(b=>b.shelf)])];
 // Allocate complete category strips, splitting only when the next book cannot fit.
 const chunks=[];
 for(const name of categoryNames){
  const list=books.filter(b=>b.shelf===name);
  if(!manual)list.sort((a,b)=>{const x=seriesOf(a),y=seriesOf(b);return cmp(x.name,y.name)||x.volume-y.volume||cmp(a.title,b.title)||cmp(a.id,b.id)});
  if(!list.length)continue;
  const modes=planDisplay(list.map(b=>({...b,cover:'',favorite:false})),[]);
  let row=[],used=0;
  for(const book of list){
   const d=dimensions(book),mode=modes.get(book.id)||'spine',span=mode==='spine'?d.t:d.w;
   // Standalone horizontal books (not piles), with actual height used as depth.
   const item={book,mode,...d,span,depth:mode==='spine'?d.w:mode==='stack'?d.h:d.t,height:mode==='stack'?d.t:d.h};
   if(row.length&&used+S.gap+span>S.clearWidth){chunks.push({name,items:row,used});row=[];used=0}
   used+=span+(row.length?S.gap:0);row.push(item);
  }
  if(row.length)chunks.push({name,items:row,used});
 }
 // Keep logical tier 0 at the top; fill downwards on all four faces.
 // Existing slots do not depend on search, list sorting, or page number.
 let levels=Math.max(S.baseLevels,Math.ceil(chunks.length/4));
 let free=()=>levels*4-chunks.length;
 const capacity=()=>books.length+chunks.reduce((n,r)=>n+Math.floor((S.clearWidth-r.used)/(0.17+S.gap)),0)+free()*Math.floor(S.clearWidth/(.17+S.gap));
 while(capacity()<Math.max(200,books.length+24))levels++;
 const usedSlots=new Set(), byCategory=new Map();
 for(const r of previous){if(!r.name||r.face<0||r.face>3||!Number.isInteger(r.level)||r.level<0)continue;const key=r.face+':'+r.level;if(usedSlots.has(key))continue;usedSlots.add(key);if(!byCategory.has(r.name))byCategory.set(r.name,[]);byCategory.get(r.name).push(r);levels=Math.max(levels,r.level+1)}
 usedSlots.clear();
 // Reserve previous category slots before allocating any new category/overflow.
 for(const c of chunks){const old=byCategory.get(c.name)?.shift();if(old){const key=old.face+':'+old.level;if(!usedSlots.has(key)){usedSlots.add(key);rows.push({...c,face:old.face,level:old.level});continue}}rows.push({...c,face:null,level:null})}
 for(const r of rows.filter(r=>r.face===null)){
  const counts=[0,0,0,0];for(const key of usedSlots)counts[Number(key.split(':')[0])]++;
  const existing=rows.find(x=>x.name===r.name&&x.face!==null);
  const order=[...new Set([existing?.face,...[0,1,2,3].sort((a,b)=>counts[a]-counts[b])].filter(x=>x!==undefined))];
  let slot=null;while(!slot){for(const face of order){for(let level=0;level<levels;level++){if(!usedSlots.has(face+':'+level)){slot={face,level};break}}if(slot)break}if(!slot)levels++}
  Object.assign(r,slot);usedSlots.add(r.face+':'+r.level);
 }
 for(let face=0;face<4;face++)for(let level=0;level<levels;level++)if(!usedSlots.has(face+':'+level))rows.push({name:null,items:[],used:0,face,level});
 const wood=[],labels=[];
 for(const row of rows){
  row.y=(levels-1-row.level)*S.step;row.angle=row.face*Math.PI/2;
  const {face,y}=row;
  wood.push({kind:'board',face,x:0,y:y-S.board/2,z:(S.inner+S.outer)/2,w:S.width,h:S.board,d:S.outer-S.inner});
  wood.push({kind:'rail',face,x:0,y:y-.19,z:S.outer-.05,w:S.width+.42,h:.12,d:.15});
  wood.push({kind:'brace',face,x:-1.65,y:y-.21,z:2.66,w:.13,h:.12,d:1.03});
  wood.push({kind:'brace',face,x:1.65,y:y-.21,z:2.66,w:.13,h:.12,d:1.03});
  let x=-S.clearWidth/2;
  for(const item of row.items){
   const p={...item,face,level:row.level,row,x:x+item.span/2,y:y+item.height/2+.002,z:S.front-item.depth/2};
   p.bounds=faceBox(p.x,p.y,p.z,p.span,item.height,item.depth,face);
   placements.push(p);x+=item.span+S.gap;
  }
  if(row.name){const label={row,face,x:0,y:y-.19,z:S.outer+.038,w:1.48,h:.102,d:.004};label.bounds=faceBox(label.x,label.y,label.z,label.w,label.h,label.d,face);labels.push(label);if(!categories.has(row.name))categories.set(row.name,[]);categories.get(row.name).push(row)}
 }
 const height=(levels-1)*S.step+.94;
 // Four corner posts are outside the book envelope; carved curves stay in the inner core.
 for(const x of [-2.40,2.40])for(const z of [-2.40,2.40])wood.push({kind:'post',face:0,x,y:height/2-.15,z,w:.19,h:height+.44,d:.19});
 for(const y of [-.24,height+.04])for(const face of [0,1,2,3])wood.push({kind:'rail',face,x:0,y,z:2.40,w:5.20,h:.15,d:.19});
 for(const w of wood)w.bounds=faceBox(w.x,w.y,w.z,w.w,w.h,w.d,w.face);
 // Curved strips are generated within this guaranteed clear envelope.
 const core={min:[-2.12,-.36,-2.12],max:[2.12,height+.20,2.12]};
 const violations=[];
 for(let i=0;i<placements.length;i++){
  const p=placements[i];
  for(const w of [...wood,{kind:'curve envelope',bounds:core}])if(intersects(p.bounds,w.bounds))violations.push([p.book.id,w.kind]);
  for(let j=0;j<i;j++)if(intersects(p.bounds,placements[j].bounds))violations.push([p.book.id,placements[j].book.id]);
 }
 for(const label of labels){for(const w of wood)if(intersects(label.bounds,w.bounds))violations.push([label.row.name,'label/'+w.kind]);for(const p of placements)if(intersects(label.bounds,p.bounds))violations.push([label.row.name,'label/'+p.book.id])}
 return {rows,placements,categories,wood,labels,core,levels,height,capacity:capacity(),violations};
}
