
export const selectFields = {
  sport: {
    label: 'Deporte',
    name: 'sport',
    defaultValue: 'futbol',
  },
  venue: {
    label: 'Sede',
    id: 'venue',
    hint: 'Solo sedes activas',
    defaultValue: '',
  },
  plan: {
    label: 'Plan',
    name: 'plan',
    hint: 'Elige uno',
    error: 'El plan es obligatorio',
    defaultValue: '',
  },
  fallback: {
    label: 'Tipo',
    defaultValue: '',
  },
  sportOption: { value: 'futbol', label: 'Fútbol' },
  placeholder: 'Elige',
} as const;
