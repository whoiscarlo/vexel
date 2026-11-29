// The server's clock, as seen from this browser. Both people stamp their
// recordings with server time, so the notes worker can line them up even when
// one laptop's clock is a few seconds off.

import { getServerTimeMs } from "./api.ts";

const totalReadings = 3;

let offsetMs = 0;

// Keeps the reading with the shortest round trip: the one the network delayed least.
export async function syncClock(): Promise<void> {
  let bestRoundTripMs = Number.POSITIVE_INFINITY;
  for (let reading = 0; reading < totalReadings; reading++) {
    const sentAtMs = Date.now();
    const serverTimeMs = await getServerTimeMs();
    const receivedAtMs = Date.now();
    const roundTripMs = receivedAtMs - sentAtMs;
    if (roundTripMs < bestRoundTripMs) {
      bestRoundTripMs = roundTripMs;
      offsetMs = serverTimeMs + roundTripMs / 2 - receivedAtMs;
    }
  }
}

export function getServerNowMs(): number {
  return Math.round(Date.now() + offsetMs);
}
