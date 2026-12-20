export const PULL_REQUEST_RULES = `
Single source of truth:
- Whatever the branch works on has one way of being done: one hot path,
  one way of being produced, one source of truth.
- Where several ways have to coexist, a mechanism restricts and states the list
  of ways, for example a catalogue that CI checks. Without one, add it,
  or reduce the ways to one.

Dead and removable code:
- Find dead code, dead tests, dead fixtures and useless code, both in what the branch
  adds and in what it leaves unused behind it, and remove them.
- Find the parts of the branch that could be abstracted to simplify the design,
  and abstract them.
`.trim()
