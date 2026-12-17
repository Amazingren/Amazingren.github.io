"use strict";
// Depth sort real Gaussian centers, back to front, without blocking pointer input.
let positions;
self.onmessage = ({ data }) => {
  if (data.positions) { positions = new Float32Array(data.positions); return; }
  if (!positions) return;
  const n = positions.length / 3, depths = new Float32Array(n);
  const back = data.back;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    // A smaller dot(back, position) is farther from the camera.
    const d = positions[i * 3] * back[0] + positions[i * 3 + 1] * back[1] + positions[i * 3 + 2] * back[2];
    depths[i] = d; lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  const counts = new Uint32Array(65536), bins = new Uint16Array(n);
  const scale = hi > lo ? 65535 / (hi - lo) : 0;
  for (let i = 0; i < n; i++) { const b = Math.min(65535, Math.max(0, Math.floor((depths[i] - lo) * scale))); bins[i] = b; counts[b]++; }
  let total = 0;
  for (let i = 0; i < counts.length; i++) { const count = counts[i]; counts[i] = total; total += count; }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[counts[bins[i]]++] = i;
  self.postMessage({ order: order.buffer, revision: data.revision }, [order.buffer]);
};
