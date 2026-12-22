// Renders sounds and music away from the page so loading never stutters.
import { jobs, render } from './audio-bank.js';
import { composeBlock } from './audio-music.js';

self.onmessage = ({ data }) => {
  if (data.cmd === 'bank') {
    for (const [name, v] of jobs(data.mobile)) { const r = render(name, v); self.postMessage({ name, v, sr: r.sr, ch: r.ch }, r.ch.map((c) => c.buffer)); }
    self.postMessage({ done: true });
  } else if (data.cmd === 'music') {
    const it = composeBlock(data.station, data.block, data.seed, data.sr); let r = it.next(); while (!r.done) r = it.next();
    self.postMessage({ music: data.ticket, sr: data.sr, ch: r.value.ch, seconds: r.value.seconds }, r.value.ch.map((c) => c.buffer));
  }
};
