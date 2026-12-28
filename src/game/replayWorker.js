import { reconstruction } from './replaySession.js';

let session;
let queued;

self.onmessage = ({data}) => {
  if (data.source) {
    session = reconstruction(data.source, 40);
    return;
  }
  const {id, tick, base} = data;
  // Coalesce slider input arriving during module startup or a previous slice.
  session.cancel();
  clearTimeout(queued);
  queued = setTimeout(() => {
    session.seek(tick, base,
      state => self.postMessage({id, state}),
      () => self.postMessage({id, failed:true}),
      progress => self.postMessage({id, progress}));
  }, 0);
};
