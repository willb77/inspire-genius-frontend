/**
 * Member activation, shaped for the pie chart.
 *
 * `active_in_window` / `not_yet_active` are null when the backend could not read
 * activity. Null is "unknown", never 0: it yields no slices, and the page says
 * activity is unavailable instead of drawing a chart that reads "nobody is active".
 */
export type Activation = {
  members: number
  with_prism: number
  active_in_window: number | null
  not_yet_active: number | null
  window_days: number
}

export type ActivationSlice = { name: string; value: number }

export function isActivityKnown(a: Activation | null | undefined): a is Activation {
  return !!a && a.active_in_window != null && a.not_yet_active != null
}

export function buildActivationSlices(
  a: Activation | null | undefined,
  labels: { active: string; notYet: string },
): ActivationSlice[] | undefined {
  if (!isActivityKnown(a) || a.members <= 0) return undefined
  return [
    { name: labels.active, value: a.active_in_window as number },
    { name: labels.notYet, value: a.not_yet_active as number },
  ]
}
