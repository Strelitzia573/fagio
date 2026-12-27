// 录音线程：每 0.1 秒交出一小块 16k 声音，边录边能切段
registerProcessor('pcm', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1600); this.n = 0; }
  process(i) { const c = i[0]?.[0]; if (c) for (const v of c) { this.b[this.n++] = v; if (this.n === 1600) { this.port.postMessage(this.b.slice()); this.n = 0; } } return true; }
});
