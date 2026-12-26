import waltz from '@chanyuxi/eslint-waltz'

export default waltz({
  gitignore: true,
  globalIgnores: ['.agents/**', 'drizzle/**'],
  ts: true,
  vitest: true,
})
