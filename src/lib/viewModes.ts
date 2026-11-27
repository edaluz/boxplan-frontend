/** Ver la planificación de a un día o de a una semana (alumno y coach). */
export type ViewMode = 'day' | 'week'
export const VIEW_MODE_VALUES = ['day', 'week'] as const
export const VIEW_MODES = [{ value: 'day', label: 'Día' }, { value: 'week', label: 'Semana' }] as const
