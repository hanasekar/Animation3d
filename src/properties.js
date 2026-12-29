import { MathUtils } from 'three';

export function createProperties(onEdit) {
  const name = document.getElementById('name');
  const reset = document.getElementById('reset');
  const rest = new Map();
  const inputs = [];
  let bone = null;
  for (const [key, title] of [['position', 'Position'], ['rotation', 'Rotation°'], ['scale', 'Scale']]) {
    for (const axis of 'xyz') {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'number';
      input.step = key === 'rotation' ? 5 : 0.05;
      input.disabled = true;
      input.onchange = () => {
        const v = input.valueAsNumber;
        if (!Number.isFinite(v)) return refresh();
        bone[key][axis] = key === 'rotation' ? MathUtils.degToRad(v) : v;
        onEdit();
      };
      label.append(`${title} ${axis.toUpperCase()}`, input);
      document.getElementById('fields').append(label);
      inputs.push({ input, key, axis });
    }
  }
  function refresh() {
    for (const { input, key, axis } of inputs) {
      input.disabled = !bone;
      const v = bone ? bone[key][axis] : NaN;
      input.value = bone ? +(key === 'rotation' ? MathUtils.radToDeg(v) : v).toFixed(4) : '';
    }
    name.textContent = bone ? bone.name : 'No bone selected';
    reset.disabled = !rest.has(bone);
  }
  reset.onclick = () => {
    const r = rest.get(bone);
    bone.position.copy(r.p);
    bone.quaternion.copy(r.q);
    bone.scale.copy(r.s);
    onEdit();
  };
  return {
    refresh,
    load(bones) {
      rest.clear();
      bones.forEach(b => rest.set(b, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
      bone = null;
      refresh();
    },
    show(b) { bone = b; refresh(); }
  };
}
