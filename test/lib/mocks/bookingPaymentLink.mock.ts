export const makeDefineProperty = () => ({
  configurable: true,
  value: { location: { origin: 'https://panel.example' } },
});

export const sampleData = {
  idConSlash: 'id/con/slash',
  abc: 'abc',
} as const;
