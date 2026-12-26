// UI-only paging. Global identities and order are never edited by paging.
export function pageSlice(rows,requested=0,size=20){
 if(!Array.isArray(rows)||!Number.isSafeInteger(size)||size<1)throw TypeError('一覧の条件が不正です。');
 const pages=Math.max(1,Math.ceil(rows.length/size)),page=Math.min(pages-1,Math.max(0,Number.isSafeInteger(requested)?requested:0));
 const start=page*size,end=Math.min(start+size,rows.length);
 return {page,pages,start,end,total:rows.length,items:rows.slice(start,end)};
}
