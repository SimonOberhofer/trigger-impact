// White side views of the weapons for menus and HUD, drawn once and fetched without waiting for the graphics card.
import * as THREE from 'three';
import { V } from '../util.js';
import { bare, weaponModel } from '../weapons/models.js';
const W = 384,
  H = 144;

/** draws those in `ids` one after the other. Each gets into `icons` by itself, a few pictures later; what it returns resolves when all of them have */
export function* silhouettes(gl, ids, icons) {
  const scene = new THREE.Scene(),
    target = new THREE.WebGLRenderTarget(W, H, { samples: 4 }),
    cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.1875, -0.1875, 0.1, 5),
    shots = [];
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  cam.position.set(-2, 0, 0);
  cam.lookAt(0, 0, 0);
  for (const id of ids) {
    const m = weaponModel(id),
      { group } = m;
    bare(m);
    group.rotation.x = m.turn || 0;
    scene.add(group);
    const box = new THREE.Box3().setFromObject(group),
      size = box.getSize(V());
    group.position.sub(box.getCenter(V()));
    const k = Math.max(size.z, (size.y * W) / H) * 0.52;
    cam.left = -k;
    cam.right = k;
    cam.top = (k * H) / W;
    cam.bottom = -cam.top;
    cam.updateProjectionMatrix();
    gl.setClearColor(0, 0);
    gl.setRenderTarget(null); // reading pixels leaves the multisampled target unbound, so bind it afresh
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, cam);
    shots.push(
      gl.readRenderTargetPixelsAsync(target, 0, 0, W, H, new Uint8Array(W * H * 4)).then(
        px => void (icons[id] = pictureOf(px)),
        () => {} // the game works without the picture
      )
    );
    gl.setRenderTarget(null);
    gl.setClearColor(0, 1);
    scene.remove(group);
    yield;
  }
  return Promise.all(shots).then(() => target.dispose());
}
/** white, and as visible as the weapon covers it */
function pictureOf(px) {
  const cv = document.createElement('canvas'),
    x = cv.getContext('2d'),
    im = x.createImageData(W, H);
  cv.width = W;
  cv.height = H;
  for (let i = 0; i < W * H; i++) {
    const d = (W * H - 1 - i) * 4; // turned by half a turn: muzzle to the right, rows top down
    im.data[d] = im.data[d + 1] = im.data[d + 2] = 255;
    im.data[d + 3] = px[i * 4 + 3];
  }
  x.putImageData(im, 0, 0);
  return cv.toDataURL();
}
