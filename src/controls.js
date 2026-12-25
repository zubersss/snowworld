// Left thumb walks, right thumb looks. The stick is only drawn while a thumb is on it.
import * as THREE from 'three/webgpu';
export function createControls(root, camera, land) {
  const stick = document.createElement('div'); stick.className = 'stick'; stick.innerHTML = '<i></i>'; root.append(stick); const knob = stick.firstChild;
  let move = null, look = null, yaw = 0, pitch = 0, vx = 0, vz = 0, on = false, bob = 0, y = null; const keys = new Set();
  const down = e => { if (!on) return; if (e.clientX < innerWidth * .45 && !move) { move = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; stick.classList.add('on'); knob.style.transform = ''; } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const drag = e => { if (move?.id === e.pointerId) { let x = e.clientX - move.x, y = e.clientY - move.y, l = Math.hypot(x, y), m = 52; if (l > m) { x *= m / l; y *= m / l; } move.dx = x / m; move.dy = y / m; knob.style.transform = `translate(${x}px,${y}px)`; } else if (look?.id === e.pointerId) { yaw -= (e.clientX - look.x) * .0042; pitch = Math.max(-1.2, Math.min(1.1, pitch - (e.clientY - look.y) * .0036)); look.x = e.clientX; look.y = e.clientY; } };
  const up = e => { if (move?.id === e.pointerId) { move = null; stick.classList.remove('on'); } if (look?.id === e.pointerId) look = null; };
  root.addEventListener('pointerdown', down); addEventListener('pointermove', drag); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', e => keys.add(e.code)); addEventListener('keyup', e => keys.delete(e.code));
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    set on(v) { on = v; if (v) { e.setFromQuaternion(camera.quaternion, 'YXZ'); yaw = e.y; pitch = e.x; y = null; } else { move = look = null; stick.classList.remove('on'); } }, get on() { return on; },
    update(dt) {
      if (!on) return; let dx = move?.dx ?? 0, dy = move?.dy ?? 0; if (keys.has('KeyW')) dy = -1; if (keys.has('KeyS')) dy = 1; if (keys.has('KeyA')) dx = -1; if (keys.has('KeyD')) dx = 1;
      const l = Math.min(1, Math.hypot(dx, dy)), sp = l > .92 ? 5.6 : l * 2.6, k = l ? sp / Math.hypot(dx, dy) : 0, s = Math.sin(yaw), c = Math.cos(yaw), tx = (dx * c + dy * s) * k, tz = (-dx * s + dy * c) * k, a = 1 - Math.exp(-dt * 9); vx += (tx - vx) * a; vz += (tz - vz) * a;
      const p = camera.position, step = (x, z) => { const h = land.height(x, z), h0 = land.height(p.x, p.z), d = Math.hypot(x - p.x, z - p.z); return Math.abs(x) < 168 && Math.abs(z) < 168 && h > -1.0 && (h - h0) < d * 1.05 + .004; };
      const nx = p.x + vx * dt, nz = p.z + vz * dt; if (step(nx, nz)) { p.x = nx; p.z = nz; } else if (step(nx, p.z)) { p.x = nx; vz *= .5; } else if (step(p.x, nz)) { p.z = nz; vx *= .5; } else { vx = vz = 0; }
      const v = Math.hypot(vx, vz); bob += v * dt * 1.9; const want = land.height(p.x, p.z) + 1.72; y = y == null ? p.y : y + (want - y) * (1 - Math.exp(-dt * 11)); p.y = y + Math.sin(bob * 2) * .022 * Math.min(1, v / 3);
      e.set(pitch, yaw, Math.sin(bob) * .0035 * Math.min(1, v / 3)); camera.quaternion.setFromEuler(e);
    },
  };
}
