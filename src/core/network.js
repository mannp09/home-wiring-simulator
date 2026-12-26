// Node voltages in a network of resistors with some nodes held at a known voltage.
// This is nodal analysis: at every free node the currents add up to zero, which
// gives one linear equation per node.

/**
 * @param {{id: string, a: string, b: string, ohms: number}[]} links
 * @param {Record<string, number>} fixed node name to volts
 * @returns {{volts: (node: string) => number|null, amps: Record<string, number>}}
 *   volts is null for a node with no path to any fixed node: it is floating.
 *   amps is positive when current runs from a to b.
 */
export function solveNetwork(links, fixed) {
  const reached = reachable(links, Object.keys(fixed));
  const free = [...reached].filter((node) => !(node in fixed));
  const row = new Map(free.map((node, i) => [node, i]));
  const n = free.length;
  const matrix = Array.from({ length: n }, () => new Float64Array(n + 1));

  for (const { a, b, ohms } of links) {
    if (!reached.has(a) || a === b) continue;
    const siemens = 1 / ohms;
    for (const [from, to] of [[a, b], [b, a]]) {
      const i = row.get(from);
      if (i === undefined) continue;
      matrix[i][i] += siemens;
      if (row.has(to)) matrix[i][row.get(to)] -= siemens;
      else matrix[i][n] += siemens * fixed[to];
    }
  }

  const solved = eliminate(matrix);
  const volts = (node) => {
    if (node in fixed) return fixed[node];
    return row.has(node) ? solved[row.get(node)] : null;
  };
  const amps = {};
  for (const { id, a, b, ohms } of links) amps[id] = ((volts(a) ?? 0) - (volts(b) ?? 0)) / ohms;
  return { volts, amps };
}

function reachable(links, starts) {
  const next = new Map();
  for (const { a, b } of links) {
    if (!next.has(a)) next.set(a, []);
    if (!next.has(b)) next.set(b, []);
    next.get(a).push(b);
    next.get(b).push(a);
  }
  const seen = new Set(starts);
  const queue = [...starts];
  while (queue.length) {
    for (const node of next.get(queue.pop()) ?? []) {
      if (seen.has(node)) continue;
      seen.add(node);
      queue.push(node);
    }
  }
  return seen;
}

// Gaussian elimination with partial pivoting. Every free node has a path to a
// fixed one, so the matrix is never singular.
function eliminate(matrix) {
  const n = matrix.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(matrix[r][col]) > Math.abs(matrix[pivot][col])) pivot = r;
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = matrix[r][col] / matrix[col][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) matrix[r][c] -= factor * matrix[col][c];
    }
  }
  const out = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let sum = matrix[r][n];
    for (let c = r + 1; c < n; c++) sum -= matrix[r][c] * out[c];
    out[r] = sum / matrix[r][r];
  }
  return out;
}
