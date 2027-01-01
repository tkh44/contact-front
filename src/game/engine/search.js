// Eight-way A* on a row-major square grid. Coordinates and costs must use
// the same units so straight-line distance is a lower bound on travel cost.
export class GridSearch {
  constructor(cols, cell, nodeX, nodeZ) {
    this.cols = cols;
    this.cell = cell;
    this.nodeX = nodeX;
    this.nodeZ = nodeZ;
    const count = nodeX.length;
    this.prev = new Int32Array(count);
    this.dist = new Float64Array(count);
    this.seen = new Uint32Array(count);
    this.closed = new Uint32Array(count);
    this.runId = 0;
    const capacity = Math.min(count, 4096);
    this.nodes = new Int32Array(capacity);
    this.priorities = new Float64Array(capacity);
    this.size = 0;
  }

  // Callers supply valid endpoints and passable(index). Optional edgeClear
  // checks grid steps, costs scale them by mean endpoint weight, and link
  // adds one already validated two-way edge {a, b, cost} at its own price.
  // Follow the returned array from last to -1 before reusing this instance.
  // Only that chain is valid. An unreachable destination returns null.
  find(first, last, { passable, edgeClear, costs, link }) {
    this.runId = (this.runId + 1) >>> 0;
    if (!this.runId) {
      this.seen.fill(0);
      this.closed.fill(0);
      this.runId = 1;
    }
    const { cols, cell, dist, closed, runId } = this;
    this.size = 0;
    this.endX = this.nodeX[last];
    this.endZ = this.nodeZ[last];
    this.relax(first, 0, -1);
    while (this.size) {
      const i = this.pop();
      if (closed[i] === runId) continue;
      closed[i] = runId;
      if (i === last) return this.prev;

      // Link first, then NW through SE in row order. Equal costs keep
      // the first parent, so both this order and the heap ties matter.
      const cost = dist[i];
      if (link && (i === link.a || i === link.b)) {
        this.relax(i === link.a ? link.b : link.a, cost + link.cost, i);
      }
      const col = i % cols;
      for (let dz = -1; dz <= 1; dz++) {
        const row = i + dz * cols;
        if (row < 0 || row >= closed.length) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (col + dx < 0 || col + dx >= cols) continue;
          const next = row + dx;
          if (closed[next] === runId || !passable(next)) continue;
          // A diagonal needs both flanking cells, even if already closed.
          if (dx && dz && (!passable(i + dx) || !passable(row))) continue;
          if (edgeClear && !edgeClear(i, next)) continue;
          const weight = costs ? (costs[i] + costs[next]) * 0.5 : 1;
          this.relax(next, cost + cell * (dx && dz ? Math.SQRT2 : 1) * weight, i);
        }
      }
    }
    return null;
  }

  relax(i, cost, parent) {
    if (this.seen[i] === this.runId && cost >= this.dist[i]) return;
    this.seen[i] = this.runId;
    this.dist[i] = cost;
    this.prev[i] = parent;
    const priority = cost + Math.hypot(this.nodeX[i] - this.endX, this.nodeZ[i] - this.endZ);

    // Push improvements separately. Removing stale entries early would
    // change the heap layout and thus the order of equal-priority nodes.
    if (this.size === this.nodes.length) {
      const nodes = new Int32Array(this.size * 2);
      const priorities = new Float64Array(this.size * 2);
      nodes.set(this.nodes);
      priorities.set(this.priorities);
      this.nodes = nodes;
      this.priorities = priorities;
    }
    const { nodes, priorities } = this;
    let slot = this.size++;
    while (slot > 0) {
      const above = (slot - 1) >> 1;
      if (priorities[above] <= priority) break;
      nodes[slot] = nodes[above];
      priorities[slot] = priorities[above];
      slot = above;
    }
    nodes[slot] = i;
    priorities[slot] = priority;
  }

  pop() {
    const { nodes, priorities } = this;
    const first = nodes[0];
    const end = --this.size;
    if (end === 0) return first;
    const tail = priorities[end];
    let slot = 0;
    // Equal children favor the left. An equal tail stays above either.
    while (slot * 2 + 1 < end) {
      let child = slot * 2 + 1;
      if (child + 1 < end && priorities[child + 1] < priorities[child]) child++;
      if (tail <= priorities[child]) break;
      nodes[slot] = nodes[child];
      priorities[slot] = priorities[child];
      slot = child;
    }
    nodes[slot] = nodes[end];
    priorities[slot] = tail;
    return first;
  }
}
