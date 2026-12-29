// Bounded display-only near edges. Preserve former order and selected priority,
// never allocate full filtered copies or change the canonical graph.
export function selectMapEdges(edges,selected,limit=1800){
 if(!Array.isArray(edges)||!Number.isSafeInteger(limit)||limit<0)throw Error('map edge budget');
 if(limit===0)return [];const primary=[],other=[];
 for(const e of edges){if(e.a===selected||e.b===selected){primary.push(e);if(primary.length===limit)break;}else if(other.length<limit){other.push(e);if(selected===null&&other.length===limit)break;}}
 return [...primary,...other.slice(0,Math.max(0,limit-primary.length))];
}
