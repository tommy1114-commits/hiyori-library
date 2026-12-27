// Read only unencrypted EPUB cover resources, never ebook contents.
export async function extractEpubCover(file){
 if(file.size>120*1024*1024)throw Error('EPUB 檔案需小於 120 MB。');
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer),decoder=new TextDecoder(),entries=new Map();
 const end=Math.max(0,bytes.length-65557);let e=bytes.length-22;
 for(;e>=end;e--)if(v.getUint32(e,true)===0x06054b50)break;
 if(e<end)throw Error('不是支援的 EPUB ZIP 格式。');
 let n=v.getUint16(e+10,true),i=v.getUint32(e+16,true);if(n>10000)throw Error('檔案項目過多。');
 for(let k=0;k<n;k++){if(i+46>bytes.length||v.getUint32(i,true)!==0x02014b50)throw Error('ZIP 格式錯誤。');const len=v.getUint16(i+28,true),extra=v.getUint16(i+30,true),comment=v.getUint16(i+32,true),name=decoder.decode(bytes.subarray(i+46,i+46+len));entries.set(name,{flags:v.getUint16(i+8,true),method:v.getUint16(i+10,true),size:v.getUint32(i+20,true),raw:v.getUint32(i+24,true),offset:v.getUint32(i+42,true)});i+=46+len+extra+comment;}
 // EPUB encryption marker can be used for fonts as well; conservatively skip all encrypted packages.
 if(entries.has('META-INF/encryption.xml')||entries.has('META-INF/rights.xml'))throw Error('EPUB 含加密或權限標記，不會嘗試解密；請改上傳合法封面圖。');
 async function read(name){let a=entries.get(name);if(!a||a.flags&1||a.raw>10*1024*1024||a.offset+30>bytes.length||v.getUint32(a.offset,true)!==0x04034b50)throw Error('封面不存在、已加密或檔案格式不支援。');let start=a.offset+30+v.getUint16(a.offset+26,true)+v.getUint16(a.offset+28,true);if(start+a.size>bytes.length)throw Error('檔案格式錯誤。');let data=bytes.subarray(start,start+a.size);if(!a.method)return data;if(a.method!==8)throw Error('壓縮格式不支援。');const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let total=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>10*1024*1024){await reader.cancel();throw Error('封面過大。')}parts.push(value)}return new Uint8Array(await new Blob(parts).arrayBuffer())}
 const xml=async name=>{let doc=new DOMParser().parseFromString(decoder.decode(await read(name)),'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('EPUB 中繼資料無法解析。');return doc};
 const root=await xml('META-INF/container.xml'),opf=root.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');if(!opf)throw Error('找不到出版資訊。');const doc=await xml(opf),items=[...doc.getElementsByTagNameNS('*','item')],meta=[...doc.getElementsByTagNameNS('*','meta')].find(x=>x.getAttribute('name')==='cover')?.getAttribute('content');
 const item=items.find(x=>x.getAttribute('properties')?.split(/\s+/).includes('cover-image'))||items.find(x=>x.getAttribute('id')===meta);if(!item)throw Error('EPUB 沒有標示正面封面圖片。');const type=item.getAttribute('media-type');if(!['image/jpeg','image/png','image/webp','image/gif'].includes(type))throw Error('封面格式不支援，請上傳 JPG、PNG 或 WebP。');
 const base=new URL(opf,'https://epub.local/'),url=new URL(item.getAttribute('href'),base);if(url.origin!=='https://epub.local')throw Error('外部封面未讀取。');const path=decodeURIComponent(url.pathname.slice(1)),content=await read(path);
 return new Blob([content],{type})
}
