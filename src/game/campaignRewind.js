// One spare timeline, in the same atomic save as the active run. It contains
// accepted results only. Never copy the spare into itself or into a replay.
function timeline(run) {
  const {alternate, ...current} = run;
  return structuredClone(current);
}

export function rewindCampaign(run,chapter) {
  if (!Number.isInteger(chapter) || chapter<0 || chapter>=run.chapter) throw new Error('Chapter unavailable');
  return {
    version:run.version, revision:run.revision,
    ...structuredClone(run.history[chapter].start),
    history:structuredClone(run.history.slice(0,chapter)), alternate:timeline(run)
  };
}

export function swapCampaign(run) {
  if (!run.alternate) throw new Error('No other timeline');
  return {...timeline(run.alternate), revision:run.revision, alternate:timeline(run)};
}
