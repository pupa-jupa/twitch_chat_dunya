---
name: delete-comment
description: Audit or remove source comments in TwitchChatOverlay. Use for /delete-comment, explicit comment cleanup, or comment ratchet failures.
---

# Delete comments

1. From the repository root, establish the requested scope. Run `npm run --silent lint:comments -- --inventory` and add `--base <ref>` to inventory a committed revision. Record original paths and one-based line numbers and read each in-scope comment with its code and relevant documentation. Inspect unsupported source formats with their own syntax. Preserve comment-like strings, fixture data and vendored code. For generated assets, review the in-scope generator.
2. Record a disposition and evidence for each comment. A review request ends with findings. `/delete-comment` and explicit cleanup requests apply the verified edits below.

   | Disposition | Cleanup |
   | --- | --- |
   | Tautology repeats names or visible behavior | Delete. |
   | Stale contradicts current behavior or refers to a retired path | Verify the contradiction, then delete. |
   | Excuse explains an unresolved workaround or deferred fix | Identify the defect, impact and acceptance check. File or update an issue when authorized. Otherwise include an issue draft with the finding. Then delete the comment. |
   | Decision Record explains a durable design trade-off | Record the context, decision and reason in the next ADR under `docs/adr/`, or link an existing ADR that covers them. Then delete the comment. |
   | Protected carries a license, tool directive, public contract, necessary external constraint or unresolved rationale | Keep. For suppressions, check the rule and keep protection until a replacement is verified. |

3. Remove the comment and disposable whitespace. Preserve code, token boundaries and meaningful line breaks. Run `npm run lint:comments` and, when all stale allowances are in scope, `npm run lint:comments -- --prune` to update `scripts/comment-baseline.json`. Verify with `npm run lint:comments` again and, when comparing against a target branch, `npm run lint:comments -- --base <ref>` with its actual Git ref. Resolve new comments or increased allowances without widening the baseline. Record unrelated stale allowances in the report. Run the applicable [project checks](../../../CODING_STANDARDS.md#проверка).
4. Report original locations, evidence, actions, ADRs or issues, and verification. Count lexical comment tokens and physical source lines deleted separately. A multiline block is one token, consecutive `//` lines are separate tokens, and removing a trailing comment can delete zero lines. Verify line counts against the scoped diff and report protected or unresolved comments.
