# Buildify

A mobile app that works like Tinder for project partners. Expo SDK 58, Expo Router, TypeScript in
strict mode, Supabase. It has to run in Expo Go on iOS and Android, and on the web for testing.

Read `DECISIONS.md` for why things are the way they are and `PROGRESS.md` for what is done and next.

## Commands

| Command                                                                   | What it does                                                                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm start`                                                               | Dev server. Demo mode unless `.env` says otherwise.                                                             |
| `npm run check`                                                           | Type check, lint, unit tests and secret scan, side by side. Has to pass before every commit.                    |
| `npm run test:e2e`                                                        | Builds the web app and drives it at phone size with Playwright.                                                 |
| `npm run screens`                                                         | Pictures of every screen in every state, with contact sheets in `.screens/sheets/`.                             |
| `E2E_BASE_URL=http://localhost:8081 npx playwright test e2e/deck.spec.ts` | One browser test against a running dev server, without building.                                                |
| `npm run db:start`, `db:stop`, `db:reset`                                 | Local Supabase. Uses Docker if it is running, otherwise WSL. `db:reset` reapplies every migration and the seed. |
| `npm run test:db`                                                         | Database tests. Needs `npm run db:start` first.                                                                 |
| `npm run supabase -- <args>`                                              | Any other Supabase CLI command, for example `npm run supabase -- status`.                                       |
| `npx expo install <package>`                                              | The only way to add a package, so versions match the SDK.                                                       |

## Structure

```
src/
  app/          Routes only. Each file is one line that re-exports a screen from features/.
  features/     Screens and the parts only they use, one folder per feature.
  components/   Shared building blocks. workshop/ and tools/ hold the workshop pieces.
  domain/       Types, skills, limits, validation, ranking, labels, errors. No React, no network.
  api/          contract.ts is the interface. demo/ and supabase/ implement it. index.ts picks one.
  queries/      TanStack Query hooks for everything in the API, plus the outbox and live updates.
  providers/    Session and connection.
  theme.ts      Every colour, size and duration.
supabase/       Config, migrations, seed and database tests.
e2e/            Playwright tests. Screenshots go to .screens/, which is not committed.
```

## Rules

**Data**

- Screens use hooks from `@/queries`. They never import `@/api/demo`, `@/api/supabase` or
  `@supabase/*`. Lint enforces this.
- Every API method rejects with an `ApiError`. Show it with `ErrorView` (a screen that could not
  load) or `InlineError` (an action that failed). The words live in `domain/errors.ts`.
- Limits and form checks live in `domain/validation.ts`. The database has the same limits.
- The demo and the database follow the same rules. A change to one needs the same change in the
  other and in the tests of both.
- `ranking.ts` has the same weights as the SQL. A database test compares them.
- Links are always `https`. The service role key never goes near the app.

**Every screen that loads something** has a loading, empty, error and offline state. Refreshing keeps
what is on screen. `Screen` already shows the offline bar.

**Code**

- Files are kebab-case. One main component per file, with its styles at the bottom.
- The React Compiler is on, so no `useMemo` or `useCallback` by habit.
- Shared values use `.get()` and `.set()`. Go back to JavaScript with `scheduleOnRN`.
- Gesture Handler 3 hooks: `usePanGesture`, `useTapGesture`.
- `StyleSheet.absoluteFill` is a plain object now. `absoluteFillObject` is gone.
- iOS silently drops a sheet that opens while another is closing. Open the second one from the
  first one's `onClosed`. `MenuSheet` already does. `useConfirm` does not work on screens shown with
  `presentation: 'modal'`.
- Comments say why, not what.

## Design

A real workshop at night: dark grey, practical, a little worn, with circuit-board green. The
structure comes from GitHub's mobile app: full-width lists, clear hierarchy, straight to the point.

**The swipe card in `features/deck/swipe-card.tsx` sets the standard.** Compare new screens with it.

**The shadow board is the signature.** A painted outline (`missing`) means someone is needed. A tool
in its place (`hung`) means someone has it covered. A green tool (`lit`) means you have what is
needed. Every tool has its skill written under it.

Each workshop piece has one job and is used for nothing else:

| Piece                             | Only for                                       |
| --------------------------------- | ---------------------------------------------- |
| `ShadowBoard`, `ToolSlot`, `Tool` | Skills and roles                               |
| `StickyNote`                      | Words a person wrote, such as a pitch or a bio |
| `StageSticker`, `LinkSticker`     | A project's stage, and links                   |
| `LabelStrip`                      | The words "Project" and "Person" on a card     |
| `Tape`, `Workbench`               | The deck                                       |
| `EmptyToolbox`                    | The matches screen when it is empty            |
| `Led`, `ProjectStatusLight`       | A status, always next to words that say it too |

**Never:** gradients, blur, glows, neon on near-black, everything in the same rounded box, emoji as
icons, all-caps headings, pill badges everywhere, sparkles, invented numbers, slogans, wood textures,
a code font or a handwriting font. Chat, forms and settings stay plain. If a decoration does not help
someone understand the screen, take it out.

**Layout**

- Colours, spacing, type and radius come from `theme.ts`. No hex values anywhere else.
- Text goes through `AppText`, in one of its few sizes. Headings are sentence case.
- Rows run edge to edge with a line under them. Do not wrap sections in cards.
- One primary button per screen. Destructive actions use `danger` and ask first with `useConfirm`.
- People have round photos (`Avatar`) and projects have square ones (`Cover`).

**Everyone can use it**

- Touch targets are at least 44 points. Icon-only buttons need a label.
- Text has to work at 160% size and long names have to wrap. In tests, `openApp(page, { textScale: 1.6 })`.
- Decoration is `aria-hidden`. Colour is never the only sign of something.
- Say state with `aria-checked`, `aria-selected`, `aria-busy`, `aria-disabled` and `aria-expanded`.
  They work on phones and in browsers. `accessibilityState` is ignored on the web.
- With reduced motion on, show the end state straight away.

**Copy:** short, plain, specific. Buttons say what they do ("Send report", not "Submit"). Errors say
what happened and what to do next. No exclamation marks from the app, no "Oops", no em dashes.

## Tests

- Unit tests sit next to the file they test. Component tests use React Native Testing Library, where
  `render` and `fireEvent` are async.
- In the browser, the demo is at `globalThis.__buildifyDemo`. Its `controls` can `fail` or `hang` any
  method, go offline and set the latency. See `e2e/helpers.ts`.
- Loading another address starts a fresh demo. Move around by tapping, or with `goTo`.
- Never weaken a test to make it pass.

## Git

- Work on `main`. Commit each finished piece on its own, push after every commit, never force-push.
- Run `npm run check` first. Stage files by name, not with `git add .`, because other agents may be
  working in the same folder. If git is locked, wait and try again. Do not delete the lock file.
- Messages say what changed, such as `Add undo for the last swipe`, and end with
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never commit a `.env` file, key or token.
