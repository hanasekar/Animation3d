import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadModel(file) {
  const data = await file.arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(data, '');
  const bones = [];
  let skinned = 0;
  gltf.scene.traverse(o => {
    if (o.isBone) bones.push(o);
    if (o.isSkinnedMesh) skinned++;
  });
  return { root: gltf.scene, clips: gltf.animations, bones, skinned };
}
