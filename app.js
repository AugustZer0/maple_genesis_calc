(() => {
  const C = window.Calc;
  const KEY = 'genesis-plan-v1';
  const $ = id => document.getElementById(id);
  const num = n => n.toLocaleString('ko-KR');
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  const load = () => {
    try { return C.sanitize(JSON.parse(localStorage.getItem(KEY))); } catch { return C.sanitize(null); }
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('이 브라우저에는 저장할 수 없어요'); } };

  let state, sharedMode = false, week = 1, scope = 'from';

  function init() {
    const m = location.hash.match(/^#p=(.+)$/);
    const shared = m && C.decode(m[1]);
    if (m && !shared) toast('링크가 깨져서 내 계획을 열었어요');
    sharedMode = !!shared;
    state = shared || load();
    week = state.done + 1;
    render();
  }

  // 공유받은 계획을 고쳐도 내 저장 내용은 바뀌지 않는다.
  function change(fn) { fn(); if (!sharedMode) save(); render(); }

  let toastTimer;
  function toast(text) {
    $('toast').textContent = text; $('toast').hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2500);
  }

  function setChoice(id, choice) {
    if (scope === 'from' && state.only[week]) {
      delete state.only[week][id];
      if (!Object.keys(state.only[week]).length) delete state.only[week];
    }
    (state[scope][week] ||= {})[id] = choice;
  }

  const bossName = id => C.BOSSES.find(b => b.id === id).name;
  const weekDates = n => { const s = C.addDays(C.weekStart(state.start), (n - 1) * 7); return [s, C.addDays(s, 6)]; };

  function renderResult(r) {
    const last = r.weeks[r.finishWeek - 1];
    let head, sub;
    if (r.finishWeek === 0) [head, sub] = ['지금 바로 해방할 수 있어요', '필요한 흔적을 모두 모았습니다.'];
    else if (last) {
      [head, sub] = [`${+last.start.slice(0, 4)}년 ${md(last.start)}~${md(last.end)} 주에 해방`, `${last.n}주차에 완료됩니다.`];
      if (state.passWeek && last.end > C.PASS_END) sub += ` 패스 효과는 ${md(C.PASS_END)}에 끝나 그 뒤는 1배로 계산했어요.`;
    } else if (r.weeks.every(w => !w.gain)) [head, sub] = ['잡을 보스를 골라주세요', '고르면 해방 시점이 바로 나옵니다.'];
    else [head, sub] = ['2년 안에는 해방이 어려워요', '보스를 더 고르거나 난이도를 올려보세요.'];
    const done = Math.min(state.done, r.weeks.length);
    if (done) sub += ` ${done}주차까지 확인했어요.`;
    $('result').replaceChildren(el('strong', { textContent: head }), el('span', { textContent: sub }));

    // 막대가 부드럽게 차도록 처음 한 번만 만들고 값만 바꾼다.
    if (!$('track').children.length) $('track').append(...C.STAGES.map(s => el('li', {}, el('i', {}, el('b')), s.name, el('small'))));
    const now = C.progress(state, r);
    C.STAGES.forEach((s, i) => {
      const li = $('track').children[i];
      const have = i < now.stage ? s.need : i === now.stage ? now.have : 0;
      li.className = i === now.stage ? 'now' : '';
      li.querySelector('b').style.width = `${have / s.need * 100}%`;
      li.querySelector('small').textContent = i < now.stage ? '완료' : i === now.stage ? `${num(have)} / ${num(s.need)}` : num(s.need);
    });
  }

  function renderState() {
    $('start').value = state.start;
    $('stage').replaceChildren(...C.STAGES.map((s, i) => new Option(`${s.name} (${num(s.need)})`, i)));
    $('stage').value = state.stage;
    if (document.activeElement !== $('held')) $('held').value = state.held;

    const opts = [new Option('없음', 0)];
    for (let n = 1; n <= C.MAX_WEEKS && weekDates(n)[0] <= C.PASS_END; n++) opts.push(new Option(`${n}주차~ (${md(weekDates(n)[0])})`, n));
    $('pass').replaceChildren(...opts);
    if (state.passWeek >= opts.length) $('pass').add(new Option(`${state.passWeek}주차 (판매 종료 뒤)`, state.passWeek));
    $('pass').value = state.passWeek;
    $('pass-note').textContent = state.passWeek
      ? `${md(C.PASS_END)}까지 3배. 소급 교환권을 받았다면 사용한 뒤의 보유 흔적을 넣어주세요.`
      : '이미 쓰고 있다면 1주차를 고르세요.';

    $('cleared-legend').textContent = `시작 주(${weekDates(1).map(md).join('~')})에 이미 잡은 보스`;
    $('cleared').replaceChildren(...C.BOSSES.map(b => {
      const on = state.cleared.includes(b.id);
      const btn = el('button', { type: 'button', textContent: b.monthly ? `${b.name} (${+state.start.slice(5, 7)}월)` : b.name });
      btn.setAttribute('aria-pressed', on);
      btn.dataset.focus = `c-${b.id}`;
      btn.onclick = () => change(() => { state.cleared = on ? state.cleared.filter(x => x !== b.id) : [...state.cleared, b.id]; });
      return btn;
    }));
  }

  function renderEditor(r) {
    const w = r.weeks[week - 1];
    const dates = weekDates(week);
    $('week-title').replaceChildren(`${week}주차 보스`, el('small', { textContent: dates.map(md).join('~') }));
    $('prev').disabled = week <= 1;
    $('next').disabled = week >= Math.max(1, r.weeks.length);
    document.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scope === scope));
    $('undo-week').disabled = !state.from[week] && !state.only[week];
    const confirmed = week <= state.done;
    $('confirm').textContent = confirmed ? `${week}주차 확인 취소` : `${week}주차 확인`;
    $('confirm').classList.toggle('primary', !confirmed);
    $('confirm').disabled = !w;
    $('confirm-note').textContent = confirmed
      ? '확인한 주예요. 보스를 고치면 게이지에 바로 반영돼요.'
      : week > state.done + 1 ? `${state.done + 1}~${week}주차가 함께 확인돼요.` : '누르면 게이지가 차고 다음 주로 넘어가요. 나중에도 고칠 수 있어요.';
    const pass = C.passOn(state, week, dates[0]);

    $('bosses').replaceChildren(...C.BOSSES.map(b => {
      const c = C.choiceFor(state, week, b.id);
      const seg = el('div', { className: 'seg' });
      seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', `${b.name} 난이도`);
      for (const [d, label] of [['none', '안 잡음'], ...Object.entries(b.diff).map(([k, v]) => [k, v[0]])]) {
        const btn = el('button', { type: 'button', textContent: label });
        btn.setAttribute('aria-pressed', c.d === d);
        btn.dataset.focus = `d-${b.id}-${d}`;
        btn.classList.toggle('off', d === 'none');
        btn.onclick = () => change(() => setChoice(b.id, { d, party: c.party }));
        seg.append(btn);
      }
      const party = el('select', { disabled: c.d === 'none' });
      for (let i = 1; i <= C.MAX_PARTY; i++) party.add(new Option(`${i}인`, i));
      party.value = c.party;
      party.setAttribute('aria-label', `${b.name} 파티 인원`);
      party.dataset.focus = `p-${b.id}`;
      party.onchange = () => change(() => setChoice(b.id, { d: c.d, party: +party.value }));

      const kill = w && w.kills.find(k => k.id === b.id);
      const out = el('output');
      if (c.d === 'none') out.textContent = '-';
      else if (kill) out.append(`+${num(kill.gain)}`, kill.times > 1 ? el('small', { textContent: `${kill.times}회` }) : '');
      else if (w) out.append('0', el('small', { textContent: b.monthly ? '이달 완료' : '이미 잡음' }));
      else out.textContent = `+${num(C.gain(b.diff[c.d][1], c.party, pass))}`;
      return el('div', { className: 'boss' }, el('b', { textContent: b.name }), seg, party, out);
    }));
  }

  function renderWeeks(r) {
    const edited = Math.max(0, ...Object.keys(state.from), ...Object.keys(state.only));
    const shown = r.finishWeek === null ? r.weeks.slice(0, Math.min(C.MAX_WEEKS, Math.max(13, week, edited + 1))) : r.weeks;
    const thisWeek = C.weekStart(C.today());
    $('weeks').replaceChildren(...shown.map(w => {
      const at = w.need
        ? `${C.STAGES[w.stage].name} ${num(w.have)} / ${num(w.need)} (${num(w.need - w.have)}개 남음)`
        : '해방 완료';
      const bits = [`누적 ${num(w.total)}`];
      if (w.n <= state.done) bits.unshift('확인함');
      if (w.pass) bits.push('패스 3배');
      if (state.from[w.n] || state.only[w.n]) bits.push('보스 변경');
      if (w.kills.some(k => k.id === 'blackmage')) bits.push('검은 마법사');
      const sub = el('span', { className: 'sub' });
      if (w.cleared.length) sub.append(el('span', { className: 'tag', textContent: `${w.cleared.map(i => C.STAGES[i].name).join(', ')} 퀘스트 완료` }), el('br'));
      sub.append(bits.join(' · '));
      const btn = el('button', { type: 'button' },
        el('span', { className: 'when' }, `${w.n}주차`, el('small', { textContent: `${md(w.start)}~${md(w.end)}` }), w.start === thisWeek ? el('small', { className: 'tag', textContent: '이번 주' }) : ''),
        el('span', { textContent: at }), el('span', { className: 'num', textContent: `+${num(w.gain)}` }), sub);
      btn.setAttribute('aria-current', w.n === week);
      btn.dataset.focus = `w-${w.n}`;
      btn.onclick = () => { week = w.n; render(); if (matchMedia('(max-width: 860px)').matches) $('editor').scrollIntoView({ behavior: 'smooth' }); };
      return el('li', {}, btn);
    }));
    if (!shown.length) $('weeks').append(el('li', { className: 'note', textContent: '더 모을 흔적이 없어요.' }));
  }

  function render() {
    const focus = document.activeElement?.dataset?.focus;
    const r = C.simulate(state);
    week = Math.min(week, Math.max(1, r.weeks.length));
    $('shared').hidden = !sharedMode;
    renderResult(r); renderState(); renderEditor(r); renderWeeks(r);
    if (focus) document.querySelector(`[data-focus="${focus}"]`)?.focus({ preventScroll: true });
  }

  $('start').onchange = e => { const v = e.target.value; if (v) change(() => { state = C.sanitize({ ...state, start: v }, state.start); }); };
  $('stage').onchange = e => change(() => { state.stage = +e.target.value; });
  $('held').oninput = e => change(() => { state.held = Math.min(C.MAX_HELD, Math.max(0, Math.floor(+e.target.value) || 0)); });
  $('held').onblur = () => { $('held').value = state.held; };
  $('pass').onchange = e => change(() => { state.passWeek = +e.target.value; });
  $('prev').onclick = () => { week--; render(); };
  $('next').onclick = () => { week++; render(); };
  document.querySelectorAll('[data-scope]').forEach(b => { b.onclick = () => { scope = b.dataset.scope; render(); }; });
  document.querySelectorAll('[data-fill]').forEach(b => {
    b.onclick = () => change(() => {
      // 검은 마법사는 하드뿐이라 일괄 선택에서 건드리지 않는다. "안 잡음"만 함께 비운다.
      for (const boss of C.BOSSES) if (!boss.monthly || b.dataset.fill === 'none') setChoice(boss.id, { d: b.dataset.fill, party: C.choiceFor(state, week, boss.id).party });
    });
  });
  $('confirm').onclick = e => {
    if (e.detail > 1) return; // 두 번 눌러 다음 주까지 확인되는 일을 막는다
    if (week <= state.done) change(() => { state.done = week - 1; });
    else change(() => { state.done = week; week++; });
  };
  $('undo-week').onclick = () => change(() => { delete state.from[week]; delete state.only[week]; });
  $('reset').onclick = () => { if (confirm('입력한 계획을 모두 지울까요?')) change(() => { state = C.defaultState(C.today()); week = 1; }); };
  $('share').onclick = async () => {
    const url = `${location.href.split('#')[0]}#p=${C.encode(state)}`;
    try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); }
    catch { prompt('이 링크를 복사하세요', url); }
  };
  const leaveShared = () => { history.replaceState(null, '', location.pathname + location.search); sharedMode = false; };
  $('shared-save').onclick = () => {
    if (localStorage.getItem(KEY) && !confirm('지금 저장된 내 계획을 이 계획으로 바꿀까요?')) return;
    leaveShared(); save(); render(); toast('내 계획으로 저장했어요');
  };
  $('shared-exit').onclick = () => { leaveShared(); init(); };
  window.addEventListener('hashchange', init);
  init();
})();
