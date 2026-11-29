/* The server's clock, as seen from this browser. Both people stamp their
 * recordings with server time, so the notes worker can line them up even when
 * one laptop's clock is a few seconds off. */

import { getServerTimeMs } from "./api";

const TOTAL_READINGS = 3;

let offsetMs = 0;

// Keeps the reading with the shortest round trip: the one the network delayed
// least. Returns the offset, which is what the clock query stores.
// The offset only changes once all readings worked: a sync that fails halfway
// keeps the last good one.
export const syncClock = async (): Promise<number> => {
  let bestRoundTripMs = Number.POSITIVE_INFINITY;
  let bestOffsetMs = offsetMs;
  for (let reading = 0; reading < TOTAL_READINGS; reading++) {
    const sentAtMs = Date.now();
    const serverTimeMs = await getServerTimeMs();
    const receivedAtMs = Date.now();
    const roundTripMs = receivedAtMs - sentAtMs;
    if (roundTripMs < bestRoundTripMs) {
      bestRoundTripMs = roundTripMs;
      bestOffsetMs = serverTimeMs + roundTripMs / 2 - receivedAtMs;
    }
  }
  offsetMs = bestOffsetMs;
  return offsetMs;
};

export const getServerNowMs = (): number => {
  return Math.round(Date.now() + offsetMs);
};
