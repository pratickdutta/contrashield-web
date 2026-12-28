// Position-based cloth solver, run once offline to get folds that gravity really makes.
import { clamp } from './lib.mjs'

/**
 * nu x nv particle grid. pos: Float64Array xyz. rest(i, j, di, dj) gives the rest length to a neighbour.
 * colliders: [{a:[x,y,z], b:[x,y,z], r, sx?, sz?}] capsules, optionally squashed in x or z.
 */
export function simulate({ nu, nv, closed, pos, rest, pinned, colliders, steps = 260, iters = 14, gravity = -9.8, bend = 0.06, damping = 0.985, friction = 0.5, thickness = 0.006, selfEvery = 0, wind = null, tether = null }) {
  const id = (i, j) => j * nu + ((i + nu) % nu), N = nu * nv
  const prev = pos.slice(), w = new Float64Array(N).fill(1)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (pinned(i, j)) w[id(i, j)] = 0
  const A = [], B = [], L = [], K = []
  const add = (i, j, di, dj, k) => {
    const i2 = i + di, j2 = j + dj
    if (j2 < 0 || j2 >= nv || (!closed && (i2 < 0 || i2 >= nu)) || w[id(i, j)] + w[id(i2, j2)] === 0) return
    A.push(id(i, j)); B.push(id(i2, j2)); L.push(rest(i, j, di, dj)); K.push(k)
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    add(i, j, 1, 0, 1); add(i, j, 0, 1, 1); add(i, j, 1, 1, 0.45); add(i, j, -1, 1, 0.45); add(i, j, 2, 0, bend); add(i, j, 0, 2, bend)
  }
  const dt2 = 1 / 3600, reach = tether ? Array.from({ length: nv }, (_, j) => tether(j)) : null // longest allowed distance from the pinned top row
  if (process.env.FAST) steps = 3 // shape check without waiting for the cloth
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < N; k++) {
      if (!w[k]) continue
      const o = k * 3, f = wind ? wind(pos[o], pos[o + 1], pos[o + 2], s) : [0, 0, 0]
      for (let c = 0; c < 3; c++) { const v = (pos[o + c] - prev[o + c]) * damping; prev[o + c] = pos[o + c]; pos[o + c] += v + ((c === 1 ? gravity : 0) + f[c]) * dt2 }
    }
    for (let it = 0; it < iters; it++) {
      for (let q = 0; q < A.length; q++) {
        const a = A[q], b = B[q], wa = w[a], wb = w[b], x = a * 3, y = b * 3
        const dx = pos[y] - pos[x], dy = pos[y + 1] - pos[x + 1], dz = pos[y + 2] - pos[x + 2], d = Math.hypot(dx, dy, dz) || 1e-9
        const f = ((d - L[q]) / d) * K[q] / (wa + wb)
        pos[x] += dx * f * wa; pos[x + 1] += dy * f * wa; pos[x + 2] += dz * f * wa
        pos[y] -= dx * f * wb; pos[y + 1] -= dy * f * wb; pos[y + 2] -= dz * f * wb
      }
      if (reach && it === iters - 1) for (let k = nu; k < N; k++) {
        if (!w[k]) continue
        const o = k * 3, t = (k % nu) * 3, dx = pos[o] - pos[t], dy = pos[o + 1] - pos[t + 1], dz = pos[o + 2] - pos[t + 2], d = Math.hypot(dx, dy, dz), m = reach[(k / nu) | 0]
        if (d > m) { pos[o] = pos[t] + (dx * m) / d; pos[o + 1] = pos[t + 1] + (dy * m) / d; pos[o + 2] = pos[t + 2] + (dz * m) / d }
      }
      if (it % 3 === 2 || it === iters - 1) collide(pos, prev, w, N, colliders, thickness, friction)
    }
    if (selfEvery && s % selfEvery === 0) selfCollide(pos, w, N, nu, closed, thickness * 1.6)
  }
  return pos
}

function collide(pos, prev, w, N, colliders, th, fr) {
  for (let k = 0; k < N; k++) {
    if (!w[k]) continue
    const o = k * 3
    for (const { a, b, r, sx = 1, sz = 1 } of colliders) {
      const px = (pos[o] - a[0]) / sx, py = pos[o + 1] - a[1], pz = (pos[o + 2] - a[2]) / sz
      const bx = (b[0] - a[0]) / sx, by = b[1] - a[1], bz = (b[2] - a[2]) / sz
      const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1)
      const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t, d = Math.hypot(dx, dy, dz), R = r + th
      if (d < R && d > 1e-9) {
        const m = (R - d) / d
        pos[o] += dx * m * sx; pos[o + 1] += dy * m; pos[o + 2] += dz * m * sz
        for (let c = 0; c < 3; c++) prev[o + c] += (pos[o + c] - prev[o + c]) * fr
      }
    }
    if (pos[o + 1] < 0.012) { pos[o + 1] = 0.012; prev[o] = pos[o]; prev[o + 2] = pos[o + 2] }
  }
}

function selfCollide(pos, w, N, nu, closed, th) {
  const map = new Map(), c = (v) => Math.floor(v / th), key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791)
  for (let k = 0; k < N; k++) { const h = key(c(pos[k * 3]), c(pos[k * 3 + 1]), c(pos[k * 3 + 2])); (map.get(h) ?? map.set(h, []).get(h)).push(k) }
  for (let k = 0; k < N; k++) {
    const cx = c(pos[k * 3]), cy = c(pos[k * 3 + 1]), cz = c(pos[k * 3 + 2]), ki = k % nu, kj = (k / nu) | 0
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const m of map.get(key(cx + x, cy + y, cz + z)) ?? []) {
      if (m <= k) continue
      let di = Math.abs((m % nu) - ki); if (closed) di = Math.min(di, nu - di)
      if (di < 3 && Math.abs(((m / nu) | 0) - kj) < 3) continue
      const dx = pos[m * 3] - pos[k * 3], dy = pos[m * 3 + 1] - pos[k * 3 + 1], dz = pos[m * 3 + 2] - pos[k * 3 + 2], d = Math.hypot(dx, dy, dz)
      if (d < th && d > 1e-9) { const f = ((th - d) / d) * 0.5; for (const [q, s] of [[k, -1], [m, 1]]) if (w[q]) { pos[q * 3] += dx * f * s; pos[q * 3 + 1] += dy * f * s; pos[q * 3 + 2] += dz * f * s } }
    }
  }
}
