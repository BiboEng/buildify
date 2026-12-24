# Progress

A new session can pick up from here. Start with `CLAUDE.md`, then this file.

## Phases

| Phase | What                                                                                      | State |
| ----- | ----------------------------------------------------------------------------------------- | ----- |
| 1     | Foundation: domain, API contract, demo backend, theme, components, navigation, swipe card | Done  |
| 2     | Backend, Discovery and Collaboration, built side by side                                  | Next  |
| 3     | Integration, in both modes                                                                |       |
| 4     | Interface polish by one UI agent                                                          |       |
| 5     | Review by someone who built none of it                                                    |       |

## Phase 1: done

- Expo SDK 58 project with strict TypeScript, lint and one command for every check.
- Local Supabase that starts from Windows without Docker.
- Domain rules, the full API contract, and an in-memory demo with sample people who like back, reply
  and accept invites.
- Query hooks for every API method, an outbox for unsent messages, and live updates.
- Theme with contrast tests, twelve tools, and the shared components.
- Every route exists. The deck shows real cards you can swipe. All other screens are stubs.

## Next: phase 2

| Agent         | Owns                                                  |
| ------------- | ----------------------------------------------------- |
| Backend       | `supabase/`, `src/api/supabase/`                      |
| Discovery     | `src/features/{auth,onboarding,deck,profile}`         |
| Collaboration | `src/features/{matches,chat,projects,teams,settings}` |

Everything else is shared, and only the lead changes it.
