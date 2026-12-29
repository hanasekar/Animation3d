import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const $ = id => document.getElementById(id);

// Own clips are editable key maps. Imported clips stay untouched (read-only) so no data is lost.
export function createAnimation({ selected, onPose, say }) {
  let model, allBones = [], sources = [], clips = [], clip = null, frame = 0, playing = 0, rest = new Map(), bound = [];
  const fps = () => Math.max(1, $('fps').valueAsNumber || 30);
  const newClip = (name, length = 60, keys = new Map()) => ({ name, length, keys });
  const alive = bone => !!model.getObjectByProperty('uuid', bone.uuid);

  function toClip(c) {
    if (c.source) { const out = c.source.clone(); out.name = c.name; return out; }
    const tracks = [];
    for (const [bone, keys] of c.keys) {
      if (!keys.size || !alive(bone)) continue;
      const frames = [...keys.keys()].sort((a, b) => a - b);
      const times = frames.map(f => f / fps());
      for (const [prop, field, Track] of [['position', 'p', THREE.VectorKeyframeTrack], ['quaternion', 'q', THREE.QuaternionKeyframeTrack], ['scale', 's', THREE.VectorKeyframeTrack]])
        tracks.push(new Track(`${bone.uuid}.${prop}`, times, frames.flatMap(f => keys.get(f)[field])));
    }
    return new THREE.AnimationClip(c.name, c.length / fps(), tracks);
  }

  function bind() {
    bound = [];
    for (const track of toClip(clip).tracks) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const target = THREE.PropertyBinding.findNode(model, nodeName)?.[propertyName];
      if (target) bound.push({ target, interpolant: track.createInterpolant() });
    }
  }

  function toRest() {
    for (const [bone, r] of rest) { bone.position.copy(r.p); bone.quaternion.copy(r.q); bone.scale.copy(r.s); }
    model.traverse(o => o.userData.morphRest?.forEach((v, i) => { o.morphTargetInfluences[i] = v; }));
  }

  function apply(time) {
    toRest();
    for (const { target, interpolant } of bound) {
      const v = interpolant.evaluate(time);
      if (Array.isArray(target)) v.forEach((x, i) => { target[i] = x; });
      else target.fromArray(v);
    }
    onPose();
  }

  function draw() {
    $('clip').replaceChildren(...clips.map((c, i) => new Option(c.source ? `${c.name} (imported)` : c.name, i, false, c === clip)));
    $('clipname').value = clip.name;
    $('length').value = clip.length;
    $('length').disabled = !!clip.source;
    $('scrub').max = clip.length;
    $('scrub').value = frame;
    $('frameno').textContent = `Frame ${Math.round(frame)} / ${clip.length}`;
    const keys = clip.keys.get(selected());
    $('keys').replaceChildren(...[...(keys?.keys() || [])].filter(f => f <= clip.length).map(f => {
      const dot = document.createElement('i');
      dot.style.left = `${f / clip.length * 100}%`;
      dot.title = `Frame ${f}: click to go there, drag to move`;
      dot.onpointerdown = e => dot.setPointerCapture(e.pointerId);
      dot.onpointerup = e => {
        const r = $('keys').getBoundingClientRect();
        const to = Math.round(THREE.MathUtils.clamp((e.clientX - r.left) / r.width, 0, 1) * clip.length);
        if (to !== f) { keys.set(to, keys.get(f)); keys.delete(f); bind(); }
        go(to);
      };
      return dot;
    }));
  }

  function go(f) {
    if (!model) return;
    frame = THREE.MathUtils.clamp(f, 0, clip.length);
    apply(frame / fps());
    draw();
  }

  function stop() {
    cancelAnimationFrame(playing);
    playing = 0;
    $('play').textContent = 'Play';
  }

  function play() {
    if (!model) return;
    if (playing) { stop(); return go(Math.round(frame)); }
    if (frame >= clip.length) frame = 0;
    bind();
    const start = performance.now() - frame / fps() * 1000;
    const tick = now => {
      let f = Math.max(0, (now - start) / 1000 * fps());
      if ($('loop').checked) f %= clip.length;
      if (f >= clip.length) { stop(); return go(clip.length); }
      frame = f;
      apply(f / fps());
      $('scrub').value = f;
      $('frameno').textContent = `Frame ${Math.floor(f)} / ${clip.length}`;
      playing = requestAnimationFrame(tick);
    };
    $('play').textContent = 'Pause';
    playing = requestAnimationFrame(tick);
  }

  function choose(c) {
    stop();
    clip = c;
    bind();
    go(0);
  }

  function insert() {
    const bone = selected();
    if (!bone) return say('Select a bone, pose it, then insert a key.');
    if (clip.source) return say('Imported clips are read-only. Press New clip to animate.');
    stop();
    frame = Math.round(frame);
    if (!clip.keys.has(bone)) clip.keys.set(bone, new Map());
    clip.keys.get(bone).set(frame, { p: bone.position.toArray(), q: bone.quaternion.toArray(), s: bone.scale.toArray() });
    bind();
    draw();
  }

  async function exportGlb() {
    if (!model) return;
    stop();
    toRest();
    try {
      const animations = clips.map(toClip).filter(c => c.tracks.length);
      const data = await new GLTFExporter().parseAsync(model, { binary: true, animations, onlyVisible: false });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data]));
      a.download = 'animated.glb';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say(`Exporting ${animations.length} animation clips.`);
    } catch (err) {
      console.error(err);
      say(`Export failed: ${err.message}`);
    }
    go(frame);
  }

  $('play').onclick = play;
  $('stop').onclick = () => { stop(); go(0); };
  $('prev').onclick = () => { stop(); go(Math.round(frame) - 1); };
  $('next').onclick = () => { stop(); go(Math.round(frame) + 1); };
  $('scrub').oninput = () => { stop(); go($('scrub').valueAsNumber); };
  $('key').onclick = insert;
  $('unkey').onclick = () => {
    if (clip?.keys.get(selected())?.delete(Math.round(frame))) { bind(); go(frame); }
  };
  $('clip').onchange = () => choose(clips[$('clip').value]);
  $('new').onclick = () => { if (model) { clips.push(newClip(`Clip ${clips.length + 1}`)); choose(clips.at(-1)); } };
  $('dup').onclick = () => {
    if (!model) return;
    const keys = new Map([...clip.keys].map(([b, k]) => [b, new Map(k)]));
    clips.push({ ...clip, name: `${clip.name} copy`, keys });
    choose(clips.at(-1));
  };
  $('drop').onclick = () => {
    if (!model || !confirm(`Delete "${clip.name}"?`)) return;
    clips.splice(clips.indexOf(clip), 1);
    if (!clips.length) clips.push(newClip('Clip 1'));
    choose(clips[0]);
  };
  $('clipname').onchange = () => { if (clip) { clip.name = $('clipname').value.trim() || clip.name; draw(); } };
  $('length').onchange = () => { if (clip) { clip.length = Math.max(1, Math.round($('length').valueAsNumber) || clip.length); go(frame); } };
  $('fps').onchange = () => { if (clip) { stop(); bind(); go(frame); } };
  $('export').onclick = exportGlb;

  return {
    load(root, bones, imported) {
      stop();
      model = root;
      allBones = bones;
      sources = imported;
      rest = new Map(bones.map(b => [b, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }]));
      root.traverse(o => { if (o.morphTargetInfluences) o.userData.morphRest = [...o.morphTargetInfluences]; });
      clips = imported.map(c => ({ ...newClip(c.name, Math.max(1, Math.round(c.duration * fps()))), source: c }));
      clips.push(newClip('New animation'));
      choose(clips.at(-1));
    },
    refresh() { if (model) draw(); },
    hasWork: () => clips.some(c => c.keys.size),
    insert, play,
    playing: () => !!playing,
    dump: () => ({ fps: fps(), current: clips.indexOf(clip), frame: Math.round(frame), clips: clips.map(c => ({
      name: c.name, length: c.length, source: sources.indexOf(c.source),
      keys: [...c.keys].filter(([b, k]) => k.size && allBones.includes(b)).map(([b, k]) => [allBones.indexOf(b), [...k]])
    })) }),
    // Rebuilds clips; the caller restores the pose afterwards.
    restore(d) {
      stop();
      $('fps').value = d.fps;
      clips = d.clips.map(c => ({ name: c.name, length: c.length, source: sources[c.source],
        keys: new Map(c.keys.map(([i, k]) => [allBones[i], new Map(k)])) }));
      clip = clips[d.current];
      frame = d.frame;
      bind();
      apply(frame / fps());
      draw();
    }
  };
}
