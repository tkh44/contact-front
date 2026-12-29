import { groundOrder } from './movementPreview.js';
import { orderProblems } from './commandPlan.js';
import { projectRoutes } from './simCore.js';

// Only ground legs are relocatable. A click that also boards infantry,
// directs covering fire or assigns several positions stays atomic.
export function groundLeg(plan,index) {
  const group=plan.group(index);
  const cmd=group[0];
  return group.length===1 && cmd.cmd==='ORDER_UNITS' && !cmd.targetUnitId &&
    !cmd.buildingId && ['MOVE','FAST_MOVE','ATTACK_MOVE','SNEAK','ASSAULT'].includes(cmd.orderType) &&
    Number.isFinite(cmd.x) && Number.isFinite(cmd.z) ? cmd : null;
}

export function relocate(plan,state,edit,x,z) {
  const {index,original}=edit;
  if (!original || groundLeg(plan,index)!==original || !Number.isFinite(x) || !Number.isFinite(z))
    return 'That plan has changed. Choose a waypoint again.';
  const start=plan.starts[index];
  const cmd={...original,x,z};
  delete cmd.objectiveId;
  delete cmd.footOnly;
  const next=groundOrder(state,cmd);
  const rejected=new Map();
  projectRoutes(state,plan.commands.slice(0,start),rejected,next);
  if (rejected.size) return orderProblems[rejected.values().next().value] || 'Choose reachable ground.';
  // Replace by identity to invalidate the cached projections in both views.
  plan.commands[start]=next;
  return '';
}

export function showOrderEditor(root,plan,state,{move,remove,name,orderName}) {
  const doc=root.ownerDocument;
  const dialog=doc.createElement('dialog');
  dialog.className='order-editor';
  dialog.setAttribute('aria-label','Planned orders');
  dialog.innerHTML='<header><h2>Planned orders</h2><button type="button" autofocus>Done</button></header>'+
    '<p>Shift + right-click adds a waypoint. Move a ground order or remove a whole command.</p><ol></ol>';
  const close=()=>{dialog.close();dialog.remove();};
  dialog.querySelector('button').onclick=close;
  dialog.oncancel=()=>dialog.remove();
  const list=dialog.querySelector('ol');
  function render() {
    list.replaceChildren();
    plan.starts.forEach((_,i)=>{
      const group=plan.group(i), cmd=group[0];
      if (!cmd) return;
      const ids=new Set(group.flatMap(c=>c.unitIds || []));
      const units=state.units.filter(u=>ids.has(u.id));
      const row=doc.createElement('li');
      row.innerHTML='<div><strong></strong><small></small></div>';
      const action=cmd.flight==='strafe' ? 'Strafe' : cmd.flight==='jet' ? 'Airstrike' : orderName(String(cmd.orderType || cmd.strikeKind || cmd.cmd));
      row.querySelector('strong').textContent=(i+1)+' · '+action+(group.length>1?' + '+(group.length-1)+' linked':'');
      const pos=Number.isFinite(cmd.x) && Number.isFinite(cmd.z) ? Math.round(cmd.x)+', '+Math.round(cmd.z) : '';
      row.querySelector('small').textContent=[units.map(name).join(', '),pos,cmd.queue?'Queued':''].filter(Boolean).join(' · ');
      const button=(label,fn)=>{
        const b=doc.createElement('button');
        b.type='button';
        b.textContent=label;
        b.onclick=fn;
        row.append(b);
      };
      const original=groundLeg(plan,i);
      if (original) button('Move',()=>{close();move({index:i,original});});
      button('Remove',()=>{
        remove(i);
        if (!plan.starts.length) return close();
        render();
        list.children[Math.min(i,plan.starts.length-1)].lastChild.focus();
      });
      list.append(row);
    });
  }
  render();
  root.append(dialog);
  dialog.showModal();
}
