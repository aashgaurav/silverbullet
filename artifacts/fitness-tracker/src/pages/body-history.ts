export const MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE = 10;
export const MEASUREMENT_HISTORY_PAGE_SIZES = [10, 25, 50] as const;
export const MEASUREMENT_HISTORY_PREVIEW_SIZE = 5;

export function getMeasuredMeasurementFields(
  entry: object,
  fields: readonly (readonly [string, string, string])[],
) {
  return fields.filter(([key]) => Reflect.get(entry, key) != null);
}

export function hasMoreMeasurementHistory(
  entryCount: number,
  previewSize = MEASUREMENT_HISTORY_PREVIEW_SIZE,
): boolean {
  return entryCount > previewSize;
}

export function getMeasurementHistoryPageCount(entryCount: number, pageSize: number): number {
  return Math.ceil(entryCount / pageSize);
}

export function clampMeasurementHistoryPage(page: number, pageCount: number): number {
  return Math.min(page, Math.max(0, pageCount - 1));
}

export function getPreviousMeasurementHistoryPage(page: number): number {
  return Math.max(0, page - 1);
}

export function getNextMeasurementHistoryPage(page: number, pageCount: number): number {
  return Math.min(Math.max(0, pageCount - 1), page + 1);
}

export function openMeasurementHistory(
  setPage: (page: number) => void,
  setOpen: (open: boolean) => void,
): void {
  setPage(0);
  setOpen(true);
}
