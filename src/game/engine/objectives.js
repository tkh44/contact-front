// Two opposing sides accumulate control along a signed -100..100 scale.
// Query rows in roster order. Reordering a floating point sum near a capture
// threshold could move the ownership event to a different replay tick.
export function advanceObjectives(context, points, units, index, dt, rules) {
  const rows = [];
  for (const point of points) {
    index.query(point.x, point.z, rules.range(context, point), rows);
    let positive = 0;
    let negative = 0;
    for (const row of rows) {
      const presence = rules.presence(context, point, units[row]);
      if (presence > 0) positive += presence;
      else if (presence < 0) negative -= presence;
    }

    const previous = point.owner;
    const before = point.capture;
    point.contested = positive > 0 && negative > 0;
    if (point.contested) {
      const net = (positive - negative) * rules.contestRate * dt;
      point.capture = Math.max(-100, Math.min(100, before + net));
    } else if (positive) {
      point.capture = Math.min(100, before + (rules.baseRate + positive * rules.unitRate) * dt);
    } else if (negative) {
      point.capture = Math.max(-100, before - (rules.baseRate + negative * rules.unitRate) * dt);
    }
    // Ownership persists through the band between taking and losing a point.
    if (point.capture >= rules.take) point.owner = rules.positive;
    else if (point.capture <= -rules.take) point.owner = rules.negative;
    else if (Math.abs(point.capture) < rules.lose) point.owner = null;
    point.progress = Math.round(Math.abs(point.capture));
    rules.observe(context, point, previous, before, positive, negative);
  }
}
