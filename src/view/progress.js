// Which jobs have been finished on this device.

const KEY = 'live-wire.done';

export function readDone(known) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return new Set(Array.isArray(saved) ? saved.filter((id) => known.includes(id)) : []);
  } catch {
    return new Set();
  }
}

export function writeDone(done) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...done]));
  } catch {
    // Private windows may refuse storage. The page works the same without it.
  }
}
