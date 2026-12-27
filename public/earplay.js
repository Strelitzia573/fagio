// 把送来的声音按正常速度放给识别器；落后了就跳过安静的部分追上来
registerProcessor('play', class extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.p = 0; this.port.onmessage = (e) => { if (e.data === 'clear') { this.q = []; this.p = 0; } else this.q.push(e.data); }; }
  process(_, o) { const d = o[0][0]; for (let i = 0; i < d.length; i++) { while (this.q.length && this.p >= this.q[0].length) { this.q.shift(); this.p = 0; while (this.q.length > 3 && this.quiet(this.q[0])) this.q.shift(); } d[i] = this.q.length ? this.q[0][this.p++] : 0; } return true; }
  quiet(b) { let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length) < 0.008; }
});
