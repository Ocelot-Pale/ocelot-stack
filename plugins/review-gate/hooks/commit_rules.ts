export const COMMIT_RULES = `
Context embedding:
- Every variable name is explicit, DDD style: never a bare generic word.
  Not \`index\` but \`<object>_index\`, not \`context\` but \`<what>_context\`,
  not \`read\` but \`<what>_read\`, not \`synthesizer\` but \`<what>_synthesizer\`,
  not \`candidate\` but \`<to-what>_candidate\`.
- Every function name says what it does or what it produces.
  Not \`run(...)\` but \`run_<what>(...)\`, not \`sample(...)\` but \`sample_<what>(...)\`.
  When several ways lead to the same output, name the inputs:
  \`get_<what>_by_id\`, \`get_<what>_by_<criteria>\`, \`generate_<what>_from_<input>\`.
- Carry the context through the folder structure and the file names.
- Write no comments.
- Write in English.

Repository standards:
- For every utility function, type or class the commit adds, check in this order:
  (a) an existing wrapper or abstraction in the repository already does it: use it;
  (b) the same utility already exists elsewhere in the repository: merge both into one
      standard abstraction and move the other callers to it;
  (c) neither: write it as a standard abstraction, not a one-off.
- Stay within the imports the repository allows (its AGENTS.md or CLAUDE.md files): put the
  shared abstraction where every caller may import it. Where no such place exists, keep
  the copies separate: never break an import rule or create a new shared package to merge them.
- Examples: an id becomes an id type with deterministic rules for how it is produced,
  and every other id derives from it; the same goes for a webpage fetcher,
  a timestamp generator, and so on.
- The more of the repository runs on shared standards, the better.
`.trim()
