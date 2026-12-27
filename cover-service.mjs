const pending=new Map();
export const urlOk=v=>typeof v==='string'&&(/^(https:\/\/|data:image\/(?:png|jpe?g|webp|gif);base64,)/i.test(v)||/^covers\/[\w.-]+$/.test(v));
export function coverState(b){return b.cover?(b.coverStatus==='pending'?'pending':'ready'):b.coverCandidate?'pending':'missing'}
export function hydrateCovers(books,candidates={},cached={}){
 for(const b of books){
  const local=cached[b.googleBookId];if(local&&(b.cover===local.original||b.cover===local.cover)){b.coverOriginalUrl=local.original;b.cover=local.cover;b.coverSource='Google 圖書（已快取原封面）';b.coverSourceUrl=b.url;b.coverStatus='ready';b.coverCheck='原始封面已保存，可同源貼圖';b.coverWidth=local.w;b.coverHeight=local.h;}
  if(b.cover&&!b.coverSource){b.coverSource=b.googleBookId?'Google 圖書原有封面':'既有封面';b.coverStatus=b.coverStatus||'ready'}
  const c=candidates[b.googleBookId];if(!b.cover&&!b.coverCandidate&&c)b.coverCandidate=c;
 }
}
export function imageForTexture(url){
 if(!urlOk(url))return Promise.reject(Error('無可用封面'));
 if(pending.has(url))return pending.get(url);
 const p=(async()=>{
   let src=url,objectUrl='';
   if(!url.startsWith('data:')){
    try{const cache=await globalThis.caches?.open('hiyori-cover-textures-v1');let res=await cache?.match(url);
     if(!res){res=await fetch(url,{mode:'cors',credentials:url.startsWith('covers/')?'same-origin':'omit',signal:AbortSignal.timeout(12000)});if(!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw Error('無法讀取圖片');try{await cache?.put(url,res.clone())}catch{}}
     objectUrl=URL.createObjectURL(await res.blob());src=objectUrl;
    }catch{} 
   }
   try{return await new Promise((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>img.naturalWidth>=40&&img.naturalHeight>=50?resolve(img):reject(Error('圖片太小'));img.onerror=()=>reject(Error('圖片未允許跨來源貼圖'));img.src=src;})}
   finally{if(objectUrl)URL.revokeObjectURL(objectUrl)}
 })();pending.set(url,p);p.catch(()=>pending.delete(url));if(pending.size>64)pending.delete(pending.keys().next().value);return p;
}
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\p{S}]/gu,'');
const authorMatch=(a,b)=>{a=norm(a);b=norm(b);return !!a&&!!b&&(a.includes(b)||b.includes(a))};
const request=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Object.assign(Error('Google Books '+r.status),{status:r.status});return r.json()};
function candidate(v,source,status='pending'){
 const i=v.volumeInfo||{},img=i.imageLinks||{},cover=(img.extraLarge||img.large||img.medium||img.thumbnail||img.smallThumbnail||'').replace(/^http:/,'https:');
 if(!urlOk(cover))return null;
 return {cover,coverStatus:status,coverSource:source,coverSourceUrl:i.infoLink||'https://books.google.com/books?id='+encodeURIComponent(v.id),isbn:(i.industryIdentifiers||[]).find(x=>x.type==='ISBN_13')?.identifier||'',edition:[i.publisher,i.publishedDate].filter(Boolean).join(' · '),pages:i.pageCount||0,title:i.title,author:(i.authors||[]).join('、'),googleId:v.id,coverNote:'請核對語言、版次與封面'};
}
export async function findCover(book){
 let id=book.googleBookId;try{id=id||new URL(book.url).searchParams.get('id')}catch{}
 let lastError;
 if(id){try{const v=await request('https://www.googleapis.com/books/v1/volumes/'+encodeURIComponent(id));const c=candidate(v,'Google Books（相同 Volume ID）','ready');if(c&&v.id===id){await imageForTexture(c.cover);return c}}catch(e){lastError=e;if(e.status===429)throw e}}
 if(book.isbn||book.title){
 const q=book.isbn?'isbn:'+book.isbn:'intitle:'+book.title+' '+(book.author?'inauthor:'+book.author.split(/[（(、]/)[0]:'');
 try{const results=await request('https://www.googleapis.com/books/v1/volumes?maxResults=8&langRestrict=zh&q='+encodeURIComponent(q));
 for(const v of results.items||[]){const i=v.volumeInfo||{},isbnMatch=book.isbn&&(i.industryIdentifiers||[]).some(x=>x.identifier===book.isbn);
 if(!isbnMatch&&!(norm(i.title)===norm(book.title)&&authorMatch((i.authors||[]).join('、'),book.author)))continue;
 const c=candidate(v,isbnMatch?'Google Books（相同 ISBN）':'Google Books（書名與作者相符）',isbnMatch?'ready':'pending');if(!c)continue;
 try{await imageForTexture(c.cover);return c}catch{ return {...c,coverStatus:'pending',coverNote:'圖片可能有 CORS 限制，請核對或上傳正面圖'} }
 }}catch(e){lastError=e;if(e.status===429)throw e}}
 if(lastError)throw lastError;
 return null;
}
