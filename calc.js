// 계산 로직. 화면과 무관하며 브라우저와 Node 테스트에서 함께 쓴다.
// 게임 수치가 패치되면 아래 BOSSES, STAGES, PASS_END만 고치면 된다.
(function (root) {
  const BOSSES = [
    { id: 'lotus', name: '스우', diff: { normal: ['노멀', 10], hard: ['하드·익스', 50] } },
    { id: 'damien', name: '데미안', diff: { normal: ['노멀', 10], hard: ['하드', 50] } },
    { id: 'lucid', name: '루시드', diff: { easy: ['이지', 15], normal: ['노멀', 20], hard: ['하드', 65] } },
    { id: 'will', name: '윌', diff: { easy: ['이지', 15], normal: ['노멀', 25], hard: ['하드', 75] } },
    { id: 'gloom', name: '더스크', diff: { normal: ['노멀', 20], hard: ['카오스', 65] } },
    { id: 'darknell', name: '듄켈', diff: { normal: ['노멀', 25], hard: ['하드', 75] } },
    { id: 'hilla', name: '진 힐라', diff: { normal: ['노멀', 45], hard: ['하드', 90] } },
    { id: 'blackmage', name: '검은 마법사', monthly: true, diff: { hard: ['하드·익스', 600] } },
  ];
  const STAGES = [
    ['반 레온', 500], ['아카이럼', 500], ['매그너스', 500], ['스우', 1000],
    ['데미안', 1000], ['윌', 1000], ['루시드', 1000], ['진 힐라', 1000],
  ].map(([name, need]) => ({ name, need }));
  const PASS_END = '2027-03-17';
  const PASS_RATE = 3;
  const MAX_WEEKS = 104;
  const MAX_HELD = 6500;
  const MAX_PARTY = 6;
  const NONE = { d: 'none', party: 1 };

  // 날짜는 'YYYY-MM-DD' 문자열로만 다뤄 시간대 문제를 피한다.
  const toDate = s => new Date(s + 'T00:00:00Z');
  const toStr = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); };
  const weekStart = s => addDays(s, -((toDate(s).getUTCDay() + 3) % 7));
  const today = () => toStr(new Date(Date.now() + 9 * 3600e3)); // 한국 시간

  const gain = (base, party, pass) => Math.floor(base / party) * (pass ? PASS_RATE : 1);

  const defaultState = start => ({ start, stage: 0, held: 0, cleared: [], passWeek: 0, done: 0, from: {}, only: {} });

  function choiceFor(state, week, id) {
    if (state.only[week] && state.only[week][id]) return state.only[week][id];
    for (let w = week; w >= 1; w--) if (state.from[w] && state.from[w][id]) return state.from[w][id];
    return NONE;
  }

  const passOn = (state, week, start) => state.passWeek > 0 && week >= state.passWeek && start <= PASS_END;

  function simulate(state) {
    const first = weekStart(state.start);
    const bmMonths = new Set(state.cleared.includes('blackmage') ? [state.start.slice(0, 7)] : []);
    let { stage, held } = state;
    let total = STAGES.slice(0, stage).reduce((a, s) => a + s.need, 0) + held;
    const advance = () => {
      const cleared = [];
      while (stage < STAGES.length && held >= STAGES[stage].need) { held -= STAGES[stage].need; cleared.push(stage++); }
      return cleared;
    };
    advance();
    const initial = { stage, have: held };
    const weeks = [];
    let finishWeek = stage === STAGES.length ? 0 : null;

    for (let n = 1; n <= MAX_WEEKS && finishWeek === null; n++) {
      const start = addDays(first, (n - 1) * 7), end = addDays(start, 6);
      const pass = passOn(state, n, start);
      const kills = [];
      for (const b of BOSSES) {
        const c = choiceFor(state, n, b.id);
        if (c.d === 'none') continue;
        let times = 1;
        if (b.monthly) {
          const from = n === 1 ? state.start : start;
          const months = [...new Set([from.slice(0, 7), end.slice(0, 7)])].filter(m => !bmMonths.has(m));
          months.forEach(m => bmMonths.add(m));
          times = months.length;
        } else if (n === 1 && state.cleared.includes(b.id)) times = 0;
        if (times) kills.push({ id: b.id, ...c, times, gain: gain(b.diff[c.d][1], c.party, pass) * times });
      }
      const sum = kills.reduce((a, k) => a + k.gain, 0);
      held += sum; total += sum;
      const cleared = advance();
      const done = stage === STAGES.length;
      if (done) finishWeek = n;
      weeks.push({ n, start, end, pass, kills, gain: sum, total, cleared, stage, have: held, need: done ? 0 : STAGES[stage].need });
    }
    return { weeks, finishWeek, initial };
  }

  // 확인을 마친 주(state.done)까지의 퀘스트 위치
  function progress(state, result = simulate(state)) {
    const w = result.weeks[Math.min(state.done, result.weeks.length) - 1] || result.initial;
    return { stage: w.stage, have: w.have };
  }

  // 공유 링크나 저장값은 믿지 않고 아는 값만 골라 담는다.
  function sanitize(raw, fallbackDate = today()) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const int = (v, lo, hi) => Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : lo;
    const validDate = s => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s) && !isNaN(toDate(s)) && toStr(toDate(s)) === s;
    const plans = src => {
      const out = {};
      for (const [w, plan] of Object.entries(src && typeof src === 'object' ? src : {})) {
        if (!/^[1-9]\d*$/.test(w) || +w > MAX_WEEKS || !plan || typeof plan !== 'object') continue;
        const clean = {};
        for (const b of BOSSES) {
          const c = Object.hasOwn(plan, b.id) && plan[b.id];
          if (c && (c.d === 'none' || Object.hasOwn(b.diff, c.d))) clean[b.id] = { d: c.d, party: int(c.party, 1, MAX_PARTY) };
        }
        if (Object.keys(clean).length) out[w] = clean;
      }
      return out;
    };
    const stage = Number.isInteger(r.stage) && r.stage < STAGES.length ? Math.max(0, r.stage) : 0;
    return {
      start: validDate(r.start) ? r.start : fallbackDate,
      stage,
      held: int(r.held, 0, MAX_HELD),
      cleared: BOSSES.map(b => b.id).filter(id => Array.isArray(r.cleared) && r.cleared.includes(id)),
      passWeek: int(r.passWeek, 0, MAX_WEEKS),
      done: int(r.done, 0, MAX_WEEKS),
      from: plans(r.from),
      only: plans(r.only),
    };
  }

  const encode = s => btoa(JSON.stringify(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function decode(text) {
    try {
      const raw = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
      return raw && typeof raw === 'object' ? sanitize(raw) : null;
    } catch { return null; }
  }

  const api = { BOSSES, STAGES, PASS_END, MAX_WEEKS, MAX_HELD, MAX_PARTY, addDays, weekStart, today, gain, defaultState, choiceFor, passOn, simulate, progress, sanitize, encode, decode };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(globalThis);
