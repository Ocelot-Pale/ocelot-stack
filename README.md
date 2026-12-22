# ocelot-stack

Claude Code mods.

## review-gate

Stops each new `git commit` and each pull request opened or marked ready (`gh pr ready`, `gh pr create` without `--draft`, and the same through `gh api`) once, so Claude reviews the change against the rules in `plugins/review-gate/hooks/commit_rules.ts` and `plugins/review-gate/hooks/pull_request_rules.ts` before it goes through.

## Install

At the prompt of a terminal session:

`/plugin install review-gate --marketplace Ocelot-Pale/ocelot-stack`

From a shell:

`claude plugin install review-gate --marketplace Ocelot-Pale/ocelot-stack`

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Ocelot-Pale/ocelot-stack`, then Add plugin.

The repository is private: installing needs read access on GitHub and a git credential for github.com on the machine (an SSH key, or `gh auth login` then `gh auth setup-git`).
