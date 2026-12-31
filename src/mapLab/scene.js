// Only one WebGL renderer lives at once. Simulation and control remain in
// this document when moving between the atlas, a battle and its report.
let view3D=null,viewKey='',viewGame=null;
function showScene(){
  if(view3D&&viewKey!==id){
    const previous=view3D;
    previous.dispose();previous.renderer.forceContextLoss?.();previous.canvas.remove();
    view3D=null;viewGame=null;
  }
  if(!view3D){
    const canvas=document.createElement('canvas');
    canvas.className='landscape';
    field.before(canvas);
    try{
      view3D=campaignRenderer(id).mount(canvas,game);
    }catch(error){
      canvas.remove();
      const errorPanel=document.createElement('div');
      errorPanel.className='sceneError';
      const title=document.createElement('h2');
      title.textContent='Battlefield unavailable';
      const note=document.createElement('p');
      note.textContent='Two Bells needs WebGL2. Enable hardware acceleration and reload. Your saved reports are still here.';
      const link=document.createElement('a');link.href='/';link.textContent='Return to Contact Front';
      errorPanel.append(title,note,link);
      document.body.replaceChildren(errorPanel);
      console.error(error);
      throw error;
    }
    viewKey=id;
  }
  view3D.updateLandmarks(game,{convoyEnd,departure});
  view3D.timeScale=playing?rate:0;
  view3D.frame(cx,cz,scale,facing(),width,height);
  const selected=picked().map(u=>u.id);
  if(viewGame!==game||view3D.lastTick!==game.s.tick){
    view3D.syncState(game.s,{playerFaction:'orelia',selectedUnitIds:selected});
    viewGame=game;view3D.lastTick=game.s.tick;
  }else view3D.setSelectedUnits(selected);
  view3D._redraw=true;
}
