
export const fields = {
  email: {
    label: 'Correo',
    name: 'email',
    hint: 'Usa tu correo de la cuenta',
  },
  invalidEmail: {
    label: 'Correo',
    name: 'email',
    hint: 'Ayuda',
    error: 'Correo inválido',
  },
  search: {
    label: 'Buscar',
    id: 'search',
    hideLabel: true,
    placeholder: 'Busca aquí',
  },
  leading: 'lupa',
  trailing: 'fin',
} as const;
