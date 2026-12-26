// Content kinds share one table because they use the same editing, tagging,
// publishing and permissions model. Adding a kind later is a simple enum
// migration; each kind keeps its own Markdown presentation.
export const ENTRY_KINDS = [
  'post',
  'poetry',
  'changelog',
  'life_record',
] as const

export type EntryKind = (typeof ENTRY_KINDS)[number]

export const DEFAULT_ENTRY_KIND: EntryKind = 'post'
