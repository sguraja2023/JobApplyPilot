const nextAllowedAtByDomain = new Map<string, number>();

export type ThrottleResult = {
  domain: string;
  waitedMs: number;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function throttleDomain(url: string, minimumDelayMs = 2500): Promise<ThrottleResult> {
  const domain = new URL(url).hostname.toLowerCase();
  const now = Date.now();
  const nextAllowedAt = nextAllowedAtByDomain.get(domain) ?? now;
  const waitMs = Math.max(0, nextAllowedAt - now);

  if (waitMs > 0) {
    await sleep(waitMs);
  }

  nextAllowedAtByDomain.set(domain, Date.now() + minimumDelayMs);
  return { domain, waitedMs: waitMs };
}
