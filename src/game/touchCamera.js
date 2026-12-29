// Pointer events arrive separately for each finger. Sample a pair once per
// frame so a pinch can't briefly turn into a pan between the two events.
function measure(points) {
  const [a,b] = points.values();
  if (!b) return {x:a.x, y:a.y, distance:1, angle:0};
  const dx=b.x-a.x, dy=b.y-a.y;
  return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance:Math.max(12,Math.hypot(dx,dy)), angle:Math.atan2(dy,dx)};
}

export function bindTouchCamera(canvas, r, onTap, onDrag) {
  const points = new Map();
  let start, anchor, pose, tap, pending=0;

  function rebase() {
    start=measure(points);
    pose=r.getCameraFocus();
    r.activeCamera.updateMatrixWorld();
    anchor=r.screenToWorld(start.x,start.y);
  }
  function draw() {
    pending=0;
    if (!points.size || r.suspended || r.inMenu) return;
    const m=measure(points);
    const height=pose.height*start.distance/m.distance;
    const delta=m.angle-start.angle;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
    // Filter a little finger wobble when the user only meant to zoom.
    const yaw=pose.yaw + Math.sign(turn)*Math.max(0,Math.abs(turn)-.045);
    r.framePosition(pose.x,pose.z,height,yaw);
    // Pitch changes with zoom. Reproject the terrain below the midpoint,
    // rather than scaling screen distances as if the map were flat.
    for (let i=0;i<2;i++) {
      const hit=r.screenToWorld(m.x,m.y);
      const dx=anchor.x-hit.x, dz=anchor.z-hit.z;
      if (Math.hypot(dx,dz)<.015) break;
      r.framePosition(r.camTarget.x+dx,r.camTarget.z+dz,height,yaw);
    }
  }
  function flush() {
    if (!pending) return;
    cancelAnimationFrame(pending);
    draw();
  }
  function reset() {
    if (pending) cancelAnimationFrame(pending);
    pending=0;
    points.clear();
    tap=null;
  }
  function down(e) {
    if (e.pointerType!=='touch' || r.suspended) return;
    // The mouse drag controller would otherwise also pan on the primary touch.
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    flush();
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    tap=points.size===1 ? {x:e.clientX,y:e.clientY} : null;
    if (!tap) onDrag();
    rebase();
  }
  function move(e) {
    if (!points.has(e.pointerId)) return;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (tap && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6) {
      tap=null;
      onDrag();
    }
    if (!tap && !pending) pending=requestAnimationFrame(draw);
  }
  function up(e) {
    if (!points.has(e.pointerId)) return;
    flush();
    points.delete(e.pointerId);
    if (points.size) rebase();
    else {
      if (tap) onTap();
      reset();
    }
  }
  const controller=new AbortController();
  const options={capture:true, signal:controller.signal};
  canvas.addEventListener('pointerdown',down,options);
  canvas.addEventListener('pointermove',move,options);
  canvas.addEventListener('pointerup',up,options);
  canvas.addEventListener('pointercancel',reset,options);
  canvas.addEventListener('lostpointercapture',e=>{
    if (points.has(e.pointerId)) reset();
  },options);
  window.addEventListener('blur',reset,options);
  return {reset,dispose(){reset();controller.abort();}};
}
