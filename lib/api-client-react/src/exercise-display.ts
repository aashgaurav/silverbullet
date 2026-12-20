const PICKER_NAME_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\b(?:alternating|alternate)\b/gi, "Alt."],
  [/\bbodyweight\b/gi, "Bodywt."],
  [/\bsingle arm\b/gi, "1-Arm"],
  [/\bdumbbell\b/gi, "DB"],
  [/\bkettlebell\b/gi, "KB"],
];

/**
 * Shortens recurring terms for exercise picker rows without changing the
 * canonical name used for search, selection, persistence, or accessibility.
 */
export function formatExercisePickerName(name: string): string {
  return PICKER_NAME_ABBREVIATIONS.reduce(
    (formattedName, [pattern, replacement]) => formattedName.replace(pattern, replacement),
    name,
  );
}
