/**
 * Landing page. Reads the published measurements (cases.json) and the latest
 * simulator results (results.json, written by `npm run validate`) and draws
 * the comparison. Every number on the page comes from those two files, so
 * rerunning the comparison updates the text as well as the charts.
 */
import { renderIcons } from './ui/icons.js';
import { initTheme, toggleTheme } from './ui/theme.js';
import { escapeHTML } from './utils/html.js';

const $ = id => document.getElementById(id);
const load = async name => {
  const res = await fetch(new URL(`../data/validation/${name}`, import.meta.url));
  if (!res.ok) throw new Error(`Could not load ${name} (HTTP ${res.status})`);
  return res.json();
};
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const s0 = v => `${Math.round(v)} s`;

const STEPS = [
  ['before', 'Before: 0.50 m wide people'],
  ['today', 'Today: 0.40 m wide people'],
  ['exits', '+ Real exit use'],
  ['delay', '+ Real delay'],
  ['speed', '+ Real walking speed'],
];

renderIcons();
initTheme();
$('theme-toggle').addEventListener('click', toggleTheme);

try {
  const [data, results] = await Promise.all([load('cases.json'), load('results.json')]);
  render(data, results);
} catch (e) {
  console.error(e);
  $('verdict').textContent = `The comparison could not be loaded. ${e.message}`;
}

function render(data, results) {
  const cases = data.cases.map(c => ({ ...c, ...results.cases.find(r => r.id === c.id) }));
  const theatres = cases.filter(c => c.group === 'unannounced' && c.id !== 'bar');
  const small = cases.filter(c => c.group === 'instructed');
  const bar = cases.find(c => c.id === 'bar');
  const allOut = s => s.finished === s.runs;
  const mostlyOut = s => s.finished >= s.runs * 0.75; // enough finished runs for an average to mean something
  const gap = (c, step) => c.steps[step].mean - c.seconds;
  const missBy = (list, step) => mean(list.map(c => Math.abs(gap(c, step))));

  // ── Verdict ──
  const stuck = step => cases.filter(c => !allOut(c.steps[step])).length;
  const t = theatres.map(c => gap(c, 'speed'));
  $('verdict').textContent =
    (missBy(theatres, 'speed') <= 10 && missBy([...small, bar], 'speed') > 10 ? 'Fairly close for lecture theatres, once it is given the real conditions, but not yet for other rooms. ' : '')
    + `This comparison first showed crowds getting stuck in doorways in ${stuck('before')} of ${cases.length} real rooms, because simulated people were too wide. They now have a measured body width, and that is down to ${stuck('today')}. `
    + `Given the real exit use, delay and walking speed too, the simulator's times for ${theatres.length} university lecture theatres are off by ${s0(missBy(theatres, 'speed'))} on average, from ${describe(Math.min(...t))} to ${describe(Math.max(...t))}. Smaller rooms and a real bar at midnight are further off.`;

  // ── Step control + gap chart ──
  const notes = {
    before: `The simulator before this comparison. Its people were 0.50 m wide, and crowds of them wedged in doors narrower than about 1.2 m.`,
    today: `The simulator as it is now. People are 0.40 m wide, the average shoulder width measured on 129 students. That one change was made because of this comparison, and it removes most of the jams.`,
    exits: `The simulator sends everyone to the nearest exit. Here the recorded number of people use each exit instead.`,
    delay: `People wait as long as they really did before moving. The simulator's own delay is under 2.5 seconds. For the bar, that is when the first person went through the exit. No measured delay was found for the classroom trials, so they don't change.`,
    speed: `People walk at 1.34 m/s on average instead of about 1.6 m/s. Nothing else is adjusted, so what is left is the simulator's own error plus what the papers leave out.`,
  };
  const max = 400;
  const pos = v => `${Math.min(100, v / max * 100)}%`;
  const chart = $('gap-chart');
  const rowsById = new Map();
  for (const [group, title] of Object.entries(data.groups)) {
    chart.insertAdjacentHTML('beforeend', `<h3 class="gap-group">${escapeHTML(title)}</h3>`);
    for (const c of cases.filter(x => x.group === group)) {
      const row = document.createElement('div');
      row.className = 'gap-row';
      row.tabIndex = 0;
      row.innerHTML = `<div>${escapeHTML(c.name)} <span class="people">${c.people} people</span></div>
        <div class="plot"><i class="link"></i><i class="range"></i><i class="dot sim"></i><i class="dot real" style="left:${pos(c.seconds)}"></i></div>
        <div class="gap-value"></div>`;
      chart.append(row);
      rowsById.set(c.id, row);
      attachTip(row, () => tipText(c));
    }
  }
  chart.insertAdjacentHTML('beforeend', `<div class="gap-axis"><div>${[0, 100, 200, 300, 400].map(v => `<span style="left:${pos(v)}">${v}${v === max ? ' s' : ''}</span>`).join('')}</div></div>`);

  let step = 'speed';
  const buttons = STEPS.map(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => { step = key; show(); });
    $('steps').append(b);
    return [key, b];
  });

  function show() {
    const level = STEPS.findIndex(([k]) => k === step);
    buttons.forEach(([k, b], i) => {
      b.classList.toggle('on', i <= level);
      b.setAttribute('aria-pressed', String(k === step));
    });
    $('step-note').textContent = notes[step];
    for (const c of cases) {
      const s = c.steps[step], row = rowsById.get(c.id);
      const [sim, range, link, value] = ['.sim', '.range', '.link', '.gap-value'].map(q => row.querySelector(q));
      const ok = mostlyOut(s);
      for (const el of [sim, range, link]) el.hidden = !ok;
      if (ok) {
        sim.style.left = pos(s.mean);
        range.style.left = pos(s.min);
        range.style.width = `${(Math.min(max, s.max) - s.min) / max * 100}%`;
        link.style.left = pos(Math.min(s.mean, c.seconds));
        link.style.width = `${Math.abs(s.mean - c.seconds) / max * 100}%`;
      }
      value.innerHTML = [ok ? describe(s.mean - c.seconds) : '', allOut(s) ? '' : `${s.runs - s.finished} of ${s.runs} jam`].filter(Boolean).join('<br>');
    }
  }
  function tipText(c) {
    const s = c.steps[step];
    return `${c.name}, ${c.place}\nReal: ${c.seconds} s\n`
      + (s.mean === null ? `Simulated: no run finished` : `Simulated: ${s.mean} s (${s.min} to ${s.max})`)
      + (allOut(s) ? '' : `\n${s.runs - s.finished} of ${s.runs} runs jammed, with ${Math.round(s.leftBehind)} people still inside on average`);
  }
  show();

  // ── Worked example ──
  const ex = cases.find(c => c.id === 'c1');
  $('why-intro').textContent = `Take ${ex.name.toLowerCase().replace('c1', 'C1')}: ${ex.people} people, four exits, ${ex.seconds} seconds in real life. Changing one assumption at a time shows what each is worth in seconds.`;
  const lines = [];
  let prev = null;
  const why = {
    before: 'Before, with people 0.50 m wide', today: 'Today, with people 0.40 m wide',
    exits: 'People use the exits they really used', delay: `People wait ${ex.delay.seconds} s before moving, as filmed`,
    speed: 'People walk at a measured speed',
  };
  for (const [key] of STEPS) {
    const s = ex.steps[key];
    const now = mostlyOut(s) ? s.mean : null;
    const change = now !== null && prev !== null ? signed(now - prev) : '';
    lines.push(`<li><span>${why[key]}${now !== null && !allOut(s) ? ` (${s.runs - s.finished} of ${s.runs} runs jam)` : ''}</span><span class="change">${change}</span><span class="now">${now === null ? 'jams' : s0(now)}</span></li>`);
    prev = now;
  }
  lines.push(`<li class="total"><span>Real evacuation</span><span class="change">${prev === null ? '' : `${signed(ex.seconds - prev)} unexplained`}</span><span class="now">${ex.seconds} s</span></li>`);
  $('ledger').innerHTML = lines.join('');

  // ── Doors ──
  const lab = data.doorFlow.lab.points;
  const same = lab.map(([w, real]) => ({ w, real, sim: results.doorFlow.find(d => d.w === w)?.today.flow })).filter(d => d.sim);
  const ratio = mean(same.map(d => d.sim / d.real));
  $('door-text').textContent = `Once a queue forms, the door decides how long everything takes. In a lab, 60 people passed through doors 0.8 to 1.2 m wide at ${Math.min(...lab.map(p => p[1])).toFixed(1)} to ${Math.max(...lab.map(p => p[1])).toFixed(1)} people per second for each metre of width. The simulator manages about ${Math.round(ratio * 100)}% of that, even with the corrected body width.`;
  const jams = results.doorFlow.filter(d => !allOut(d.before)).map(d => d.w);
  $('door-shipped').textContent = jams.length
    ? `With the old 0.50 m wide people there is no line to draw below ${results.doorFlow.map(d => d.w).find(w => w > Math.max(...jams))} m: at least one run jammed at every width up to ${Math.max(...jams)} m.`
    : `With the old body width, every run gets through at every door width tested.`;
  drawDoors($('door-chart'), lab, results.doorFlow.filter(d => d.today.flow !== null).map(d => [d.w, d.today.flow]));

  // ── Limits ──
  const slow = small.filter(c => gap(c, 'speed') > 0), fast = small.filter(c => gap(c, 'speed') <= 0);
  const moved = cases.filter(c => mostlyOut(c.steps.today) && mostlyOut(c.doorsMoved)).map(c => Math.abs(c.doorsMoved.mean - c.steps.today.mean));
  $('limits').innerHTML = [
    `<b>One setting was changed after seeing these results.</b> People went from 0.50 m to 0.40 m wide. The new width comes from a separate study and was not tuned to match the times, but these rooms are no longer a fully independent test of it.`,
    `<b>Some errors cancel out.</b> The simulated rooms have no rows of seats, which makes people reach the door too quickly. The simulated doors are slower than real ones, which holds them up. In the lecture theatres these pull in opposite directions, so part of the close match is luck. The classroom trials show it: ${slow.length} come out too slow and ${fast.length} too fast.`,
    `<b>Door positions are guesses.</b> The papers give room sizes and door widths, not exact positions. Moving the doors toward the corners changed the time by ${s0(mean(moved))} on average in the ${moved.length} rooms where both versions emptied, and ${s0(Math.max(...moved))} at most.`,
    `<b>The delay was measured in only two theatres,</b> ${theatres.filter(c => c.delay.basis === 'measured').map(c => `${c.name.split(' ').at(-1)} (${c.delay.seconds} s)`).join(' and ')}. The researchers assumed 18 s for the others, and so does this page.`,
    `<b>The start of the clock is a guess too.</b> The lecture theatre study gives total clearance times but does not say when timing began. This page counts from the alarm.`,
    `<b>It misses what people do.</b> The bar took ${bar.seconds} s to empty and the simulator says ${s0(bar.steps.speed.mean)}. The study puts much of that down to people stopping on the steps just outside the only open exit, some of them drunk. The simulator has none of that.`,
    `<b>These are single flat rooms.</b> Nothing here tests stairs, corridors, several floors, smoke or fire. From the same study, theatre A3 is left out because its exit counts could not be read reliably, as are trials whose delay was staged or only estimated.`,
  ].map(x => `<li>${x}</li>`).join('');

  // ── Table and sources ──
  const cell = s => s.finished === 0 ? '–' : allOut(s) ? Math.round(s.mean) : `${Math.round(s.mean)}<small>${s.finished}/${s.runs}</small>`;
  $('data-table').innerHTML = `<thead><tr><th>Room</th><th>People</th><th>Exit widths (m)</th><th>Real</th>${STEPS.map(([, l]) => `<th>${l.replace('+ Real ', '+\u00a0').replace(' wide people', '')}</th>`).join('')}<th>Left over</th></tr></thead><tbody>`
    + cases.map(c => `<tr><td>${escapeHTML(c.name)}<small>${escapeHTML(c.place)}, ${c.size.join(' × ')} m</small></td><td>${c.people}</td><td>${c.exits.map(e => e.w).join(', ')}</td><td>${c.seconds}</td>${STEPS.map(([k]) => `<td>${cell(c.steps[k])}</td>`).join('')}<td>${mostlyOut(c.steps.speed) ? signed(gap(c, 'speed')) : 'jams'}</td></tr>`).join('')
    + '</tbody>';
  const uses = { spearpoint: 'All rooms except the bar', boyce: 'The bar', seyfried: 'Lab door flow', shoulders: 'Body width', poulos: 'Walking speed' };
  $('sources').innerHTML = Object.entries(data.sources).map(([k, s]) => `<li>${uses[k]}: <a href="${escapeHTML(s.url)}">${escapeHTML(s.title)}</a>. ${escapeHTML(s.short)}. ${escapeHTML(s.where)}.</li>`).join('');
  $('provenance').textContent = `Simulated on ${results.generatedAt}, ${results.seeds} runs per room and step, panic level ${results.panicLevel}, alarm but no fire. A run counts as jammed when nobody gets out for ${results.jamSeconds} seconds. To repeat it, run "npm run validate" in the project.`;
}

function describe(d) {
  const n = Math.round(Math.abs(d));
  return n === 0 ? 'the same' : `${n} s too ${d < 0 ? 'fast' : 'slow'}`;
}
function signed(d) {
  const n = Math.round(d);
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} s`;
}

/** Flow against door width, as two labelled lines. */
function drawDoors(el, lab, sim) {
  const W = 680, H = 280, L = 34, R = 20, T = 16, B = 44;
  const x = w => L + (w - 0.7) / (2.5 - 0.7) * (W - L - R);
  const y = f => H - B - f / 2.5 * (H - T - B);
  const line = pts => pts.map(([w, f], i) => `${i ? 'L' : 'M'}${x(w).toFixed(1)} ${y(f).toFixed(1)}`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="People per second per metre of door width, for doors 0.8 to 2.4 metres wide">
    ${[0, 0.5, 1, 1.5, 2, 2.5].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(f)}" y2="${y(f)}" stroke="var(--grid)"/><text x="${L - 8}" y="${y(f) + 4}" text-anchor="end">${f}</text>`).join('')}
    ${[0.8, 1.2, 1.6, 2.0, 2.4].map(w => `<text x="${x(w)}" y="${H - B + 20}" text-anchor="middle">${w.toFixed(1)}</text>`).join('')}
    <text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">Door width (m)</text>
    <path d="${line(sim)}" fill="none" stroke="var(--sim)" stroke-width="2"/>
    <path d="${line(lab)}" fill="none" stroke="var(--real)" stroke-width="2"/>
    ${sim.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="4.5" fill="var(--sim)" stroke="var(--surface)" stroke-width="2"/>`).join('')}
    ${lab.map(p => `<rect x="${x(p[0]) - 4.5}" y="${y(p[1]) - 4.5}" width="9" height="9" transform="rotate(45 ${x(p[0])} ${y(p[1])})" fill="var(--real)" stroke="var(--surface)" stroke-width="2"/>`).join('')}
    ${[...lab.map(p => ['Lab', p]), ...sim.map(p => ['Simulated', p])].map(([n, p]) => `<circle class="hit" cx="${x(p[0])}" cy="${y(p[1])}" r="14" data-tip="${n}, ${p[0]} m door\n${p[1].toFixed(2)} people per second per metre"/>`).join('')}
  </svg><figcaption class="muted">People per second for each metre of door width. The lab tested doors up to 1.2 m.</figcaption>`;
  el.querySelectorAll('.hit').forEach(h => attachTip(h, () => h.dataset.tip));
}

/** Show a tooltip on hover and on keyboard focus. */
function attachTip(el, text) {
  const tip = $('tip');
  const place = (cx, cy) => {
    tip.textContent = text();
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, cx + 14))}px`;
    tip.style.top = `${cy + r.height + 24 > innerHeight ? cy - r.height - 12 : cy + 16}px`;
  };
  el.addEventListener('pointermove', e => place(e.clientX, e.clientY));
  el.addEventListener('pointerleave', () => { tip.hidden = true; });
  el.addEventListener('focus', () => { const r = el.getBoundingClientRect(); if (el.matches(':focus-visible')) place(r.left + 200, r.bottom - 10); });
  el.addEventListener('blur', () => { tip.hidden = true; });
}
