import { createViewport } from './viewport.js';
import { loadModel } from './importer.js';
import { buildTree } from './hierarchy.js';
import { createProperties } from './properties.js';
import { createRig } from './rig.js';
import { createAnimation } from './anim.js';
import { createProject } from './project.js';

const $ = id => document.getElementById(id);
let highlight, model, selected = null, mirroring = true;
const rig = createRig();
const anim = createAnimation({
  selected: () => selected,
  onPose: () => { props.refresh(); view.syncMarker(); },
  say: text => { $('status').textContent = text; }
});
const view = createViewport($('view'), {
  onPick: select,
  onTransform: () => edited(false),
  onDragEnd: () => edited(true)
});
const props = createProperties(() => edited(true));

function select(bone) {
  selected = bone;
  if (bone) { view.select(bone); highlight(bone); } else view.deselect();
  props.show(bone);
  const own = !!bone?.userData.created;
  $('remove').disabled = $('rename').disabled = !own;
  $('rename').value = own ? bone.name : '';
  anim.refresh();
}

// Live drags update existing twins; new twins are only made once an edit is finished.
function edited(done) {
  if (selected && mirroring && (done || selected.userData.twin) && rig.mirror(selected)) rebuild(selected);
  props.refresh();
  view.syncMarker();
}

function rebuild(bone) {
  view.refreshSkeleton();
  highlight = buildTree($('tree'), model, select);
  select(bone);
}

$('add').onclick = () => {
  const bone = rig.add(selected);
  if (mirroring) rig.mirror(bone);
  rebuild(bone);
};
function removeSelected() {
  if (!selected) return;
  if (rig.remove(selected, mirroring)) rebuild(null);
  else $('status').textContent = 'Only bones you added can be deleted.';
}
$('remove').onclick = removeSelected;
$('rename').onchange = () => { rig.rename(selected, $('rename').value); rebuild(selected); };
$('mirror').onclick = () => {
  mirroring = !mirroring;
  $('mirror').textContent = `Mirror: ${mirroring ? 'on' : 'off'}`;
  $('mirror').classList.toggle('on', mirroring);
};
$('wire').onclick = () => $('wire').classList.toggle('on', view.toggleWire());
$('bones').onclick = () => $('bones').classList.toggle('on', view.toggleBones());
$('ortho').onclick = () => $('ortho').classList.toggle('on', view.toggleOrtho());
$('quality').onchange = () => view.setQuality(+$('quality').value);
$('front').onclick = () => view.look(0, 0, 1);
$('side').onclick = () => view.look(1, 0, 0);
$('top').onclick = () => view.look(0, 1, 0.001);

async function openModel(fileName, bytes) {
  $('status').textContent = `Loading ${fileName}…`;
  try {
    const { root, clips, bones, skinned } = await loadModel(new Blob([bytes]));
    model = root;
    Object.defineProperty(root.userData, 'list', { value: bones, configurable: true });
    rig.load(root, bones);
    selected = null;
    view.setModel(root, bones);
    props.load(bones);
    highlight = buildTree($('tree'), root, select);
    anim.load(root, bones, clips);
    select(null);
    $('add').disabled = false;
    $('status').textContent = bones.length ? `${fileName}: ${bones.length} bones, ${skinned} skinned meshes, ${clips.length} animations`
      : 'This model does not contain a skeleton. Press Add bone to start one.';
    return true;
  } catch (err) {
    console.error(err);
    $('status').textContent = `Could not load ${fileName}: ${err.message}. Use a .glb or a self-contained .gltf.`;
    return false;
  }
}

const project = createProject({
  openModel,
  busy: () => anim.playing() || view.gizmo.dragging,
  say: text => { $('status').textContent = text; },
  capture: () => ({ rig: rig.dump(), anim: anim.dump(), selected: model.userData.list.indexOf(selected),
    pose: model.userData.list.map(b => [b.position.toArray(), b.quaternion.toArray(), b.scale.toArray()]) }),
  restore(state) {
    rig.restore(state.rig);
    anim.restore(state.anim);
    state.pose.forEach(([p, q, s], i) => { const b = model.userData.list[i]; b.position.fromArray(p); b.quaternion.fromArray(q); b.scale.fromArray(s); });
    rebuild(model.userData.list[state.selected] || null);
    view.syncMarker();
  }
});

$('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || (project.dirty() && !confirm('Discard unsaved changes and import a new model?'))) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (await openModel(file.name, bytes)) project.imported(file.name, bytes);
};

function mode(m) {
  view.gizmo.setMode(m === 'move' ? 'translate' : 'rotate');
  for (const id of ['rotate', 'move']) $(id).classList.toggle('on', id === m);
}
$('rotate').onclick = () => mode('rotate');
$('move').onclick = () => mode('move');
$('frame').onclick = view.frame;
$('space').onclick = () => {
  const next = view.gizmo.space === 'local' ? 'world' : 'local';
  view.gizmo.setSpace(next);
  $('space').textContent = `Space: ${next}`;
};
addEventListener('keydown', e => {
  if (['INPUT', 'SELECT'].includes(e.target.tagName) || (e.key === ' ' && e.target.tagName === 'BUTTON') || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'e') mode('rotate');
  if (k === 'w') mode('move');
  if (k === 'f') view.frame();
  if (k === 'k') anim.insert();
  if (k === ' ') { e.preventDefault(); anim.play(); }
  if (k === 'delete') removeSelected();
});
