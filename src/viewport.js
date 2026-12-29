import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export function createViewport(el, { onPick, onTransform, onDragEnd }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  el.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 2.5), new THREE.GridHelper(10, 20), new THREE.AxesHelper(1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const persp = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
  let camera = persp;
  // Orthographic size follows the current viewing distance; wheel zoom changes camera.zoom.
  const fit = (half, aspect) => { Object.assign(flat, { left: -half * aspect, right: half * aspect, top: half, bottom: -half }); flat.updateProjectionMatrix(); };
  camera.position.set(2, 2, 4);

  const joints = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#7fd4ff', size: 7, sizeAttenuation: false, depthTest: false }));
  joints.frustumCulled = false;
  scene.add(joints);
  let pending = false, wire = false, showBones = true;
  const materials = () => { const list = []; model?.traverse(o => o.material && list.push(...[o.material].flat())); return list; };
  const render = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; joints.geometry.dispose(); joints.geometry = new THREE.BufferGeometry().setFromPoints(bones.map(b => b.getWorldPosition(new THREE.Vector3()))); const list = wire ? materials() : [], was = list.map(m => m.wireframe); list.forEach(m => { m.wireframe = true; }); renderer.render(scene, camera); list.forEach((m, i) => { m.wireframe = was[i]; }); });
  };
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.addEventListener('change', render);
  const gizmo = new TransformControls(camera, renderer.domElement);
  gizmo.setMode('rotate');
  gizmo.setSpace('local');
  scene.add(gizmo.getHelper());
  gizmo.addEventListener('change', render);
  gizmo.addEventListener('objectChange', onTransform);
  gizmo.addEventListener('dragging-changed', e => { orbit.enabled = !e.value; if (!e.value) onDragEnd(); });

  const marker = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffb02e', depthTest: false }));
  marker.visible = false;
  marker.renderOrder = 1;
  scene.add(marker);

  // Pick the bone joint nearest to the click, in screen pixels.
  let down = null, bones = [], size = 1;
  renderer.domElement.addEventListener('pointerdown', e => { down = gizmo.axis ? null : [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    let best = null, dist = 14;
    for (const bone of bones) {
      bone.getWorldPosition(v).project(camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - e.clientX, (1 - v.y) / 2 * r.height + r.top - e.clientY);
      if (d < dist) { dist = d; best = bone; }
    }
    if (best) onPick(best);
  });

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = el;
    renderer.setSize(w, h);
    persp.aspect = w / h;
    persp.updateProjectionMatrix();
    fit(flat.top, w / h);
    render();
  }).observe(el);

  let model = null, helper = null;
  function frame() {
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const centre = box.getCenter(new THREE.Vector3());
    size = box.getSize(new THREE.Vector3()).length() || 1;
    orbit.target.copy(centre);
    camera.position.copy(centre).add(new THREE.Vector3(0.5, 0.3, 1).multiplyScalar(size));
    for (const c of [persp, flat]) { c.near = size / 100; c.far = size * 100; c.updateProjectionMatrix(); }
    flat.zoom = 1;
    fit(size * 0.55, persp.aspect);
    marker.scale.setScalar(size * 0.01);
    orbit.update();
    render();
  }

  function dispose(root) {
    root.traverse(o => {
      o.geometry?.dispose();
      o.skeleton?.dispose();
      for (const m of [o.material].flat().filter(Boolean)) {
        Object.values(m).forEach(v => v?.isTexture && v.dispose());
        m.dispose();
      }
    });
  }

  return {
    gizmo, render, frame,
    setQuality(ratio) { renderer.setPixelRatio(Math.min(devicePixelRatio, ratio)); renderer.setSize(el.clientWidth, el.clientHeight); render(); },
    toggleOrtho() {
      const next = camera === persp ? flat : persp;
      next.position.copy(camera.position);
      next.quaternion.copy(camera.quaternion);
      if (next === flat) { flat.zoom = 1; fit(camera.position.distanceTo(orbit.target) * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)), persp.aspect); }
      camera = orbit.object = gizmo.camera = next;
      orbit.update();
      render();
      return camera === flat;
    },
    toggleWire() { wire = !wire; render(); return wire; },
    toggleBones() { showBones = !showBones; joints.visible = showBones; if (helper) helper.visible = showBones; render(); return showBones; },
    refreshSkeleton() {
      scene.remove(helper);
      helper.dispose();
      helper = new THREE.SkeletonHelper(model);
      helper.visible = showBones;
      scene.add(helper);
      render();
    },
    deselect() { gizmo.detach(); marker.visible = false; render(); },
    look(x, y, z) {
      const d = camera.position.distanceTo(orbit.target);
      camera.position.set(x, y, z).normalize().multiplyScalar(d).add(orbit.target);
      orbit.update();
      render();
    },
    setModel(root, list) {
      gizmo.detach();
      marker.visible = false;
      if (model) { scene.remove(model, helper); dispose(model); helper.dispose(); }
      model = root;
      bones = list;
      root.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
      helper = new THREE.SkeletonHelper(root);
      helper.visible = showBones;
      scene.add(root, helper);
      frame();
    },
    select(bone) {
      gizmo.attach(bone);
      marker.visible = true;
      this.syncMarker();
    },
    syncMarker() {
      if (gizmo.object) gizmo.object.getWorldPosition(marker.position);
      render();
    }
  };
}
