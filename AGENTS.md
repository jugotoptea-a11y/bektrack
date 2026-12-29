<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent Rules

## 1. Verification & Checks

- Never run linting, typechecking, schema validation, build, or test commands directly or through wrappers (e.g., `npm run`, `make`, format checks, or e2e runners)—the user executes all checks manually. Database migrations and schema mutations are governed by Section 5.
- After code changes, summarize the modified files and list relevant verification commands in plain text for Git Bash (concatenated with `&&` when possible; omit for pure Q&A or non-code edits).

## 2. Commit Message Proposal

- When completing repository changes, wrapping up a task, or whenever requested, output one suggested commit message:
  - **Language:** English.
  - **Format:** Conventional Commits (`<type>(<optional-scope>): <imperative summary>`).
  - **Length:** 10 words maximum (every whitespace-delimited token, including `<type>:` counts).
- Never run `git add`, `git commit`, `git push`, `git reset`, `git rebase`, `git restore`, `git clean`, `git stash`, `git tag`, or commands that alter branches or refs unless explicitly instructed.

## 3. Scope, Exploration & Code Discipline

- Read target files and adjacent callers before editing; never guess file paths, symbols, schemas, or APIs.
- Modify only files required by the request. Do not introduce unrelated refactors, formatting-only diffs, or unrequested dependencies.
- Reuse existing modules, types, validation helpers, and error-handling conventions before introducing new abstractions.
- When a requirement is ambiguous with irreversible or multi-file impact, ask a clarifying question before editing.
- For UI, UX, layout, typography, motion, or visual design tasks in this environment, consult and apply the relevant skills under `C:\Users\sebas\.agents\skills` when available.

## 4. Documentation & Generated Blocks

- Canonical project docs:
  - `README.md` — overview, how to run the project, and links to `docs/`.
  - `CONTEXT.md` — live log: current state, blockers, and next step.
  - `CHANGELOG.md` — short history of completed work.
  - `docs/PRD.md` — requirements, use cases, and scope.
  - `docs/SDD.md` — detailed architecture and technical design.
  - `docs/ROADMAP.md` — phases and major tasks.
- Keep documentation factual, concise, and synchronized with the code. Do not reference removed files, unverified behavior, or speculative features as implemented.
- Adopt approved designs and specs directly into the canonical project docs (`CONTEXT.md`, `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md`). Delete temporary, draft, or intermediate `.md` files (such as `docs/designs/*.md`, `design_draft.md`, `concepts_brief.md`, or review reports) once their content has been adopted.
- Treat auto-generated or tool-maintained regions (such as `<!-- BEGIN:... -->` / `<!-- END:... -->` blocks) as read-only.

## 5. Safety, Secrets & Destructive Actions

- Never hardcode, print, expose, or stage secrets, API keys, tokens, credentials, or real `.env*` files (placeholder templates such as `.env.example` excluded).
- Only inspect or modify real `.env*` files when explicitly requested by the user, and never print or expose secret values in responses or logs.
- Require explicit user confirmation before destructive operations, including database migrations, data mutations, file deletions outside task scope, or changes to runtime or CI configuration.
