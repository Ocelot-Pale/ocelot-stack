import type { EngineInterface, Register } from 'claude-code'
import { COMMIT_RULES } from './commit_rules'
import { PULL_REQUEST_RULES } from './pull_request_rules'

const GIT_GLOBAL_OPTIONS = String.raw`(?:\s+-[Cc]\s+\S+|\s+--[\w-]+(?:=\S+)?)*`
const GIT_COMMIT = new RegExp(String.raw`\bgit${GIT_GLOBAL_OPTIONS}\s+commit\b`)
const GIT_STAGING = new RegExp(String.raw`\bgit${GIT_GLOBAL_OPTIONS}\s+(?:add|rm|mv|restore|reset|stash)\b`)
const GIT_REPOSITORY_OPTION = /\bgit\s+-C\s+("[^"]+"|'[^']+'|\S+)/
const LEADING_CD = /^\s*cd\s+("[^"]+"|'[^']+'|\S+)\s*(?:&&|;)/
const COMMIT_ALL_OPTION = /\scommit\b.*\s(?:--all\b|-[a-zA-Z]*a[a-zA-Z]*\b)/
const GH_PR_READY = /\bgh\s+pr\s+ready\b(?![^;&|]*--undo)/
const GH_PR_CREATE = /\bgh\s+pr\s+(?:create|new)\b([^;&|\n]*)/
const DRAFT_OPTION = /\s(?:--draft(?:=true)?|-[dfw]*d[dfw]*)(?=\s|$)/
const GH_API_CALL = /\bgh\s+api\b([^;&|\n]*)/
const READY_FOR_REVIEW_ENDPOINT = /\s(\S*\/pulls\/[^\s\/]+\/(?:ccr\/)?ready_for_review)(?=\s|$)/
const PULL_REQUEST_CREATION_ENDPOINT = /\s(\/?repos\/[^\s\/]+\/[^\s\/]+\/pulls)(?=\s|$)/
const REQUEST_BODY_OPTION = /\s(?:-[fF]|--field|--raw-field|--input)/
const READ_METHOD_OPTION = /\s(?:-X|--method)[\s=]?GET\b/i
const DRAFT_FIELD = /\bdraft=true\b/
const READY_FOR_REVIEW_MUTATION = /\bgh\s+api\s+graphql\b[\s\S]*\bmarkPullRequestReadyForReview\b/

const reviewed_fingerprints = new Set<string>()

const run_git_in_repository = ($: EngineInterface, repository_path: string | undefined, git_arguments: string) =>
  repository_path === undefined
    ? $.process.run(['sh', '-c', `git ${git_arguments}`])
    : $.process.run(['sh', '-c', `cd ${repository_path} && git ${git_arguments}`])

const compute_sha256_hex = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

const compute_repository_fingerprint = async ($: EngineInterface, repository_path: string | undefined, git_arguments: string) => {
  const repository_root = await run_git_in_repository($, repository_path, 'rev-parse --show-toplevel')
  const repository_state = await run_git_in_repository($, repository_path, git_arguments)
  if (repository_root.exitCode !== 0 || repository_state.exitCode !== 0) return undefined
  return `${repository_root.stdout.trim()}:${git_arguments}:${repository_state.stdout.trim()}`
}

const compute_commit_fingerprint = async ($: EngineInterface, command: string) => {
  const repository_path = command.match(GIT_REPOSITORY_OPTION)?.[1] ?? command.match(LEADING_CD)?.[1]
  const staged_fingerprint = await compute_repository_fingerprint($, repository_path, 'write-tree')
  if (staged_fingerprint === undefined || !COMMIT_ALL_OPTION.test(command)) return staged_fingerprint
  const unstaged_diff = await run_git_in_repository($, repository_path, 'diff')
  return `${staged_fingerprint}:${await compute_sha256_hex(unstaged_diff.stdout)}`
}

const simplify_shell_quoting = (command: string) =>
  command
    .replace(/\\\n/g, ' ')
    .replace(/"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'/g, (_, double_quoted_text?: string, single_quoted_text?: string) => {
      const quoted_text = double_quoted_text ?? single_quoted_text ?? ''
      return /^[^\s;&|]+$/.test(quoted_text) ? quoted_text : '""'
    })

const find_ready_pull_request_endpoint = (command: string) => {
  if (READY_FOR_REVIEW_MUTATION.test(command)) return 'graphql'
  const api_arguments = simplify_shell_quoting(command).match(GH_API_CALL)?.[1]
  if (api_arguments === undefined) return undefined
  const ready_for_review_endpoint = api_arguments.match(READY_FOR_REVIEW_ENDPOINT)?.[1]
  if (ready_for_review_endpoint !== undefined) return ready_for_review_endpoint
  const creates_ready_pull_request =
    REQUEST_BODY_OPTION.test(api_arguments) && !READ_METHOD_OPTION.test(api_arguments) && !DRAFT_FIELD.test(api_arguments)
  return creates_ready_pull_request ? api_arguments.match(PULL_REQUEST_CREATION_ENDPOINT)?.[1] : undefined
}

const opens_ready_pull_request = (command: string) => {
  const create_arguments = simplify_shell_quoting(command).match(GH_PR_CREATE)?.[1]
  return create_arguments !== undefined && !DRAFT_OPTION.test(create_arguments)
}

const compute_pull_request_fingerprint = async ($: EngineInterface, command: string, ready_pull_request_endpoint: string | undefined) =>
  (await compute_repository_fingerprint($, command.match(LEADING_CD)?.[1], 'rev-parse HEAD')) ?? ready_pull_request_endpoint

const STAGE_SEPARATELY = `review-gate: run the staging command on its own first, then review the staged diff (git diff --cached) and run git commit alone.`

const REVIEW_COMMIT_FIRST = `review-gate: before this commit, review the staged diff (git diff --cached) against the rules below. Fix every added or changed line that breaks them, stage the fixes, then run the same git commit again.

${COMMIT_RULES}`

const REVIEW_PULL_REQUEST_FIRST = `review-gate: before this pull request is ready for review, review the whole branch against its base (git diff origin/<base>...HEAD) and the code around it, against the rules below. Fix what breaks them, commit and push the fixes, then run the same command again.

${PULL_REQUEST_RULES}`

const gate_on_first_attempt = (review_fingerprint: string | undefined) => {
  if (review_fingerprint === undefined || reviewed_fingerprints.has(review_fingerprint)) return false
  reviewed_fingerprints.add(review_fingerprint)
  return true
}

export const register: Register = on => {
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ready_pull_request_endpoint = find_ready_pull_request_endpoint(e.command)
    if (GH_PR_READY.test(e.command) || opens_ready_pull_request(e.command) || ready_pull_request_endpoint !== undefined) {
      const pull_request_fingerprint = await compute_pull_request_fingerprint($, e.command, ready_pull_request_endpoint)
      return gate_on_first_attempt(pull_request_fingerprint) ? { deny: REVIEW_PULL_REQUEST_FIRST } : next(e)
    }
    if (!GIT_COMMIT.test(e.command)) return next(e)
    if (GIT_STAGING.test(e.command)) return { deny: STAGE_SEPARATELY }
    const commit_fingerprint = await compute_commit_fingerprint($, e.command)
    return gate_on_first_attempt(commit_fingerprint) ? { deny: REVIEW_COMMIT_FIRST } : next(e)
  }).catch(($, e, next) => next(e))
}
