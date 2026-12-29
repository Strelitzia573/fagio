// GPT 和 Gemini 的官方程序会一直记着自己打开过的对话，进程不退就不放手，别的软件接不上。
// 所以每段对话单独开一个进程，聊完就退；查模型、额度这类杂事走一个公用的。
export class Pool {
  constructor(make) { this.make = make; this.main = make(); this.bin = this.main.bin; this.m = new Map(); this.by = new Map(); this.closing = new Map(); }
  has(conv) { return this.m.has(conv) || this.closing.has(conv); }        // 正在退出的也算自己的，别误报成官方软件占着
  async open(o) {
    if (this.closing.has(o.conv)) await this.closing.get(o.conv);
    let x = this.m.get(o.conv); const born = !x; if (born) { this.m.set(o.conv, x = this.make(o)); x.conv = o.conv; }
    const emit = (e) => o.emit(e.t === 'ask' || e.t === 'ask-gone' ? { ...e, id: `${o.conv}|${e.id}` } : e);
    try {
      const r = await x.open({ ...o, emit });
      for (const [n, c] of this.by) if (c === o.conv && n !== r.native) this.by.delete(n);
      this.by.set(r.native, o.conv);
      return r;
    } catch (e) { if (born) await this.release(o.conv); throw e; }
  }
  at(native) { const x = this.m.get(this.by.get(native)); if (!x) throw new Error('连接刚刚断开了，请再发一次'); return x; }
  turn(o) { return this.at(o.native).turn(o); }
  async steer(o) { const e = this.m.get(this.by.get(o.native)); return e?.steer ? e.steer(o) : false; }
  compact(native) { return this.at(native).compact(native); }
  goal(native, g) { return this.at(native).goal(native, g); }
  async stop(native) { await this.m.get(this.by.get(native))?.stop(native); }
  answer(id, a) { const i = id.lastIndexOf('|'); return !!this.m.get(id.slice(0, i))?.answer(id.slice(i + 1), a); }
  models(fresh) { return this.main.models(fresh); }
  limits() { return this.main.limits(); }
  oneShot(o) { return this.main.oneShot(o); }
  /** 放手：等进程真正退出，官方软件才能接着用；并发调用共用同一次等待。 */
  async release(conv) {
    if (this.closing.has(conv)) return this.closing.get(conv);
    const x = this.m.get(conv); if (!x) return;
    this.m.delete(conv); for (const [n, c] of this.by) if (c === conv) this.by.delete(n);
    const p = Promise.resolve(x.close(true)).finally(() => { if (this.closing.get(conv) === p) this.closing.delete(conv); });
    this.closing.set(conv, p); return p;
  }
  close() { for (const x of this.m.values()) x.close(); this.m.clear(); this.by.clear(); this.closing.clear(); this.main.close(); }
}
