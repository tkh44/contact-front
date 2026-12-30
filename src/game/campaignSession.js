// A campaign owns a single field checkpoint, independent of skirmish saves.
// Only a launch from headquarters may advance the timeline. Imported replays,
// practice forks and the post-battle viewer never get a write handle.
import { campaignOptions, finishCampaign, missionDefs, readCampaign, writeCampaign } from './campaign.js';
import { validateCheckpoint } from './soloSave.js';

const slot = 'contact-front.relief.field.v1';
const launchKey = 'contact-front.relief.transfer';

export function fieldSave(storage) {
  try {
    const data = JSON.parse(storage.getItem(slot));
    if (!data || typeof data.revision !== 'string' || typeof data.id !== 'string' ||
        !Number.isInteger(data.chapter) || !missionDefs[data.chapter]) return null;
    if (data.checkpoint === null && data.tick === 0) return data;
    if (data.checkpoint?.history?.initialOpts?.campaign?.chapter === data.chapter &&
        data.checkpoint.tick === data.tick) return data;
  } catch { /* HQ also works without storage, but cannot launch. */ }
  return null;
}

export function transferMission(session, map, revision, chapter, resume) {
  const url = new URL(window.location.href);
  url.searchParams.set('map',map);
  url.searchParams.set('campaign','hq');
  url.hash = 'play';
  session.setItem(launchKey, JSON.stringify({map,revision,chapter,resume}));
  return url.href;
}

export function takeTransfer(session, map) {
  const raw = session.getItem(launchKey);
  if (!raw) return null;
  session.removeItem(launchKey);
  const request = JSON.parse(raw);
  return request?.map === map ? request : null;
}

export function openMission(storage, request) {
  const run = readCampaign(storage);
  const {chapter,revision,resume,map} = request;
  if (!run || run.revision !== revision || !Number.isInteger(chapter) ||
      missionDefs[chapter]?.mapId !== map || chapter > run.chapter) {
    throw new Error('Campaign changed. Reopen headquarters to see the latest orders.');
  }
  const options = campaignOptions(run,chapter);
  const old = fieldSave(storage);
  const checkpoint = resume && old?.revision === revision && old.chapter === chapter &&
    validateCheckpoint(old.checkpoint);
  if (resume && !checkpoint) throw new Error('Checkpoint unavailable. Restart this chapter from headquarters.');
  // Rebuild a saved field battle with its recorded objective rules. A new
  // deployment from the same HQ roster gets the current mission instead.
  if (checkpoint && chapter === 2 && checkpoint.history.initialOpts.campaign.relief === undefined) {
    delete options.campaign.relief;
  }
  if (checkpoint && (checkpoint.history.initialOpts.seed !== options.seed ||
      JSON.stringify(checkpoint.history.initialOpts.campaign) !== JSON.stringify(options.campaign))) {
    throw new Error('Checkpoint roster has changed. Restart this chapter from headquarters.');
  }

  const id = crypto.randomUUID();
  let result = null, accepted = false, active = false;
  // Keep event times with this campaign attempt. Do not put them into the
  // simulation, replay stream or chapter launch options.
  const roster = options.campaign.roster;
  const lossTimes = roster.map((team,i)=>Array.from({length:team.soldiers},(_,slot)=>{
    const tick = checkpoint?.lossTimes?.[i]?.[slot];
    return Number.isSafeInteger(tick) && tick > 0 && tick <= checkpoint.tick ? tick : null;
  }));
  function checkWriter() {
    if (readCampaign(storage)?.revision !== revision ||
        fieldSave(storage)?.id !== (active ? id : old?.id)) {
      throw new Error('Another session changed this campaign. Return to headquarters.');
    }
  }
  return {
    chapter, options, checkpoint, replaying:chapter < run.chapter,
    later:Math.max(0,run.chapter - chapter - 1),
    get result() { return result; },
    get accepted() { return accepted; },
    get original() { return run.history[chapter]; },
    activate() {
      checkWriter();
      // A deployment has no command history yet. Its roster remains in HQ.
      storage.setItem(slot,JSON.stringify({revision,id,chapter,tick:checkpoint?.tick ?? 0,checkpoint:checkpoint || null}));
      active = true;
    },
    observeLosses(state) {
      for (const event of state.events) {
        if (event.faction !== 'orelia' ||
            (event.type !== 'CASUALTY' && event.type !== 'UNIT_DESTROYED')) continue;
        const unit = state.units.find(u=>u.id===event.unitId);
        const i = roster.findIndex(team=>team.name===unit?.campaignName);
        if (i<0) continue; // Convoy vehicles are not members of the company.
        if (event.type==='UNIT_DESTROYED') {
          // A transport loss can take all passengers without individual events.
          for (let n=0;n<lossTimes[i].length;n++) lossTimes[i][n] ??= state.tick;
        } else {
          const victim = unit.soldiers.find(s=>s.id===event.soldierId);
          if (victim && victim.index<lossTimes[i].length) lossTimes[i][victim.index] ??= state.tick;
        }
      }
    },
    save(data) {
      if (!active || result || data.history.initialOpts.campaign.chapter !== chapter) throw new Error('Inactive mission');
      checkWriter();
      storage.setItem(slot, JSON.stringify({revision,id,chapter,tick:data.tick,checkpoint:{...data,lossTimes}}));
    },
    settle(state) {
      if (!active || state.campaign?.chapter !== chapter || !state.done) throw new Error('Incomplete mission');
      if (result) return;
      if (state.winner === 'orelia') {
        result = finishCampaign(run,state,lossTimes);
        if (chapter === run.chapter) this.accept();
      } else {
        checkWriter();
        storage.removeItem(slot);
        active = false;
      }
    },
    accept() {
      if (!result || accepted) return;
      checkWriter();
      writeCampaign(storage,result);
      accepted = true;
      // Revision matching already invalidates this checkpoint if cleanup fails.
      if (fieldSave(storage)?.id === id) storage.removeItem(slot);
    },
    discard() {
      if (!accepted && fieldSave(storage)?.id === id) storage.removeItem(slot);
    }
  };
}
