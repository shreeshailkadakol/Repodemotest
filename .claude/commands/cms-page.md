---
description: Create a page in the Optimizely CMS, publish it, and validate CMS state + published frontend
argument-hint: "<page type> <page name> [parent] [TEST_ENV]"
---

Run the **CMS page creation automation** for: **$ARGUMENTS**.

Read `prompt.md` at the repo root and follow section 2 ("The prompt") phase by phase, using `$ARGUMENTS` as page type / name / parent / TEST_ENV. Treat the repo skills as the source of truth and invoke them via the Skill tool. Page creation only: do not author components or blocks.

Workflow:
1. Log in through `OptimizelyLoginComponent` and open the CMS Edit view.
2. Select the location (parent) in the page tree; default is the Start page.
3. Open Create (+) > Create Page.
4. Select the required page type.
5. Enter the page name and any other mandatory page details.
6. Save, or publish when requested.
7. Verify the page was created: it opens in the editor under the intended parent, its name shows in the header and page tree, and (if published) its status is Published and the published URL returns 200 with the page title.

Non-negotiable:
- QA/sandbox only unless the user explicitly says prod. This flow creates and publishes real content.
- Credentials only via `OptimizelyLoginComponent` (`.env`); never print them.
- Ask for missing inputs (page type, name, parent, publish/cleanup); never invent them.
- WAIT for confirmation after the test-case list (Phase 3), before the first run that creates or publishes content (Phase 6), and before logging any ADO bug (Phase 9).
- Validate both layers: CMS state (page created, mandatory details saved, status) and, when published, the frontend (URL returns 200, title and entered page values render).
