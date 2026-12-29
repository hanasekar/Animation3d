// Project files, undo/redo and the unsaved-changes flag.
const $ = id => document.getElementById(id);

export function createProject({ capture, restore, openModel, busy, say }) {
  let glb = null, name = '', path = null, past = [], future = [], clean = '';
  const work = s => JSON.stringify([s.rig, s.anim.fps, s.anim.clips]);
  const dirty = () => !!past.length && work(past.at(-1)) !== clean;
  const title = () => { document.title = `${dirty() ? '• ' : ''}${name || 'Untitled'} - Rig & Animate Studio`; };

  function commit() {
    if (!glb || busy()) return;
    const now = capture(), last = past.at(-1);
    if (JSON.stringify(now) === JSON.stringify(last)) return;
    // Moving the playhead or switching clips is not an undo step of its own.
    const moved = work(now) === work(last) && (now.anim.frame !== last.anim.frame || now.anim.current !== last.anim.current);
    if (moved) past[past.length - 1] = now;
    else { past.push(now); if (past.length > 100) past.shift(); future = []; }
    title();
  }
  function step(from, to) {
    commit();
    if (from === past ? past.length < 2 : !future.length) return say('Nothing to undo or redo.');
    to.push(from.pop());
    restore(past.at(-1));
    title();
    say(from === past ? 'Undone.' : 'Redone.');
  }
  const undo = () => step(past, future), redo = () => step(future, past);

  async function save(as) {
    if (!glb) return say('Import a model before saving.');
    commit();
    const state = past.at(-1);
    try {
      const file = await window.files.save(as ? null : path, { version: 1, name, state }, glb);
      if (!file) return;
      path = file;
      clean = work(state);
      title(); list();
      say(`Saved ${file}`);
    } catch (err) { say(`Save failed: ${err.message}`); }
  }
  async function open(file) {
    if (dirty() && !confirm('Discard unsaved changes?')) return;
    try {
      const got = await window.files.open(file);
      if (!got) return;
      if (!await openModel(got.doc.name, got.glb)) return;
      glb = got.glb; name = got.doc.name;
      restore(got.doc.state);
      path = got.path;
      past = [capture()];
      clean = work(past[0]);
      title(); list();
    } catch (err) { say(`Could not open the project: ${err.message}`); }
  }
  async function list() {
    const files = await window.files.recent();
    $('recent').replaceChildren(new Option('Recent projects', ''), ...files.map(f => new Option(f.split(/[\\/]/).pop(), f)));
  }

  for (const type of ['pointerup', 'change', 'click', 'keyup']) addEventListener(type, () => setTimeout(commit));
  addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = false; } });
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    const run = k === 's' ? () => save(e.shiftKey) : k === 'o' ? () => open() : k === 'z' ? (e.shiftKey ? redo : undo) : k === 'y' ? redo : null;
    if (run) { e.preventDefault(); run(); }
  });
  $('newproj').onclick = () => location.reload();
  $('open').onclick = () => open();
  $('save').onclick = () => save(false);
  $('saveas').onclick = () => save(true);
  $('undo').onclick = undo;
  $('redo').onclick = redo;
  $('recent').onchange = () => { const f = $('recent').value; $('recent').value = ''; if (f) open(f); };
  list();

  return {
    dirty,
    imported(fileName, bytes) { glb = bytes; name = fileName; path = null; past = [capture()]; future = []; clean = ''; title(); }
  };
}
