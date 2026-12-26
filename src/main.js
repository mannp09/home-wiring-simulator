import { FAULTS } from './content/faults.js';
import { JOBS } from './content/jobs.js';
import { readLink } from './core/link.js';
import { App } from './view/app.js';
import { $ } from './view/dom.js';
import { Menu } from './view/menu.js';
import { readDone, writeDone } from './view/progress.js';
import { Stage } from './view/stage.js';

const ALL = [...JOBS, ...FAULTS];
const done = readDone(ALL.map(({ id }) => id));

function makeStage() {
  try {
    return new Stage($('canvas'), {
      still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onFrame: () => app.keys.follow(),
    });
  } catch {
    $('stage').classList.add('flat');
    $('missing').hidden = false;
    return null;
  }
}

const app = new App({
  stage: makeStage(),
  nextOf: (job) => ALL[ALL.indexOf(job) + 1],
  onMenu: (job) => menu.show(job),
  onSolved: (job) => {
    done.add(job.id);
    writeDone(done);
    menu.show(job);
  },
});
const menu = new Menu([{ name: 'Wire It', jobs: JOBS }, { name: 'Find The Fault', jobs: FAULTS }], done, (job) => app.open(job));

function openLink() {
  const { job, saved } = readLink(location.hash, ALL);
  app.open(job, saved);
}

// Section links in the page change the hash too. Only a circuit link opens a circuit.
addEventListener('hashchange', () => {
  if (location.hash.startsWith('#job=')) openLink();
});
openLink();
