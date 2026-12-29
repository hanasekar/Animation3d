import * as THREE from 'three';

// Manual skeleton editing. Only bones made here can be changed structurally,
// so imported skin bindings are never broken. Mirror plane: the model's centre X.
export function createRig() {
  let root, bones = [], mid = 0, size = 1;
  const swap = n => n.replace(/Left|Right/, s => s === 'Left' ? 'Right' : 'Left');
  const unique = base => {
    let name = base, i = 2;
    while (root.getObjectByName(name)) name = `${base}_${i++}`;
    return name;
  };
  const worldPos = b => b.getWorldPosition(new THREE.Vector3());

  function make(name, parent, world) {
    const bone = new THREE.Bone();
    bone.name = unique(name);
    bone.userData.created = true;
    parent.add(bone);
    parent.updateWorldMatrix(true, false);
    bone.position.copy(parent.worldToLocal(world.clone()));
    bones.push(bone);
    return bone;
  }

  function copyTo(bone, twin) {
    const p = worldPos(bone);
    p.x = 2 * mid - p.x;
    const q = bone.getWorldQuaternion(new THREE.Quaternion());
    q.set(q.x, -q.y, -q.z, q.w);
    twin.parent.updateWorldMatrix(true, false);
    twin.position.copy(twin.parent.worldToLocal(p));
    twin.quaternion.copy(twin.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    twin.scale.copy(bone.scale);
    twin.updateWorldMatrix(false, true);
  }

  return {
    load(model, list) {
      root = model;
      bones = list;
      root.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(root);
      const empty = box.isEmpty();
      mid = empty ? 0 : (box.min.x + box.max.x) / 2;
      size = empty ? 1 : box.getSize(new THREE.Vector3()).length();
    },
    // Bones are referenced by list index: imported bones first, then added ones (parents before children).
    dump: () => bones.filter(b => b.userData.created).map(b => ({ name: b.name, parent: bones.indexOf(b.parent), twin: bones.indexOf(b.userData.twin),
      p: b.position.toArray(), q: b.quaternion.toArray(), s: b.scale.toArray() })),
    restore(list) {
      for (let i = bones.length - 1; i >= 0; i--) if (bones[i].userData.created) { bones[i].removeFromParent(); bones.splice(i, 1); }
      const base = bones.length;
      for (const d of list) {
        const bone = new THREE.Bone();
        bone.name = d.name;
        bone.userData.created = true;
        bone.position.fromArray(d.p); bone.quaternion.fromArray(d.q); bone.scale.fromArray(d.s);
        (bones[d.parent] || root).add(bone);
        bones.push(bone);
      }
      list.forEach((d, i) => {
        if (d.twin >= 0) Object.defineProperty(bones[base + i].userData, 'twin', { value: bones[d.twin], writable: true, configurable: true });
      });
    },
    hasWork: () => bones.some(b => b.userData.created),
    add(parent) {
      const at = parent ? worldPos(parent) : new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
      if (!Number.isFinite(at.x)) at.set(0, 0, 0);
      if (parent) at.y += size * 0.08;
      return make(parent ? 'Bone' : 'Root', parent || root, at);
    },
    // Update or create counterparts for a bone and its children. Returns true if bones were added.
    mirror(start) {
      let added = false;
      start.updateWorldMatrix(true, true);
      const list = [];
      start.traverse(b => b.userData.created && list.push(b));
      for (const bone of list) {
        let twin = bone.userData.twin;
        if (!twin) {
          const p = worldPos(bone);
          if (Math.abs(p.x - mid) < size * 0.01) continue;
          if (!/Left|Right/.test(bone.name)) bone.name = unique((p.x > mid ? 'Left' : 'Right') + bone.name);
          // Object links live outside userData.created so they are never serialised by accident.
          twin = make(swap(bone.name), bone.parent.userData.twin || bone.parent, p);
          Object.defineProperty(bone.userData, 'twin', { value: twin, writable: true, configurable: true });
          Object.defineProperty(twin.userData, 'twin', { value: bone, writable: true, configurable: true });
          added = true;
        }
        copyTo(bone, twin);
      }
      return added;
    },
    rename(bone, text) {
      const name = text.trim();
      if (!bone?.userData.created || !name || name === bone.name) return;
      bone.name = unique(name);
      const twin = bone.userData.twin;
      if (twin && swap(bone.name) !== bone.name) twin.name = unique(swap(bone.name));
    },
    remove(bone, both) {
      if (!bone?.userData.created) return false;
      let imported = false;
      const targets = [bone, both && bone.userData.twin].filter(Boolean);
      targets.forEach(t => t.traverse(o => { if (!o.userData.created) imported = true; }));
      if (imported) return false;
      for (const target of targets) {
        target.traverse(o => {
          if (o.userData.twin) o.userData.twin.userData.twin = null;
          const i = bones.indexOf(o);
          if (i >= 0) bones.splice(i, 1);
        });
        target.removeFromParent();
      }
      return true;
    }
  };
}
