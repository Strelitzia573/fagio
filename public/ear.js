// 后台隐身 Edge 里的“耳朵”：Fagio 窗口用的系统组件不带语音识别，声音转到这里来认，字再传回去。
const H = { 'content-type': 'application/json', 'x-switchboard': '1' }, say = (o) => fetch('/api/ear/out', { method: 'POST', headers: H, body: JSON.stringify(o) }).catch(() => {});
const ac = new AudioContext({ sampleRate: 16000 }); await ac.audioWorklet.addModule('/earplay.js'); const node = new AudioWorkletNode(ac, 'play', { numberOfInputs: 0, outputChannelCount: [1] }), out = new MediaStreamAudioDestinationNode(ac, { channelCount: 1 }); node.connect(out); ac.resume();
let r = null, chain = Promise.resolve(); const tell = (o) => { chain = chain.then(() => say(o)); };
const es = new EventSource('/api/ear/in'); es.onmessage = (m) => {
  const e = JSON.parse(m.data);
  if (e.op === 'bye') { es.close(); return window.close(); }
  if (e.op === 'pcm') { const b = Uint8Array.from(atob(e.d), (c) => c.charCodeAt(0)), v = new Int16Array(b.buffer), f = new Float32Array(v.length); for (let i = 0; i < v.length; i++) f[i] = v[i] / 32768; node.port.postMessage(f); return; }
  if (e.op === 'start') { r?.abort(); if (e.clear) node.port.postMessage('clear'); const id = e.id, x = r = new (window.SpeechRecognition || window.webkitSpeechRecognition)(); x.lang = e.lang; x.continuous = x.interimResults = true; x._id = id; x.onstart = () => tell({ id, k: 'start' });
    x.onresult = (k) => tell({ id, k: 'result', r: [...k.results].map((v) => [v[0].transcript, v.isFinal]) }); x.onerror = (k) => tell({ id, k: 'error', error: k.error }); x.onend = () => tell({ id, k: 'end' }); try { x.start(out.stream.getAudioTracks()[0]); } catch (k) { tell({ id, k: 'error', error: 'network' }); tell({ id, k: 'end' }); } return; }
  if (r?._id === e.id) e.op === 'stop' ? r.stop() : r.abort();
};
