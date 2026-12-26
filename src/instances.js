// Only changed rows have to cross to the graphics chip. Keep one range
// until Three consumes it, even when several simulation steps precede a
// draw or a circular list wraps. The original allocation stays intact.
export function sendInstances(attribute, count, offset = 0) {
  if (!count) return;
  const size = attribute.itemSize, start = offset * size, end = start + count * size;
  const pending = attribute.updateRanges[0];
  if (!pending) attribute.addUpdateRange(start, end - start);
  else {
    const last = Math.max(pending.start + pending.count, end);
    pending.start = Math.min(start, pending.start);
    pending.count = last - pending.start;
  }
  attribute.needsUpdate = true;
}
