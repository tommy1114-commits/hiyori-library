import {Sculpture,PAGE_SIZE} from './scene.js';
import {makePages,seriesOf,planLibrary} from './layout.mjs';
import {validateBackup,createBackup} from './backup.mjs';
import {extractEpubCover} from './epub-cover.mjs';
import {coverState,hydrateCovers,findCover,imageForTexture,urlOk} from './cover-service.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID(),colors=['#345f52','#b85b44','#d2ad64','#536f8b','#514550','#809a78','#ad7653','#3d4b55'];
const initial=window.HIYORI_STARTER;
let data,stored=false,storageIssue=false;try{const raw=localStorage.getItem('hiyori-library-v1');if(raw){const parsed=JSON.parse(raw);if(!Array.isArray(parsed.books)||!Array.isArray(parsed.shelves)||!parsed.shelves.length)throw Error('invalid storage');data=parsed;stored=true}else data=structuredClone(initial)}catch{data=structuredClone(initial);storageIssue=true}
let active='全部',page=0,edit=null,currentCover='',currentLink='',selectedBook=null,scene=null,displayBooks=[],shelfEdit=null,sort='series',currentPages=[],shownFace=null,coverTarget=null,batchRunning=false,batchStop=false,currentCoverSource='';
hydrateCovers(data.books,window.HIYORI_CANDIDATES,window.HIYORI_CACHE);
let savedRows=[];try{savedRows=JSON.parse(localStorage.getItem('hiyori-layout-v2')||'[]');if(!Array.isArray(savedRows))savedRows=[]}catch{};let layoutPlan=null,layoutKey='',lastCategory=null;
let recent=[];try{recent=JSON.parse(localStorage.getItem('hiyori-recent-v1'))||[];if(!Array.isArray(recent))recent=[]}catch{}
function rememberReading(book){if(!book||!safeUrl(book.url))return;recent=[{id:book.id,at:Date.now()},...recent.filter(x=>x.id!==book.id)].slice(0,20);try{localStorage.setItem('hiyori-recent-v1',JSON.stringify(recent))}catch{}renderRecent()}
function renderRecent(){const r=$('recentList');r.replaceChildren();let list=recent.map(x=>({...x,book:data.books.find(b=>b.id===x.id)})).filter(x=>x.book).slice(0,3);if(!list.length){let p=document.createElement('p');p.className='recent-empty';p.textContent='開啟一本書後，這裡會記錄閱讀連結。';r.append(p);return}for(const item of list){let btn=button('',()=>locateBook(item.book));btn.className='recent-item';let title=document.createElement('span'),time=document.createElement('time');title.className='recent-name';title.textContent=item.book.title;time.textContent=new Date(item.at).toLocaleDateString('zh-TW',{month:'2-digit',day:'2-digit'});btn.append(title,time);r.append(btn)}}
function locateBook(b){active=b.shelf;$('search').value='';let pages=makePages(data.books,data.shelves,active,'',sort);page=Math.max(0,pages.findIndex(p=>p.books.some(x=>x.id===b.id)));render(true);showDetail(b)}
function moveSelected(step){let b=selectedBook;if(!b)return;sort='manual';data.layoutManual=true;$('sort').value=sort;let matches=data.books.filter(x=>x.shelf===b.shelf),i=matches.findIndex(x=>x.id===b.id),j=i+step;if(j<0||j>=matches.length)return;let a=data.books.findIndex(x=>x.id===b.id),c=data.books.findIndex(x=>x.id===matches[j].id);[data.books[a],data.books[c]]=[data.books[c],data.books[a]];save();locateBook(b)}

function save(){if(storageIssue){alert('既有本機資料無法讀取。為避免覆寫，請先備份目前畫面，或在另一個瀏覽器使用。');return false}try{localStorage.setItem('hiyori-library-v1',JSON.stringify(data));return true}catch{alert('瀏覽器儲存空間不足，請先備份或使用較小的封面圖片。');return false}}
function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b}
function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}}
function imageUrl(value){return urlOk(value)?value:safeUrl(value)}
function focusShelf(s){page=0;render()}
function thumb(b,cls){const box=document.createElement('div');box.className=cls;box.style.background= /^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#62786d';const txt=document.createElement('span');txt.textContent=b.title.slice(0,14);box.append(txt);if(imageUrl(b.cover)){const img=new Image();img.loading='lazy';img.alt=b.title;img.src=imageUrl(b.cover);img.onload=()=>txt.remove();img.onerror=()=>img.remove();box.append(img)}return box}
const displayLabels={front:'封面朝外',spine:'書脊朝外',stack:'水平放置'};
function updatePresentation(b){$('detailPresentation').value=['front','spine','stack'].includes(b.presentation)?b.presentation:'auto';const mode=layoutPlan?.placements.find(p=>p.book.id===b.id)?.mode||'spine';$('presentationStatus').textContent='目前：'+displayLabels[mode]+' · 變更後自動儲存';}
const drawer=$('drawer');
let panel=null;
function setPanel(next){
 panel=next;
 drawer.hidden=!next;
 drawer.classList.toggle('reading',next==='detail');
 $('tools').hidden=!!next;
 $('drawerHead').hidden=next==='detail';
 $('panelName').textContent=next==='view'?'視角與分類':'我的藏書';
 for(const [name,trigger] of [['library','openLibrary'],['view','openView']]){
  $(name+'Panel').hidden=next!==name;
  $(trigger).setAttribute('aria-expanded',String(next===name));
 }
 if(next)$(next==='detail'?'detailClose':'dismiss').focus({preventScroll:true});
}
function dismissPanel(){
 const previous=panel;
 if(selectedBook)closeDetail();
 setPanel(null);
 $(previous==='view'?'openView':previous==='library'?'openLibrary':'viewport').focus({preventScroll:true});
}
$('openLibrary').onclick=()=>setPanel('library');
$('openView').onclick=()=>setPanel('view');
$('dismiss').onclick=dismissPanel;
$('toList').onclick=()=>{closeDetail();setPanel('library')};
$('focusSelected').onclick=()=>{
 const id=selectedBook?.id;
 dismissPanel();
 if(id)scene?.focusBook(id);
};
$('viewport').addEventListener('pointerdown',()=>{if(panel)dismissPanel()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&panel&&!document.querySelector('dialog[open]'))dismissPanel();
});
$('viewPanel').addEventListener('click',e=>{
 if(e.target.closest('[data-view],#zoneNav button,#fit'))dismissPanel();
});
function showDetail(b,focus=true){
 if($('bookOptions').dataset.book!==String(b.id)){
  $('bookOptions').open=false;
  $('bookOptions').dataset.book=b.id;
 }
 updatePresentation(b);
 selectedBook=b;scene?.select(b.id,focus);$('detailTitle').textContent=b.title;$('detailAuthor').textContent=(b.author||'作者未提供')+(b.sourceStatus?' · '+b.sourceStatus:'');$('detailShelf').textContent=b.shelf;$('detailEdition').textContent=[b.isbn?'ISBN '+b.isbn:'',b.edition,b.coverSource||b.coverCandidate?.coverSource||'封面未匯入',coverState(b)==='pending'?'待確認版本':''].filter(Boolean).join(' · ');$('favorite').textContent=b.favorite?'★ 已喜愛':'☆ 喜愛';$('favorite').setAttribute('aria-pressed',String(!!b.favorite));
 const dc=$('detailCover');dc.replaceChildren();dc.style.background=/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#62786d';const tb=thumb(b,'thumb');tb.style.width='100%';tb.style.height='100%';tb.style.fontSize='13px';dc.append(tb);const link=safeUrl(b.url);$('detailRead').hidden=!link;if(link)$('detailRead').href=link;$('detail').hidden=false;if(panel!=='detail'){setPanel('detail');$('detail').scrollTop=0;}let same=data.books.filter(x=>x.shelf===b.shelf),idx=same.findIndex(x=>x.id===b.id);$('moveUp').disabled=idx<=0;$('moveDown').disabled=idx>=same.length-1; if(matchMedia('(max-width:720px)').matches)$('detail').scrollTop=0;
}
function closeDetail(immediate=false){selectedBook=null;$('detail').hidden=true;if(panel==='detail')setPanel(null);scene?.resetSelection(immediate)}
function bookKey(b){if(b.googleBookId)return 'g:'+b.googleBookId;try{const u=new URL(b.url);if(/(^|\.)google\./.test(u.hostname)&&u.searchParams.get('id'))return 'g:'+u.searchParams.get('id');return 'u:'+u.href}catch{return 'id:'+b.id}}
function merge(incoming){const seen=new Set(data.books.map(bookKey));let n=0;for(const b of incoming.books){let key=bookKey(b);if(seen.has(key))continue;seen.add(key);if(!data.shelves.includes(b.shelf))data.shelves.push(b.shelf);data.books.push({...b,id:data.books.some(x=>x.id===b.id)?uid():b.id||uid()});n++}for(const s of incoming.shelves)if(!data.shelves.includes(s))data.shelves.push(s);hydrateCovers(data.books,window.HIYORI_CANDIDATES,window.HIYORI_CACHE);return n}
function render(rotate=false){
 closeDetail(true);const actual=data.books.filter(b=>!b.demo).length;$('totalCount').textContent=String(actual);$('catCount').textContent=String(data.shelves.length);$('stats').hidden=!storageIssue;$('stats').textContent=storageIssue?'舊資料讀取異常，未覆寫本機收藏。':'';$('clearDemo').hidden=!data.books.some(b=>b.demo);
 const keys=new Set(data.books.map(bookKey));$('seed').hidden=initial.books.every(b=>keys.has(bookKey(b)));
 $('tabs').replaceChildren(...['全部',...data.shelves].map(s=>new Option(s,s)));if(!['全部',...data.shelves].includes(active))active='全部';$('tabs').value=active;
 const q=$('search').value.trim();currentPages=makePages(data.books,data.shelves,active,q,sort);
 const total=Math.max(1,currentPages.length);page=Math.max(0,Math.min(page,total-1));const current=currentPages[page];displayBooks=current?.books||[];const count=currentPages.reduce((n,p)=>n+p.books.length,0);
 const signature=JSON.stringify([data.shelves,data.layoutManual,data.books.map(b=>[b.id,b.shelf,b.title,b.author,b.pages,b.widthMm,b.heightMm,b.coverWidth,b.coverHeight,b.presentation,b.series,b.volume,b.color,b.cover,b.spineCover,b.backCover])]);
 if(signature!==layoutKey){layoutKey=signature;layoutPlan=planLibrary(data.books,data.shelves,{manual:!!data.layoutManual,previous:savedRows});savedRows=layoutPlan.rows.filter(r=>r.name).map(({name,face,level})=>({name,face,level}));try{localStorage.setItem('hiyori-layout-v2',JSON.stringify(savedRows))}catch{};scene?.setLibrary(data.books,data.shelves,{manual:!!data.layoutManual,previous:savedRows})}
 $('pageInfo').textContent=count+' 本 · '+(page+1)+' / '+total;$('exhibitCount').textContent=(layoutPlan?.placements.length||0)+' 本 · 約 '+(layoutPlan?.capacity||200)+' 本容量';$('zoneTitle').textContent=active==='全部'?'全館 · '+(layoutPlan?.levels||5)+' 層 / 四面':active+' · '+data.books.filter(b=>b.shelf===active).length+' 本';$('prev').disabled=page===0;$('next').disabled=page>=total-1;$('empty').hidden=!!displayBooks.length;$('bookList').replaceChildren();
 const nav=$('zoneNav');nav.replaceChildren();for(const shelf of ['全部',...data.shelves]){let n=shelf==='全部'?data.books.length:data.books.filter(b=>b.shelf===shelf).length;let b=button(shelf,()=>{active=shelf;page=0;lastCategory=null;render(true)});b.className='key mini';b.setAttribute('aria-pressed',String(active===shelf));let label=document.createElement('span');label.textContent=n;b.append(label);nav.append(b)}
 for(const book of displayBooks){let b=button('',()=>showDetail(book));b.className='list-book';b.ondblclick=()=>scene?.focusBook(book.id);b.append(thumb(book,'thumb'));let meta=document.createElement('div'),name=document.createElement('span'),by=document.createElement('span');meta.className='meta';name.className='name';name.textContent=book.title;by.className='by';by.textContent=book.author||book.shelf;meta.append(name,by);b.append(meta);$('bookList').append(b)}
 if(lastCategory!==active){scene?.focusCategory(active);lastCategory=active;}$('bookList').scrollTop=0;renderRecent();if($('manager').open)renderShelves();renderCoverSummary();
}
function renderShelves(){const list=$('shelfList');list.replaceChildren();for(const s of data.shelves){const row=document.createElement('div');row.className='shelf-row';const title=document.createElement('span'),count=document.createElement('span');title.className='shelf-text';title.textContent=s;count.className='shelf-count';const n=data.books.filter(b=>b.shelf===s).length;count.textContent=n+' 本';const rename=button('改名',()=>editShelf(s)),del=button('刪除',()=>{if(n)return alert('請先搬移此分類的書籍。');if(data.shelves.length<=1)return alert('至少保留一個分類。');if(confirm('刪除空分類「'+s+'」？')){data.shelves=data.shelves.filter(x=>x!==s);if(active===s)active='全部';save();render()}});rename.className=del.className='key mini';del.disabled=n>0||data.shelves.length<=1;row.append(title,count,rename,del);list.append(row)}}
function openManager(){if(!$('manager').open)$('manager').showModal();$('shelfForm').hidden=true;renderShelves()}
function editShelf(s=null){shelfEdit=s;$('shelfForm').hidden=false;$('shelfName').value=s||'';$('shelfName').focus()}
$('shelfForm').onsubmit=e=>{e.preventDefault();let n=$('shelfName').value.trim();if(!n)return;if(data.shelves.includes(n)&&n!==shelfEdit)return alert('已有同名分類。');if(shelfEdit){data.shelves=data.shelves.map(s=>s===shelfEdit?n:s);data.books.forEach(b=>{if(b.shelf===shelfEdit)b.shelf=n});if(active===shelfEdit)active=n}else{data.shelves.push(n);active=n;page=0}save();$('shelfForm').hidden=true;render()};
$('shelfCancel').onclick=()=>$('shelfForm').hidden=true;
function preview(){const p=$('preview');p.replaceChildren();if(imageUrl(currentCover)){const img=new Image();img.src=imageUrl(currentCover);img.alt='封面預覽';img.onerror=()=>{p.textContent='封面無法載入，可以上傳封面圖。'};p.append(img)}}
function openBook(b=null,s=null){edit=b?.id||null;currentCover=b?.cover||'';currentCoverSource=b?.coverSource||'';currentLink=b?.url||'';$('bookForm').reset();$('modalTitle').textContent=b?'藏書詳情':'新增藏書';$('links').value=currentLink;$('title').value=b?.title||'';$('author').value=b?.author||'';$('cover').value=/^https?:/.test(currentCover)?currentCover:'';$('shelf').replaceChildren(...data.shelves.map(s=>new Option(s,s)));$('shelf').value=b?.shelf||s||(active==='全部'?data.shelves[0]:active);$('pages').value=b?.pages||'';$('display').value=b?.presentation||'auto';for(const field of ['isbn','edition','series','volume','widthMm','heightMm','backCover','spineCover'])$(field).value=b?.[field]||'';$('color').value=b?.color||colors[data.books.length%colors.length];$('message').textContent='';$('deleteBook').hidden=!b;$('readLink').hidden=!safeUrl(currentLink);if(safeUrl(currentLink))$('readLink').href=safeUrl(currentLink);preview();$('modal').showModal()}
function parseGoogle(raw){let u;try{u=new URL(raw)}catch{throw Error('請貼上完整 Google 圖書網址。')}if(!(/(^|\.)google\.(com|com\.tw|co\.jp|co\.uk)$/.test(u.hostname)))throw Error('請貼上 Google Play 圖書或 Google Books 的網址。');const id=u.searchParams.get('id')||u.pathname.match(/\/books\/edition\/[^/]+\/([^/]+)/)?.[1];if(!id)throw Error('找不到書籍 ID，請使用單本書籍的商品或閱讀連結。');return {id,url:u.href}}
async function fetchBook(raw){const {id,url}=parseGoogle(raw); const response=await fetch('https://www.googleapis.com/books/v1/volumes/'+encodeURIComponent(id),{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Google 未提供此書資料（'+response.status+'）。');const j=await response.json(),v=j.volumeInfo;if(!v?.title)throw Error('沒有可用的書名。');return {title:v.title,author:(v.authors||[]).join('、'),cover:(v.imageLinks?.large||v.imageLinks?.medium||v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),pages:v.pageCount||200,url,shelf:$('shelf').value,display:'front',color:colors[data.books.length%colors.length]}}
$('lookup').onclick=async()=>{const list=$('links').value.trim().split(/\s+/).filter(Boolean);if(!list.length)return $('message').textContent='請先貼上單本書籍連結。';$('lookup').disabled=true;try{if(list.length===1){const b=await fetchBook(list[0]);$('title').value=b.title;$('author').value=b.author;$('cover').value=b.cover;$('pages').value=b.pages;currentCover=b.cover;currentCoverSource='Google Books';currentLink=b.url;preview();$('message').textContent='已取得書籍資料，可修改後放入書櫃。'}else{let added=0,errors=[];for(const url of list){$('message').textContent='正在匯入 '+(added+errors.length+1)+' / '+list.length;try{const b=await fetchBook(url);if(!data.books.some(x=>x.url===b.url)){data.books.push({...b,id:uid(),addedAt:Date.now()});added++}else errors.push(url+'（已存在）')}catch(e){errors.push(url+'（無法擷取）')}}save();render();$('message').textContent='已加入 '+added+' 本。'+(errors.length?'未匯入 '+errors.length+' 本，可逐一手動新增。':'');$('links').value=errors.map(e=>e.split('（')[0]).join('\n')}}catch(e){$('message').textContent=e.message+' 可手動填入書名、作者及封面後儲存。';try{currentLink=parseGoogle(list[0]).url}catch{}}finally{$('lookup').disabled=false}};
$('cover').oninput=()=>{currentCover=$('cover').value;currentCoverSource='使用者提供網址';preview()};
async function uploadCover(blob,source){
 const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();const d=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*d));c.height=Math.max(1,Math.round(img.naturalHeight*d));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);currentCover=c.toDataURL('image/jpeg',.78);currentCoverSource=source;$('cover').value='';preview();$('message').textContent='封面已讀取，請確認並儲存書籍。'}finally{URL.revokeObjectURL(url)}
}
$('coverUpload').onchange=async()=>{const f=$('coverUpload').files[0];if(!f)return;try{if(f.size>12e6)throw Error('請使用小於 12 MB 的圖片。');await uploadCover(f,'使用者上傳')}catch(e){$('message').textContent=e.message}};
$('epubUpload').onchange=async()=>{const f=$('epubUpload').files[0];if(!f)return;$('message').textContent='正在讀取 EPUB 內嵌封面…';try{await uploadCover(await extractEpubCover(f),'使用者提供的未加密 EPUB')}catch(e){$('message').textContent=e.message}};
$('bookForm').onsubmit=e=>{e.preventDefault();const raw=$('links').value.trim();const url=raw&&!/\s/.test(raw)?safeUrl(raw):currentLink;const b={id:edit||uid(),title:$('title').value.trim(),author:$('author').value.trim(),cover:currentCover,url,shelf:$('shelf').value,presentation:$('display').value,pages:+$('pages').value||undefined,color:$('color').value,isbn:$('isbn').value.trim(),edition:$('edition').value.trim(),series:$('series').value.trim(),volume:+$('volume').value||undefined,widthMm:+$('widthMm').value||undefined,heightMm:+$('heightMm').value||undefined,backCover:$('backCover').value,spineCover:$('spineCover').value};if(!b.title)return;const old=data.books.find(x=>x.id===edit);if(old?.color!==b.color&&old)b.spineColorCustom=true;if(b.cover!==old?.cover){b.coverStatus=b.cover?'ready':'missing';b.coverSource=currentCoverSource||(b.cover?.startsWith('data:')?'使用者上傳':'使用者提供');b.coverCandidate=null;b.coverWidth=undefined;b.coverHeight=undefined;b.coverCheck='';b.coverSourceUrl='';b.coverOriginalUrl=''}if(edit){data.books=data.books.map(x=>x.id===edit?{...x,...b,demo:false}:x)}else data.books.push({...b,addedAt:Date.now()});save();render();$('modal').close()};
$('deleteBook').onclick=()=>{if(confirm('移除這本書？')){data.books=data.books.filter(b=>b.id!==edit);save();render();$('modal').close()}};
$('close').onclick=()=>$('modal').close();$('add').onclick=()=>openBook();$('search').oninput=()=>{page=0;render()};$('tabs').onchange=()=>{active=$('tabs').value;page=0;render(true)};$('sort').onchange=()=>{sort=$('sort').value;page=0;render(true)};$('newShelf').onclick=()=>{openManager();editShelf()};$('management').onclick=openManager;$('managerClose').onclick=()=>$('manager').close();$('manageShelf').onclick=()=>editShelf();
$('detailPresentation').onchange=()=>{const b=selectedBook;if(!b)return;const old=b.presentation;b.presentation=$('detailPresentation').value;if(!save()){if(old===undefined)delete b.presentation;else b.presentation=old;updatePresentation(b);return}render();showDetail(b,true);};
$('detailRead').onclick=()=>rememberReading(selectedBook);$('readLink').onclick=()=>rememberReading(data.books.find(b=>b.id===edit));$('moveUp').onclick=()=>moveSelected(-1);$('moveDown').onclick=()=>moveSelected(1);
$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};$('detailClose').onclick=dismissPanel;$('detailEdit').onclick=()=>{let b=selectedBook;closeDetail();if(b)openBook(b)};$('turn').onclick=()=>{if(scene?.motion)scene.setAuto(!scene.auto);else if(scene){scene.setMotion(true);$('motion').setAttribute('aria-pressed','true');scene.setAuto(true)}};$('motion').onclick=()=>{if(!scene)return;scene.setMotion(!scene.motion);$('motion').setAttribute('aria-pressed',String(scene.motion))};$('fit').onclick=()=>{closeDetail(true);scene?.reset()};$('zoomIn').onclick=()=>scene?.zoom(.85);$('zoomOut').onclick=()=>scene?.zoom(1.18);
$('clearDemo').onclick=()=>{if(confirm('移除所有示範書籍，保留自己新增的書籍？')){data.books=data.books.filter(b=>!b.demo);save();render()}};
$('seed').onclick=()=>{if(confirm('加入先前擷取的 168 本 Google 圖書？已有的書與分類會完整保留。')){const n=merge(initial);save();render();alert('已新增 '+n+' 本書。')}};
$('backup').onclick=()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(createBackup(data,recent,savedRows),null,2)],{type:'application/json'}));a.href=url;a.download='hiyori-bookshelf.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('restoreBackup').onclick=()=>$('restoreFile').click();
$('restoreFile').onchange=async()=>{
 const file=$('restoreFile').files[0];if(!file)return;
 try{
  const restored=validateBackup(JSON.parse(await file.text()));
  if(!confirm('完整還原 '+restored.library.books.length+' 本書籍（'+restored.library.shelves.length+' 個分類）？這將取代此網址目前的藏書與排列設定。若需保留現有資料，請取消並先下載備份。'+(restored.legacy?'\n舊版備份沒有最近閱讀及分類區域位置紀錄。':'')))return;
  // Do not clear existing data before a successful write. The primary write is atomic.
  try{localStorage.setItem('hiyori-library-v1',JSON.stringify(restored.library))}catch{alert('無法儲存還原資料，原有藏書未被清除。請確認瀏覽器儲存空間。');return}
  try{localStorage.setItem('hiyori-recent-v1',JSON.stringify(restored.recent));localStorage.setItem('hiyori-layout-v2',JSON.stringify(restored.slots))}
  catch{alert('藏書已還原，但最近閱讀或分類位置未能完整儲存。')}
  location.reload();
 }catch(e){alert('無法還原備份：'+e.message)}
 finally{$('restoreFile').value=''}
};
$('importBackup').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const incoming=JSON.parse(await $('file').files[0].text());if(!Array.isArray(incoming.shelves)||!incoming.shelves.length||!incoming.shelves.every(x=>typeof x==='string')||!Array.isArray(incoming.books)||!incoming.books.every(b=>typeof b.title==='string'&&incoming.shelves.includes(b.shelf)))throw Error();if(confirm('將 '+incoming.books.length+' 本書合併至目前書櫃？既有書目與資料不會被覆蓋。')){const n=merge(incoming);active='全部';page=0;save();render();alert('已加入 '+n+' 本新書。')}}catch{alert('不是有效的書櫃備份。')}finally{$('file').value=''}};
try{scene=new Sculpture($('viewport'),{onSelect:b=>showDetail(b,false),onMode:mode=>{for(const el of document.querySelectorAll('[data-view]'))el.setAttribute('aria-pressed',String(el.dataset.view===mode))},onAuto:v=>{$('turn').setAttribute('aria-pressed',String(v));$('turn').querySelector('span').textContent=v?'停止旋轉':'自動旋轉'},onReady:()=>{$('loading').hidden=true},onError:()=>{$('loading').textContent='此裝置暫時無法使用 WebGL，仍可在藏書清單管理與閱讀。';$('loading').hidden=false;for(const id of ['turn','motion','fit','zoomIn','zoomOut','panoramaMode','shelfMode','bookMode'])$(id).disabled=true;$('dial').setAttribute('aria-disabled','true')}});$('motion').setAttribute('aria-pressed',String(scene.motion))}catch(e){console.error(e);$('loading').textContent='3D 場景無法初始化，仍可使用藏書清單。'}
$('panoramaMode').onclick=()=>{closeDetail(true);scene?.reset()};$('shelfMode').onclick=()=>scene?.focusShelf();$('bookMode').onclick=()=>scene?.focusBook(selectedBook?.id||displayBooks[0]?.id);
function updateTelemetry(){const t=scene?.telemetry();if(!t){$('angleValue').textContent='—°';$('zoomValue').textContent='—%';return}let angle=Math.round(t.angle)%360;$('angleValue').textContent=String(angle).padStart(3,'0')+'°';$('zoomValue').textContent=Math.round(t.zoom)+'%';$('dial').style.setProperty('--angle',t.angle+'deg');$('dial').setAttribute('aria-valuenow',String(angle));$('dial').setAttribute('aria-valuetext',angle+' 度')}
const dial=$('dial');let dialPointer=null;
function pointerAngle(e){let r=dial.getBoundingClientRect();return (Math.atan2(e.clientX-(r.left+r.width/2),-(e.clientY-(r.top+r.height/2)))*180/Math.PI+360)%360}
dial.addEventListener('pointerdown',e=>{if(!scene?.telemetry())return;e.preventDefault();closeDetail(true);dialPointer=e.pointerId;dial.setPointerCapture(e.pointerId);scene.setAngle(pointerAngle(e));updateTelemetry()});
dial.addEventListener('pointermove',e=>{if(e.pointerId!==dialPointer)return;scene?.setAngle(pointerAngle(e));updateTelemetry()});
for(const type of ['pointerup','pointercancel','lostpointercapture'])dial.addEventListener(type,()=>{dialPointer=null});
dial.addEventListener('keydown',e=>{const t=scene?.telemetry();if(!t)return;let delta={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5,PageDown:-15,PageUp:15}[e.key];if(delta!==undefined||e.key==='Home'||e.key==='End'){e.preventDefault();closeDetail(true);scene.setAngle(e.key==='Home'?0:e.key==='End'?359:(t.angle+delta+360)%360);updateTelemetry()}});

function coverStats(target){const counts={ready:0,pending:0,missing:0};for(const b of data.books)counts[coverState(b)]++;target.replaceChildren();for(const [key,label] of [['ready','已有封面'],['pending','待確認'],['missing','缺少封面']]){let el=document.createElement('div');el.className='cover-stat '+key;let num=document.createElement('b'),name=document.createElement('span');num.textContent=counts[key];name.textContent=label;el.append(num,name);target.append(el)}}
function renderCoverSummary(){coverStats($('coverSummary'));if($('coverManager').open)renderCoverManager()}
function openCoverManager(book=null){coverTarget=book?.id||null;$('coverFilter').value='all';if(!$('coverManager').open)$('coverManager').showModal();renderCoverManager()}
function renderCoverManager(){
 coverStats($('coverManagerStats'));const rows=$('coverRows'),filter=$('coverFilter').value;rows.replaceChildren();let books=data.books.filter(b=>(!coverTarget||b.id===coverTarget)&&(filter==='all'||coverState(b)===filter));
 if(coverTarget){let all=button('顯示全部藏書',()=>{coverTarget=null;renderCoverManager()});all.className='key mini';rows.append(all)}
 for(const book of books){const row=document.createElement('div');row.className='cover-row';
 const candidate=book.coverCandidate;row.append(thumb(!book.cover&&candidate?{...book,cover:candidate.cover}:book,'thumb'));
 const meta=document.createElement('div'),title=document.createElement('strong'),line=document.createElement('small'),actions=document.createElement('div');actions.className='row-actions';title.textContent=book.title;line.textContent=[book.author,book.isbn?'ISBN '+book.isbn:'',book.edition,book.coverSource||candidate?.coverSource||'尚無來源',({ready:'已有封面',pending:'待確認',missing:'缺少封面'})[coverState(book)],book.coverCheck||''].filter(Boolean).join(' · ');meta.append(title,line);
 if(candidate){const note=document.createElement('small');note.className='candidate-tag';note.textContent=(candidate.coverNote||'待確認')+' ';const source=safeUrl(candidate.coverSourceUrl);if(source){const a=document.createElement('a');a.href=source;a.target='_blank';a.rel='noopener noreferrer';a.textContent='來源頁';note.append(a)}if(imageUrl(candidate.cover)){const a=document.createElement('a');a.href=imageUrl(candidate.cover);a.target='_blank';a.rel='noopener noreferrer';a.textContent=' 查看候選圖';note.append(a)}meta.append(note);
 const apply=button('採用候選',()=>{if(!confirm('請確認此封面是你的繁中版本。若來源為商品立體照片，建議改用正面平圖。採用？'))return;applyCover(book,candidate,true);save();render();renderCoverManager()});apply.className='key mini primary';actions.append(apply)}
 const source=safeUrl(book.coverSourceUrl);if(source){let a=document.createElement('a');a.href=source;a.target='_blank';a.rel='noopener noreferrer';a.textContent='封面來源';meta.append(a)}
 const search=button('搜尋',async()=>{search.disabled=true;$('coverProgress').textContent='查找 '+book.title;try{const c=await findCover(book);if(c){if(c.coverStatus==='ready'&&!book.cover)applyCover(book,c);else book.coverCandidate=c;save();$('coverProgress').textContent='已取得資料：'+book.title}else $('coverProgress').textContent='未找到可靠匹配，可手動補圖。'}catch(e){$('coverProgress').textContent='查找失敗：'+e.message+'；原封面未變更。'}finally{render();renderCoverManager()}});
 search.className='key mini';search.disabled=batchRunning;const editBtn=button('更換',()=>openBook(book));editBtn.className='key mini';actions.append(search,editBtn);row.append(meta,actions);rows.append(row)
 }
}
function applyCover(book,c,confirmed=false){const {cover,coverSource,coverSourceUrl,coverOriginalUrl,coverNote,isbn,edition,pages}=c;Object.assign(book,{cover,coverSource,coverSourceUrl,coverOriginalUrl,coverNote,coverStatus:'ready',coverCandidate:null});if(!book.isbn&&isbn)book.isbn=isbn;if(!book.edition&&edition)book.edition=edition;if(!book.pages&&pages)book.pages=pages}
$('coverManagerOpen').onclick=()=>openCoverManager();$('coverManagerClose').onclick=()=>$('coverManager').close();$('coverFilter').onchange=()=>{coverTarget=null;renderCoverManager()};$('detailCoverManage').onclick=()=>openCoverManager(selectedBook);
$('favorite').onclick=()=>{if(!selectedBook)return;selectedBook.favorite=!selectedBook.favorite;save();$('favorite').textContent=selectedBook.favorite?'★ 已喜愛':'☆ 喜愛';$('favorite').setAttribute('aria-pressed',String(!!selectedBook.favorite))};
$('stopCovers').onclick=()=>{batchStop=true;$('coverProgress').textContent='正在停止，已取得的資料會保留。'};
$('auditCovers').onclick=async()=>{if(batchRunning)return;batchRunning=true;batchStop=false;$('auditCovers').disabled=true;$('batchCovers').disabled=true;$('stopCovers').disabled=false;const books=data.books.filter(b=>b.cover);let passed=0,failed=0,done=0;for(const b of books){if(batchStop)break;$('coverProgress').textContent='檢查 '+(done+1)+'/'+books.length+'：'+b.title;try{await imageForTexture(b.cover);b.coverCheck='可用於 3D 貼圖';passed++}catch{b.coverCheck='3D 貼圖不可讀取（可能為 CORS）';failed++}done++;if(done%4===0)renderCoverManager()}save();batchRunning=false;$('auditCovers').disabled=false;$('batchCovers').disabled=false;$('stopCovers').disabled=true;$('coverProgress').textContent='貼圖檢查：可讀取 '+passed+' 本／無法讀取 '+failed+' 本／未檢查 '+(books.length-done)+' 本。原圖未被更換。';renderCoverManager()};
$('batchCovers').onclick=async()=>{if(batchRunning)return;const list=data.books.filter(b=>!b.cover&&!b.coverCandidate);if(!list.length){$('coverProgress').textContent='沒有需要搜尋的缺封面書籍。候選可逐一確認。';return}
 batchRunning=true;batchStop=false;$('batchCovers').disabled=true;$('auditCovers').disabled=true;$('stopCovers').disabled=false;let ready=0,pending=0,miss=0,done=0;
 try{for(const b of list){if(batchStop)break;$('coverProgress').textContent='查找 '+(done+1)+'/'+list.length+'：'+b.title;try{let c=await findCover(b);if(c){if(c.coverStatus==='ready'){applyCover(b,c);ready++}else{b.coverCandidate=c;pending++}save()}else miss++}catch(e){miss++;if(e.status===429){$('coverProgress').textContent='Google Books 額度限制，請稍後重試。已取得資料已保留。';batchStop=true;done++;break}}done++;await new Promise(r=>setTimeout(r,350));if(done%4===0)renderCoverManager()}
 }finally{batchRunning=false;$('batchCovers').disabled=false;$('auditCovers').disabled=false;$('stopCovers').disabled=true;$('coverProgress').textContent=(batchStop?'已停止':'批次完成')+'：取得 '+ready+'、候選 '+pending+'、未取得 '+miss+' 本；尚未查詢 '+Math.max(0,list.length-done)+' 本。';render();renderCoverManager()}
};

setInterval(updateTelemetry,80);render();updateTelemetry();if(!stored&&!storageIssue)save();
