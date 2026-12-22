// Coarse grid navigation for enemies: A* over a 1.5m grid built from the world colliders.
// Local steering alone gets big enemies stuck in concave pockets between props.

export const CELL = 1.5;
export const HALF = 34; // arena half-size

let grid = null; // Uint8Array, 1 = blocked
let cols = 0, rows = 0;

function idx(cx, cz) { return cz * cols + cx; }

export function buildNav(colliders, margin = 1.4) {
  cols = Math.ceil((HALF * 2) / CELL);
  rows = cols;
  grid = new Uint8Array(cols * rows);
  for (const c of colliders) {
    if (c.y1 < 0.6) continue; // low props can be stepped over / ignored
    // inflate by the clearance margin so free cell centres stay clear of props
    const hx = c.hx + margin, hz = c.hz + margin;
    const x0 = Math.floor((c.x - hx + HALF) / CELL);
    const x1 = Math.floor((c.x + hx + HALF) / CELL);
    const z0 = Math.floor((c.z - hz + HALF) / CELL);
    const z1 = Math.floor((c.z + hz + HALF) / CELL);
    for (let cz = Math.max(0, z0); cz <= Math.min(rows - 1, z1); cz++) {
      for (let cx = Math.max(0, x0); cx <= Math.min(cols - 1, x1); cx++) {
        grid[idx(cx, cz)] = 1;
      }
    }
  }
  // border cells are blocked
  for (let i = 0; i < cols; i++) {
    grid[idx(i, 0)] = 1; grid[idx(i, rows - 1)] = 1;
    grid[idx(0, i)] = 1; grid[idx(cols - 1, i)] = 1;
  }
  return { cols, rows };
}

function toCell(x, z) {
  return {
    cx: Math.max(0, Math.min(cols - 1, Math.floor((x + HALF) / CELL))),
    cz: Math.max(0, Math.min(rows - 1, Math.floor((z + HALF) / CELL))),
  };
}
function toWorld(cx, cz) {
  return { x: cx * CELL + CELL / 2 - HALF, z: cz * CELL + CELL / 2 - HALF };
}

// Is the cell blocked, allowing a margin of `pad` cells around obstacles?
function blockedAt(cx, cz, pad) {
  if (cx < 0 || cz < 0 || cx >= cols || cz >= rows) return true;
  if (!grid[idx(cx, cz)]) return false;
  return true;
}

function nearestFree(cx, cz, pad) {
  if (!blockedAt(cx, cz, pad)) return { cx, cz };
  for (let r = 1; r < 12; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = cx + dx, nz = cz + dz;
        if (!blockedAt(nx, nz, pad)) return { cx: nx, cz: nz };
      }
    }
  }
  return { cx, cz };
}

// A* from start to goal. Returns array of world points (excluding start), or null.
export function findPath(sx, sz, gx, gz, maxNodes = 2500) {
  if (!grid) return null;
  let s = toCell(sx, sz);
  let g = toCell(gx, gz);
  s = nearestFree(s.cx, s.cz, 0);
  g = nearestFree(g.cx, g.cz, 0);
  if (s.cx === g.cx && s.cz === g.cz) return [];

  const startI = idx(s.cx, s.cz);
  const goalI = idx(g.cx, g.cz);
  const open = [{ i: startI, cx: s.cx, cz: s.cz, f: 0, g: 0 }];
  const gScore = new Map([[startI, 0]]);
  const came = new Map();
  const closed = new Set();
  let expanded = 0;

  const h = (cx, cz) => Math.abs(cx - g.cx) + Math.abs(cz - g.cz);

  while (open.length && expanded < maxNodes) {
    // pop lowest f (small grid: linear scan is fine)
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur.i === goalI) {
      // reconstruct
      const path = [];
      let c = cur.i;
      while (c !== undefined && c !== startI) {
        const cx = c % cols, cz = Math.floor(c / cols);
        path.push(toWorld(cx, cz));
        c = came.get(c);
      }
      path.reverse();
      return path;
    }
    if (closed.has(cur.i)) continue;
    closed.add(cur.i);
    expanded++;

    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cur.cx + dx, nz = cur.cz + dz;
      if (blockedAt(nx, nz, 0)) continue;
      // don't cut corners diagonally
      if (dx !== 0 && dz !== 0 && (blockedAt(cur.cx + dx, cur.cz, 0) || blockedAt(cur.cx, cur.cz + dz, 0))) continue;
      const ni = idx(nx, nz);
      if (closed.has(ni)) continue;
      const step = dx !== 0 && dz !== 0 ? 1.414 : 1;
      const ng = cur.g + step;
      if (ng < (gScore.get(ni) ?? Infinity)) {
        gScore.set(ni, ng);
        came.set(ni, cur.i);
        open.push({ i: ni, cx: nx, cz: nz, f: ng + h(nx, nz), g: ng });
      }
    }
  }
  return null;
}
