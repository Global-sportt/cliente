export const PROFILE_SEX_VALUES = [
  'masculino',
  'femenino',
  'otro',
  'no_especifica',
] as const;

export type ProfileSexValue = (typeof PROFILE_SEX_VALUES)[number];

export const PROFILE_SEX_LABELS: Record<ProfileSexValue, string> = {
  masculino: 'Masculino',
  femenino: 'Femenino',
  otro: 'Otro',
  no_especifica: 'Prefiero no decir',
};