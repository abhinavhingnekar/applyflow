export function createImportLimiter({ maxStarts = 12, windowMs = 60_000, maxActive = 3, now = Date.now } = {}) {
  let active = 0;
  const starts: number[] = [];

  return function acquire() {
    const time = now();
    while (starts.length && time - starts[0] >= windowMs) starts.shift();
    if (active >= maxActive || starts.length >= maxStarts) {
      return {
        allowed: false as const,
        retryAfter: starts.length >= maxStarts ? Math.max(1, Math.ceil((starts[0] + windowMs - time) / 1_000)) : 2,
      };
    }
    starts.push(time);
    active++;
    let released = false;
    return {
      allowed: true as const,
      release: () => {
        if (released) return;
        released = true;
        active--;
      },
    };
  };
}
