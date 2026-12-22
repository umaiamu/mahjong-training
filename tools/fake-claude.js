// 開発用。claude.ai上でだけ使える保存先(db)と質問(sample)の代わりをする。
// http://localhost:5173/?fake で読み込む。中身は localStorage の fake-db に残る。
// window.fake.down = true で通信エラー、window.fake.refuse = 'rate_limited' などで質問の失敗を試せる。
{
  const KEY = 'fake-db', wait = ms => new Promise(r => setTimeout(r, ms));
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));
  const freeze = o => { if (o && typeof o == 'object') { Object.values(o).forEach(freeze); Object.freeze(o) } return o };
  const f = window.fake = { down: false, refuse: '', prompts: [], writes: 0 };
  const net = async () => { await wait(60); if (f.down) throw Object.assign(new Error('offline'), { code: 'unavailable' }) };
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => freeze(structuredClone(v)) });

  const db = {
    doc: path => ({
      async get() { await net(); return snap(path.split('/').pop(), load()[path]) },
      async set(v) { await net(); if (JSON.stringify(v) === undefined) throw new Error('bad'); const d = load(); d[path] = JSON.parse(JSON.stringify(v)); save(d); f.writes++ },
      async delete() { await net(); const d = load(); delete d[path]; save(d); f.writes++ },
    }),
    collection: (col, o = { w: [], f: null, n: 100 }) => {
      const q = x => db.collection(col, { ...o, ...x });
      return {
        where: (k, op, v) => q({ w: [...o.w, [k, v]] }), orderBy: f => q({ f }), limit: n => q({ n }),      // >= だけに対応
        async get() {
          let r = Object.entries(load()).filter(([k, v]) => k.startsWith(col + '/') && o.w.every(([f, x]) => v[f] >= x));
          if (o.f) r.sort((a, b) => a[1][o.f] < b[1][o.f] ? -1 : 1);
          await net();
          return { docs: r.slice(0, o.n).map(([k, v]) => snap(k.slice(col.length + 1), v)), metadata: { fromCache: false } };
        },
      };
    },
  };
  const sample = async (input, o = {}) => {
    f.prompts.push(input);
    if (f.refuse) { await wait(100); throw Object.assign(new Error(f.refuse), { code: f.refuse }) }
    const text = '（これは確認用の仮の返事です。）\n\n受け入れを数えて選んだ点は合っています。<b>タグ</b>も文字として出ます。';
    for (let i = 4; i <= text.length; i += 8) {
      await wait(60);
      if (o.signal?.aborted) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
      o.onText?.({ text: text.slice(0, i), delta: '' });
    }
    return { text, truncated: false };
  };
  window.claude = Object.freeze({ use: async name => { await wait(150); return { db, sample }[name] || null } });
}
