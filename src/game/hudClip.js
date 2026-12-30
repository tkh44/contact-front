// Canvas expands every dash before clipping. An officer behind the camera can
// otherwise produce kilometres of dashes on a screen with no visible circle.
// Clip in homogeneous coordinates so a segment crossing the eye stays on its
// correct side. Extra margin keeps synthetic polygon edges outside the canvas.
const planes = [
  p=>p[3]+p[2], p=>1.06*p[3]+p[0], p=>1.06*p[3]-p[0],
  p=>1.06*p[3]+p[1], p=>1.06*p[3]-p[1]
];
function intersect(a,b,da,db) {
  const t=da/(da-db);
  return a.map((x,i)=>x+(b[i]-x)*t);
}

export function hudPath(ctx,points,closed=false) {
  ctx.beginPath();
  if (!points.length) return;
  const first=points[0];
  // Preserve complete nearby routes and dash phase through ordinary pans.
  // Only extreme projections or a camera crossing need geometric clipping.
  if (!first.clip || points.every(p=>p.visible && Math.abs(p.clip[0])<=3*p.clip[3] &&
      Math.abs(p.clip[1])<=3*p.clip[3])) {
    ctx.moveTo(first.x,first.y);
    for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x,points[i].y);
    if (closed) ctx.closePath();
    return;
  }
  const {width,height}=first;
  function plot(p,join) {
    const x=(1+p[0]/p[3])*width/2, y=(1-p[1]/p[3])*height/2;
    if (join) ctx.lineTo(x,y);
    else ctx.moveTo(x,y);
  }
  if (closed) {
    // Keep the clipped fill even when the perimeter surrounds the viewport.
    let polygon=points.map(p=>p.clip);
    for (const plane of planes) {
      if (!polygon.length) return;
      const out=[];
      let a=polygon.at(-1), da=plane(a);
      for (const b of polygon) {
        const db=plane(b);
        if ((da>=0)!==(db>=0)) out.push(intersect(a,b,da,db));
        if (db>=0) out.push(b);
        a=b;
        da=db;
      }
      polygon=out;
    }
    polygon.forEach(plot);
    if (polygon.length) ctx.closePath();
    return;
  }
  let last;
  segments: for (let i=1;i<points.length;i++) {
    let a=points[i-1].clip,b=points[i].clip;
    for (const plane of planes) {
      const da=plane(a),db=plane(b);
      if (da<0 && db<0) continue segments;
      if (da<0) a=intersect(a,b,da,db);
      else if (db<0) b=intersect(a,b,da,db);
    }
    if (last!==a) plot(a,false);
    plot(b,true);
    last=b;
  }
}
