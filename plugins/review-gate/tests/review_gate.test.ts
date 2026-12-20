import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const answer_git_in_fake_repository = (on: On, staged_tree: { current: string }, head_commit = { current: 'head_one' }) =>
  on('process.run', (_, e) => {
    const shell_command = e.argv[2] ?? ''
    const stdout = shell_command.endsWith('rev-parse --show-toplevel')
      ? '/repository\n'
      : shell_command.endsWith('write-tree')
        ? `${staged_tree.current}\n`
        : shell_command.endsWith('rev-parse HEAD')
          ? `${head_commit.current}\n`
          : ''
    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })

const answer_bash_as_ran = (on: On) =>
  on('tool.call', { tool: 'Bash' }, () => ({ result: { stdout: 'ran', stderr: '', interrupted: false } }))

test('the first commit of a staged tree is stopped with the rules, the second goes through', async ($, on) => {
  answer_git_in_fake_repository(on, { current: 'tree_one' })
  answer_bash_as_ran(on)

  const first_commit = await $.tool.call({ tool: 'Bash', command: 'git commit -m "Add audience_context"' })
  expect(first_commit.deny).toContain('Write no comments.')

  const second_commit = await $.tool.call({ tool: 'Bash', command: 'git commit -m "Add audience_context"' })
  expect(second_commit.deny).toBeUndefined()
})

test('a commit after the staged tree changed is stopped again', async ($, on) => {
  const staged_tree = { current: 'tree_one' }
  answer_git_in_fake_repository(on, staged_tree)
  answer_bash_as_ran(on)

  await $.tool.call({ tool: 'Bash', command: 'git commit -m "First"' })
  await $.tool.call({ tool: 'Bash', command: 'git commit -m "First"' })
  staged_tree.current = 'tree_two'
  const commit_after_change = await $.tool.call({ tool: 'Bash', command: 'git commit -m "Second"' })
  expect(commit_after_change.deny).toContain('review the staged diff')
})

test('staging and committing in one command is sent back to stage first', async ($, on) => {
  answer_git_in_fake_repository(on, { current: 'tree_one' })
  answer_bash_as_ran(on)

  const combined_command = await $.tool.call({ tool: 'Bash', command: 'git add src/a.py && git commit -m "Add"' })
  expect(combined_command.deny).toContain('run the staging command on its own first')
})

test('a command that is not a commit is left alone', async ($, on) => {
  answer_git_in_fake_repository(on, { current: 'tree_one' })
  answer_bash_as_ran(on)

  const status_command = await $.tool.call({ tool: 'Bash', command: 'git status' })
  expect(status_command.deny).toBeUndefined()
})

test('the first gh pr ready of a branch head is stopped with the pull request rules, the second goes through', async ($, on) => {
  answer_git_in_fake_repository(on, { current: 'tree_one' })
  answer_bash_as_ran(on)

  const first_ready = await $.tool.call({ tool: 'Bash', command: 'gh pr ready' })
  expect(first_ready.deny).toContain('Single source of truth')

  const second_ready = await $.tool.call({ tool: 'Bash', command: 'gh pr ready' })
  expect(second_ready.deny).toBeUndefined()
})

test('gh pr ready after new commits on the branch is stopped again', async ($, on) => {
  const head_commit = { current: 'head_one' }
  answer_git_in_fake_repository(on, { current: 'tree_one' }, head_commit)
  answer_bash_as_ran(on)

  await $.tool.call({ tool: 'Bash', command: 'gh pr ready' })
  await $.tool.call({ tool: 'Bash', command: 'gh pr ready' })
  head_commit.current = 'head_two'
  const ready_after_fixes = await $.tool.call({ tool: 'Bash', command: 'gh pr ready' })
  expect(ready_after_fixes.deny).toContain('Dead and removable code')
})

test('gh pr ready --undo is left alone', async ($, on) => {
  answer_git_in_fake_repository(on, { current: 'tree_one' })
  answer_bash_as_ran(on)

  const undo_ready = await $.tool.call({ tool: 'Bash', command: 'gh pr ready --undo' })
  expect(undo_ready.deny).toBeUndefined()
})
