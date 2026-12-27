// Portable backup: legacy {books,shelves} is accepted; v2 includes local metadata.
const validId = v => typeof v === 'string' && v.trim().length > 0;
export function validateBackup(input){
 if(!input || typeof input!=='object' || Array.isArray(input))throw Error('備份格式錯誤');
 const {books,shelves}=input;
 if(!Array.isArray(shelves)||!shelves.length||!shelves.every(validId)||new Set(shelves).size!==shelves.length)throw Error('分類格式錯誤或重複');
 if(!Array.isArray(books)||!books.every(b=>b&&typeof b==='object'&&!Array.isArray(b)&&validId(b.id)&&validId(b.title)&&shelves.includes(b.shelf)))throw Error('書籍資料缺少 ID、書名或有效分類');
 if(new Set(books.map(b=>b.id)).size!==books.length)throw Error('書籍 ID 重複');
 const library=structuredClone(input);delete library._hiyoriBackup;
 const meta=input._hiyoriBackup;
 if(meta!==undefined && (!meta||typeof meta!=='object'||meta.schema!==2))throw Error('不支援的備份版本');
 const ids=new Set(books.map(b=>b.id)),recent=Array.isArray(meta?.recent)?meta.recent.filter(r=>r&&ids.has(r.id)&&Number.isFinite(r.at)).slice(0,20):[];
 const slots=[],used=new Set();
 for(const r of Array.isArray(meta?.slots)?meta.slots:[]){
  if(!r||!shelves.includes(r.name)||!Number.isInteger(r.face)||r.face<0||r.face>3||!Number.isInteger(r.level)||r.level<0||r.level>1000)continue;
  const key=r.face+':'+r.level;if(used.has(key))continue;used.add(key);slots.push({name:r.name,face:r.face,level:r.level});
 }
 return {library,recent,slots,legacy:!meta};
}
export function createBackup(library,recent=[],slots=[]){
 return {...structuredClone(library),_hiyoriBackup:{schema:2,recent:structuredClone(recent),slots:structuredClone(slots)}};
}
