// The working page. Holds the current job and its state, sends every move to the
// core, and redraws whatever the answer changed.

import { act, demonstrate, resumeJob, startJob, survey } from '../core/session.js';
import { checkGoals } from '../core/goals.js';
import { explain, observe } from '../core/explain.js';
import { nameOf } from '../core/names.js';
import { writeLink } from '../core/link.js';
import { boxOf, endsOf, isEnd, screwsOf, targetsFor } from '../core/wiring.js';
import { Controls } from './controls.js';
import { $, make } from './dom.js';
import { showGuide } from './guide.js';
import { Hands } from './hands.js';
import { Keys } from './keys.js';
import { Positions } from './positions.js';
import { Schematic } from './schematic.js';
import { Sound } from './sound.js';
import { describe, hintFor, labelOf } from './words.js';

const SURGE_MS = 340;
const STEP_MS = 720;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const isFinished = (job, state) => checkGoals(job, state).every(({ met }) => met);

export class App {
  /** @param stage the 3D view, or null when the browser cannot draw it */
  constructor({ stage, nextOf, onSolved, onMenu }) {
    Object.assign(this, { stage, nextOf, onSolved, onMenu, history: [], picked: null, testing: false, showLive: false, tested: {}, turn: 0 });
    this.sound = new Sound();
    this.schematic = new Schematic($('diagram'));
    this.controls = new Controls($('devices'), (action) => this.press(action));
    this.positions = new Positions((wish) => this.tryOut(wish));
    this.keys = new Keys($('keys'), {
      stage,
      onPress: (what) => (typeof what === 'string' ? this.tap(what) : this.press(what)),
      onRemove: (place) => isEnd(place) && this.letGo(place),
      onFocus: (box) => box !== this.stage?.view && this.lookAt(box),
    });
    if (stage) this.hands = new Hands(stage, this);
    this.listen();
  }

  listen() {
    $('tester').onclick = () => this.setTesting(!this.testing);
    $('live').onclick = () => {
      this.showLive = !this.showLive;
      this.draw();
    };
    $('undo').onclick = () => this.undo();
    $('restart').onclick = () => this.open(this.job);
    $('show-me').onclick = () => this.showMe();
    $('next').onclick = () => {
      this.open(this.next);
      $('stage').scrollIntoView({ block: 'nearest' });
    };
    $('sound').onclick = () => $('sound').setAttribute('aria-pressed', String(this.sound.toggle()));
    addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.pick(null);
        this.setTesting(false);
      }
      if (event.key === 'z' && (event.ctrlKey || event.metaKey)) this.undo();
    });
  }

  // ---------------------------------------------------------------- the job

  /** @param saved a wiring read from a link */
  open(job, saved = null) {
    Object.assign(this, { job, next: this.nextOf(job), history: [], picked: null, tested: {}, solved: false, given: false, watching: false, view: 'wall', touched: false });
    this.turn += 1; // anything still playing belongs to the last job
    this.run = saved ? resumeJob(job, saved) : startJob(job);
    // A circuit that arrives finished in a link earns nothing until it is taken apart and remade.
    if (saved && isFinished(job, this.run.state)) this.given = this.solved = true;
    this.stage?.load(job);
    this.controls.load(job);
    this.showLive = false;
    this.showTesting(false);
    this.onMenu(job);
    this.draw();
    this.lookAt('wall', true);
    if (!this.solved && !job.fault) this.approach();
  }

  // Shows the whole wall for a moment, then moves in on the first box to wire.
  async approach() {
    const { turn } = this;
    await wait(900);
    if (turn === this.turn && !this.touched) this.lookAt(this.unfinished()[0] ?? 'wall');
  }

  unfinished() {
    const { state } = this.run;
    const loose = endsOf(this.job).filter((end) => !state.wiring[end]);
    return this.job.boxes.map(({ id }) => id).filter((id) => loose.some((end) => boxOf(end) === id));
  }

  get mystery() {
    return Boolean(this.job.fault) && !this.solved;
  }

  // ------------------------------------------------------------------ moves

  /** Every change goes through here. `place` is where a spark would fly. */
  async do(action, place) {
    const before = this.run.state;
    const run = act(this.job, before, action);
    this.turn += 1;
    if (JSON.stringify(run.state) !== JSON.stringify(before)) {
      if (action.type !== 'leak') this.history.push(before);
      this.tested = {};
    }
    await this.settleOn(run, place);
  }

  async settleOn(run, place = 'panel.breaker') {
    const { turn } = this;
    this.run = run;
    if (run.surge && run.state.breaker === 'tripped') {
      this.sound.play('surge');
      this.stage?.surge(run.surge, place);
      if (this.stage) await wait(SURGE_MS);
      if (turn !== this.turn) return;
      this.sound.play('snap');
    } else if (run.trips.length) {
      this.sound.play('snap');
    }
    this.draw();
  }

  press(action) {
    if (action.type === 'test' || action.type === 'reset') this.stage?.push(action.box, action.type);
    this.sound.play('click');
    this.touched = true;
    return this.do(action);
  }

  async join(from, to) {
    const end = isEnd(from) ? from : to;
    const box = boxOf(end);
    const wasOpen = this.unfinished().includes(box);
    this.pick(null);
    this.sound.play('join');
    await this.do({ type: 'join', from, to }, end);
    // This box is made up, so go on to the next one, or step back and look.
    if (wasOpen && !this.job.fault && this.view === box && !this.unfinished().includes(box)) {
      const { turn } = this;
      await wait(650);
      if (turn === this.turn) this.lookAt(this.unfinished()[0] ?? 'wall');
    }
  }

  letGo(end) {
    this.pick(null);
    if (!this.run.state.wiring[end]) {
      this.stage?.drop();
      return;
    }
    this.sound.play('loose');
    this.do({ type: 'release', end }, end);
  }

  undo() {
    const state = this.history.pop();
    if (!state) return;
    this.turn += 1;
    this.pick(null);
    this.tested = {};
    this.run = act(this.job, state, { type: 'leak', milliamps: state.leak });
    this.draw();
  }

  async tryOut({ switches = {}, milliamps }) {
    $('wall').scrollIntoView();
    this.lookAt('wall');
    if (this.run.state.breaker !== 'on') await this.do({ type: 'breaker' });
    for (const [box, up] of Object.entries(switches)) if (this.run.state.switches[box] !== up) await this.press({ type: 'flip', box });
    if (milliamps !== undefined) {
      await this.do({ type: 'leak', milliamps: 0 });
      for (const box of Object.keys(this.run.state.gfci)) await this.do({ type: 'reset', box });
      await this.do({ type: 'leak', milliamps });
    }
  }

  async showMe() {
    const { job } = this;
    this.open(job);
    const { turn } = this;
    this.touched = this.watching = true;
    $('stage').scrollIntoView({ block: 'nearest' });
    for (const { box, ...run } of demonstrate(job)) {
      if (this.view !== box) {
        this.lookAt(box);
        await wait(STEP_MS);
      }
      if (turn !== this.turn) return;
      this.sound.play('join');
      this.run = run;
      this.draw();
      await wait(STEP_MS);
      if (turn !== this.turn) return;
    }
    this.watching = false;
    this.sound.play('done');
    this.lookAt('wall');
  }

  // ---------------------------------------------------------- picking things

  /** Where the picked wire or screw can go. */
  get targets() {
    return this.picked ? targetsFor(this.job, this.run.state.wiring, this.picked) : [];
  }

  pick(place) {
    this.touched = true;
    if (place === this.picked) return;
    this.picked = place;
    this.stage?.ring(this.targets);
    this.drawKeys();
    this.drawHint();
  }

  /** The way to wire without dragging: pick one end, then the other. */
  tap(place) {
    if (this.testing) {
      this.record(place);
      return;
    }
    const { wiring } = this.run.state;
    const spot = this.targets.includes(place) ? place : this.targets.includes(wiring[place]) ? wiring[place] : null;
    if (this.picked && this.picked !== place && spot) this.join(this.picked, spot);
    else this.pick(this.picked === place ? null : place);
  }

  lookAt(id, jump = false) {
    this.view = id;
    this.stage?.look(id, jump);
    $('views').replaceChildren(...[{ id: 'wall', name: 'Whole Wall' }, ...this.job.boxes].map((view) => {
      const button = make('button', { type: 'button', onclick: () => {
        this.touched = true;
        this.lookAt(view.id);
      } }, view.name);
      button.setAttribute('aria-pressed', String(view.id === id));
      return button;
    }));
  }

  // -------------------------------------------------------------- the tester

  setTesting(on) {
    this.showTesting(on);
    this.pick(null);
    this.drawKeys();
    this.drawDiagram();
    this.drawHint();
  }

  showTesting(on) {
    this.testing = on;
    $('tester').setAttribute('aria-pressed', String(on));
    $('stage').classList.toggle('testing', on);
    if (!on) this.stage?.probe(null);
    this.tip(null);
  }

  isLive(place) {
    return this.run.solution.live(place);
  }

  /** The pen is over a place, or over nothing. */
  reading(place, x, y) {
    if (place && place !== this.lastRead) {
      if (this.isLive(place)) this.sound.play('beep');
      this.record(place);
    }
    this.lastRead = place;
    this.tip(place, x, y);
  }

  record(place) {
    const spot = this.run.state.wiring[place] ?? place;
    // A loose joint hides behind its screw or nut, so keep the wire's own reading.
    this.tested = { ...this.tested, [this.run.solution.live(spot) === this.isLive(place) ? spot : place]: this.isLive(place) };
    this.drawDiagram();
    this.drawKeys();
  }

  // ---------------------------------------------------------------- drawing

  draw() {
    const { job, stage } = this;
    const { state, solution } = this.run;
    const rows = survey(job, state);
    const goals = checkGoals(job, state, rows);
    const finished = goals.every(({ met }) => met);
    if (this.given && !finished) this.given = this.solved = false;
    const justSolved = !this.solved && finished;
    if (justSolved) {
      this.solved = true;
      this.given = this.watching; // being shown is not the same as doing it
    }
    stage?.show(state, solution, { live: this.showLive && !this.mystery, flow: !this.mystery });
    if (this.picked) stage?.ring(this.targets);

    const { tone, text } = this.mystery ? observe(job, state, solution) : explain(job, state, solution, rows);
    $('say').className = `say ${tone}`;
    if ($('say').textContent !== text) $('say').textContent = text;

    this.controls.show(state, (action) => labelOf(job, state, action));
    $('live').hidden = this.mystery;
    $('live').setAttribute('aria-pressed', String(this.showLive));
    $('undo').disabled = this.history.length === 0;
    showGuide(job, goals, { solved: this.solved, next: this.next });
    this.positions.draw(job, state, rows, this.mystery);
    this.drawDiagram();
    this.drawKeys();
    this.drawHint();
    history.replaceState(null, '', writeLink(job, state));
    if (justSolved && !this.given) this.celebrate();
  }

  async celebrate() {
    this.onSolved(this.job);
    const { turn } = this;
    await wait(500);
    if (turn !== this.turn) return;
    this.sound.play('done');
    this.lookAt('wall');
  }

  drawDiagram() {
    const { state, solution } = this.run;
    this.schematic.draw(this.job, state, solution, { live: !this.mystery, flow: !this.mystery, tested: this.testing || this.mystery ? this.tested : {} });
  }

  drawKeys() {
    const { job, picked, targets } = this;
    const { state } = this.run;
    const used = new Set(Object.values(state.wiring));
    const screws = job.boxes.filter(({ part }) => part !== 'panel').flatMap(({ id }) => screwsOf(job, id));
    const places = [...endsOf(job), ...screws.filter((screw) => this.testing || !used.has(screw) || targets.includes(screw))];
    const actions = this.controls.items.map(({ action }) => action).filter(({ type }) => type !== 'leak');
    this.keys.show(job, [
      ...actions.map((what) => ({ what, label: labelOf(job, state, what) })),
      ...places.map((place) => ({ what: place, label: describe(job, this.run, place, { target: targets.includes(place), known: this.known(place) }), picked: place === picked })),
    ]);
  }

  // A hidden fault gives away only what the tester has already touched.
  known(place) {
    if (!this.mystery) return true;
    return this.testing && (place in this.tested || this.run.state.wiring[place] in this.tested);
  }

  drawHint() {
    const { testing, picked, mystery } = this;
    const text = hintFor(this.job, this.run.state, { testing, picked, mystery, fresh: this.history.length === 0 && !this.solved });
    if ($('hint').textContent !== text) $('hint').textContent = text;
  }

  tip(place, x = 0, y = 0) {
    const node = $('tip');
    node.hidden = !place;
    if (!place) return;
    const { solution, state } = this.run;
    const lines = [nameOf(this.job, place)];
    if (!this.mystery || this.testing) {
      const live = solution.live(place);
      const reading = this.testing ? (live ? 'Live' : 'Dead') : `${Math.round(solution.volts(place))} volts, ${live ? 'live' : 'dead'}`;
      lines.push(make('span', { className: live ? 'is-live' : '' }, reading));
    } else if (state.wiring[place]) {
      lines.push(make('span', {}, `On ${nameOf(this.job, state.wiring[place])}`));
    }
    node.replaceChildren(...lines);
    const room = $('stage').clientWidth - node.offsetWidth - 10;
    node.style.transform = `translate(${Math.max(10, Math.min(room, x + 18)).toFixed(0)}px, ${Math.max(10, y - node.offsetHeight - 14).toFixed(0)}px)`;
  }
}
