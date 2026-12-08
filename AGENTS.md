# AGENTS.md — CellarSync AI

## Project Overview
CellarSync AI is a React 19 + TypeScript + Tailwind CSS v4 + Express (`server.ts`) visual wine cellar management application.

## Commands
- **Typecheck / Lint:** `npm run lint` (`tsc --noEmit`)
- **Pre-Launch Audit Test Suite:** `npm test` (`tsx src/tests/prelaunchAudit.test.ts`)
- **Production Build:** `npm run build`

## Blast-Radius & Implementation Rules
1. **Strict Scope Control:** Modify ONLY the target files explicitly specified in the task prompt. Do not touch unrelated components, services, or configuration files.
2. **No Unrequested Refactors:** Preserve existing props, state signatures, design system styles, and multi-tenant data isolation guards.
3. **No Dependency Changes:** Do not install, upgrade, or remove packages in `package.json`.
4. **Release Badge Versioning:** Every user-facing feature update or bug-fix release must increment the version number and update the short release description badge in `src/components/Header.tsx`.
5. **Verification Required:** Always run `npm run lint`, `npm test`, and `npm run build` before finishing and ensure zero errors.
