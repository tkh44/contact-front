import { BattleRenderer } from './battleRenderer.js';
import { CombatAudio } from './combatAudio.js';
import { createLiveSimulation } from './liveSimulation.js';
import { SIM_TICK_RATE, computeStateHash, stepGameState } from './simCore.js';
import { orchardStress, stressOrders, STRESS_SEED, STRESS_TICKS, STRESS_VIEWS } from './orchardStress.js';

const tickMs=1000/SIM_TICK_RATE;
const phaseTicks=STRESS_TICKS/STRESS_VIEWS.length;
const mean=(n,d)=>d?Math.round(10*n/d)/10:0;
function stats(frames) {
  const times=frames.map(f=>f.ms).sort((a,b)=>a-b);
  const seconds=times.reduce((a,b)=>a+b,0)/1000;
  const average=k=>Math.round(frames.reduce((a,f)=>a+f[k],0)/(frames.length||1));
  return {frames:frames.length,fps:mean(frames.length,seconds),
    p95ms:mean(times[Math.ceil(times.length*.95)-1]||0,1),
    p99ms:mean(times[Math.ceil(times.length*.99)-1]||0,1),
    framesOver25ms:times.filter(t=>t>25).length,
    calls:average('calls'),triangles:average('triangles')};
}

export function openStressDemo(root) {
  document.title='Orchard Vale · Battle benchmark';
  root.dataset.gameScreen='field';
  root.innerHTML=`<div class="game-shell stress-field">
    <div class="game-canvas-host"><canvas id="game-battle-canvas" aria-label="Orchard Vale battle demonstration"></canvas></div>
    <header class="stress-strip">
      <div><small>Orchard Vale &nbsp; / &nbsp; 17 vs 17</small><strong data-status>Preparing battlefield</strong></div>
      <div class="stress-metrics">${['FPS','P95 ms','Draw calls','Triangles'].map(k=>`<div><small>${k}</small><b>—</b></div>`).join('')}</div>
      <a href="?map=orchard">Exit</a>
      <progress max="${STRESS_TICKS}" value="0" aria-label="Battle progress"></progress>
    </header>
    <section class="stress-result" aria-label="Benchmark results" hidden>
      <small>After action &nbsp; / &nbsp; Seed ${STRESS_SEED}</small>
      <h1>Orchard Vale</h1>
      <p data-summary></p>
      <table><thead><tr><th>View</th><th>FPS</th><th>P95 ms</th><th>Draws</th><th>Triangles</th></tr></thead><tbody></tbody></table>
      <p data-run></p>
      <button data-save>Download JSON</button>
    </section>
    <footer class="stress-strip">
      <button data-pause disabled>Pause</button>
      <button data-restart disabled>Restart</button>
      <button data-loop aria-pressed="false">Loop</button>
      <button data-sound aria-pressed="false">Sound</button>
    </footer>
  </div>`;
  const el=s=>root.querySelector(s);
  const status=el('[data-status]'), progress=el('progress'), result=el('.stress-result');
  const pause=el('[data-pause]'), restart=el('[data-restart]'), loop=el('[data-loop]'), sound=el('[data-sound]');
  const values=root.querySelectorAll('.stress-metrics b');
  const canvas=el('canvas');
  let active=true, destroyed=false, running=false, paused=false, looping=false, audible=false;
  let state, worker, audio, raf, repeat, generation=0, pending=false, carry=0, lastTime=0;
  let frames, previousFrame, lastPaint, started, runtime, view, totals, report, workerTicks, interruptions;
  const renderer=new BattleRenderer(canvas,{onFrame},{spectator:true});
  const enabled=()=>active && !document.hidden && !destroyed && running && !paused;
  function onFrame(now,draw) {
    if (!enabled()) return;
    if (previousFrame && now>previousFrame) {
      frames.push({ms:now-previousFrame,view,calls:draw.calls,triangles:draw.triangles});
    }
    previousFrame=now;
    if (now-lastPaint>300) {
      paint(stats(frames.slice(-60)));
      lastPaint=now;
    }
  }

  function paint(s) {
    progress.value=state.tick;
    const label=paused?'Paused':report?'Complete':STRESS_VIEWS[view].name;
    status.textContent=label+' · '+Math.floor(state.tick/SIM_TICK_RATE)+' / 30 s';
    const numbers=[s.fps,s.p95ms,s.calls,s.triangles?(s.triangles/1e6).toFixed(2)+' M':0];
    values.forEach((n,i)=>n.textContent=numbers[i]||'—');
  }

  function frame(index) {
    view=index;
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    renderer.framePosition(0,0,STRESS_VIEWS[index].height*Math.max(1,1.55/aspect),0);
  }

  function suspend() {
    renderer.timeScale=enabled()?1:0;
    audio?.setMuted(!enabled() || !audible);
    if (started) runtime+=performance.now()-started;
    started=enabled()?performance.now():0;
    previousFrame=lastTime=0;
    if (!enabled() && running) {
      interruptions++;
      if (pending) {
        worker?.dispose();
        worker=null;
        pending=false;
        carry+=tickMs;
      }
    }
    if (enabled() && !worker && workerTicks===state.tick) worker=createLiveSimulation(state,null);
  }

  function finish() {
    running=false;
    suspend();
    worker?.dispose();
    worker=null;
    pause.disabled=true;
    restart.textContent='Run again';
    const all=stats(frames);
    report={scenario:'Orchard Vale',seed:STRESS_SEED,ticks:state.tick,hash:computeStateHash(state),
      workerTicks,interruptions,elapsedMs:Math.round(runtime),ticksPerSecond:mean(state.tick*1000,runtime),
      ...totals,width:canvas.width,height:canvas.height,...all,
      views:STRESS_VIEWS.map(({name},i)=>({name,...stats(frames.filter(f=>f.view===i))}))};
    paint(all);
    el('[data-summary]').textContent=`${totals.tracers.toLocaleString()} tracers · ${totals.explosions} explosions · ${report.ticksPerSecond} ticks/s`;
    el('tbody').innerHTML=report.views.map(s=>`<tr><th>${s.name}</th><td>${s.fps}</td><td>${s.p95ms}</td><td>${s.calls}</td><td>${s.triangles.toLocaleString()}</td></tr>`).join('');
    el('[data-run]').textContent=`${canvas.width} × ${canvas.height} · ${workerTicks}/${state.tick} worker ticks · ${report.hash}`;
    result.hidden=false;
    if (looping) repeat=setTimeout(start,3000);
  }

  function accept(next) {
    pending=false;
    state=next;
    for (const e of state.events) {
      if (e.type==='TRACER') totals.tracers++;
      if (e.type==='EXPLOSION') totals.explosions++;
    }
    renderer.consumeEvents(state.events);
    if (audible && audio) {
      const cam=renderer.getCameraFocus();
      audio.setListener(cam.x,cam.z,cam.height,cam.yaw);
      audio.consumeEvents(state.events,state.buildings);
    }
    renderer.syncState(state);
    if (state.done || state.tick>=STRESS_TICKS) return finish();
    if (state.tick%phaseTicks===0) frame(state.tick/phaseTicks);
    advance();
  }

  function advance() {
    if (!enabled() || pending || carry<tickMs) return;
    carry-=tickMs;
    const commands=stressOrders(state);
    if (!worker || worker.failed) return accept(stepGameState(state,commands));
    pending=true;
    worker.step(commands,next=>{workerTicks++;accept(next);},()=>{
      worker=null;
      accept(stepGameState(state,commands));
    });
  }

  function clock(now) {
    if (destroyed) return;
    raf=requestAnimationFrame(clock);
    if (!enabled()) return;
    if (lastTime) carry=Math.min(tickMs*3,carry+Math.max(0,now-lastTime));
    lastTime=now;
    advance();
  }

  async function start() {
    clearTimeout(repeat);
    const token=++generation;
    running=paused=pending=false;
    worker?.dispose();
    worker=null;
    audio?.setMuted(true);
    report=null;
    frames=[];
    totals={tracers:0,explosions:0};
    workerTicks=interruptions=runtime=carry=started=previousFrame=lastTime=lastPaint=0;
    result.hidden=true;
    restart.disabled=pause.disabled=true;
    restart.textContent='Restart';
    pause.textContent='Pause';
    status.textContent='Preparing battlefield';
    progress.value=0;
    values.forEach(n=>n.textContent='—');
    renderer.timeScale=0;
    state=orchardStress();
    renderer.syncState(state,{playerFaction:'orelia'});
    frame(0);
    // Let model uploads and shader compilation settle before sampling.
    let count;
    do {
      count=renderer._gltfPromises.size;
      await Promise.allSettled(renderer._gltfPromises.values());
      await new Promise(requestAnimationFrame);
      if (destroyed || generation!==token) return;
    } while (renderer._modelSettles.length || count!==renderer._gltfPromises.size);
    worker=createLiveSimulation(state,null);
    while (worker && !worker.ready && !worker.failed) {
      await new Promise(requestAnimationFrame);
      if (destroyed || generation!==token) return;
    }
    restart.disabled=pause.disabled=false;
    running=true;
    suspend();
  }

  pause.onclick=()=>{
    paused=!paused;
    pause.textContent=paused?'Resume':'Pause';
    suspend();
    paint(stats(frames.slice(-60)));
  };
  restart.onclick=start;
  loop.onclick=()=>{
    looping=!looping;
    loop.setAttribute('aria-pressed',String(looping));
    clearTimeout(repeat);
    if (looping && report) start();
  };
  sound.onclick=()=>{
    audible=!audible;
    sound.setAttribute('aria-pressed',String(audible));
    if (audible) {
      audio??=new CombatAudio();
      audio.unlock();
    }
    audio?.setMuted(!audible || !enabled());
  };
  el('[data-save]').onclick=()=>{
    if (!report) return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    a.download='orchard-stress-'+report.hash+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  document.addEventListener('visibilitychange',suspend);
  start();
  raf=requestAnimationFrame(clock);
  return {
    getState:()=>state, getRenderer:()=>renderer, getBenchmark:()=>report,
    resize:()=>renderer.resize(),
    setActive(value) {
      active=Boolean(value);
      renderer.suspended=!active;
      if (active) renderer.resize();
      suspend();
    },
    destroy() {
      destroyed=true;
      clearTimeout(repeat);
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange',suspend);
      worker?.dispose();
      audio?.dispose();
      renderer.dispose();
      root.replaceChildren();
    }
  };
}
