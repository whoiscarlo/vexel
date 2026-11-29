import type { DiskSpace } from "../../models/api.model";
import type { DiskLevel, DiskWarning } from "../../models/ui.model";

const BYTES_PER_GIGABYTE = 1e9;

export const toDiskLevel = (disk: DiskSpace): DiskLevel => {
  if (disk.full) {
    return "full";
  }
  if (disk.low) {
    return "low";
  }
  return "fine";
};

// The server refuses to start a call when the disk is full, so say why up front.
export const toDiskWarning = (disk: DiskSpace): DiskWarning => {
  const level = toDiskLevel(disk);
  const freeGigabytes = (disk.freeBytes / BYTES_PER_GIGABYTE).toFixed(1);
  const textByLevel: Record<DiskLevel, string> = {
    fine: "",
    low: `The Mac's disk is getting full (${freeGigabytes} GB free).`,
    full: `The Mac's disk is full (${freeGigabytes} GB free), so calls can't be recorded. Free some space first.`,
  };
  return { level, text: textByLevel[level] };
};
