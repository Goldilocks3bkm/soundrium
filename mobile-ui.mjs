// Optional presentation-only installer. Moves existing buttons; preserves IDs,
// handlers, hidden/disabled state, ownership and semantics.
export function installMobileProjectMenu(root=document){
 const parent=root.querySelector('.project-actions');if(!parent||parent.querySelector('#projectMore'))return null;
 const more=root.createElement('details'),summary=root.createElement('summary'),body=root.createElement('div');
 more.id='projectMore';summary.textContent='その他';body.id='projectMoreBody';
 more.append(summary,body);
 // Keep scale, recording layers, score and running stop immediately accessible.
 // Dynamic growth/return/micro-overlay buttons are never hidden in the drawer.
 for(const id of ['compareBtn','appearanceBtn','backupBtn']){const b=parent.querySelector('#'+id);if(b)body.append(b);}
 const score=parent.querySelector('#scoreBtn');if(score)score.insertAdjacentElement('afterend',more);else parent.prepend(more);
 const mq=matchMedia('(max-width:480px) and (min-height:501px)');
 const fit=()=>{if(parent.dataset.polish!=='true')more.open=!mq.matches;};fit();
 mq.addEventListener?.('change',fit);
 body.addEventListener('click',e=>{if(mq.matches&&e.target.closest('button')&&!e.target.closest('button').disabled)more.open=false;});
 return {destroy(){mq.removeEventListener?.('change',fit);for(const b of [...body.children])parent.insertBefore(b,more);more.remove();}};
}
