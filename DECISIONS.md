# Decisions

One line for each thing the brief left open, newest last.

- The project lives in its own `buildify` folder with its own git repo, because the home folder it was started from is already a git repo and is not empty.
- Expo SDK 58, because it is the current stable SDK and the store version of Expo Go only opens SDK 58 projects.
- Local Supabase runs without Docker, inside WSL, using the CLI's native runtime (`experimental.stack` in `supabase/config.jsonc`). Docker was not installed here. If Docker is running, the same command uses it instead.
- The keyboard is handled with React Native's `KeyboardAvoidingView`. Keyboard Controller is smoother but is not in Expo Go.
- `npm audit` lists issues in `react-native-svg`'s CSS parser and in Jest's file search. Both versions are pinned by the SDK, the app never parses outside SVG files, and Jest never ships, so they are left alone.
- People get no direct access to any database table. The app only calls functions, which work out who is asking from the log-in. Row-level security is on for every table with no policies, as a second lock.
- Live updates only say what changed. Each person has one private channel, and the database works out who to tell at that moment. A shared channel per chat would keep delivering to someone who was just removed or blocked, because access is only checked on joining.
- "Liked you" moves a card up by one and a half matched skills. It does not go straight to the top, which would give it away.
- A person who matched on a project can only be invited to that project. A match without a project can be used for any project you own.
- Starting a project together makes the one who fills in the form its owner. The other person gets an invite and still has to accept.
- When one of two teammates blocks the other, the one who does not own the project leaves the team. If neither owns it, both stay and stop seeing each other's messages and names.
- Sample people in the demo use CC0 photos, credited in `assets/demo/CREDITS.md`.
- The app icon, bundle id (`com.buildify.app`) and name are placeholders to check before a store release.
- A forgotten password is replaced with a code from an email and not with a link, because a link has to open the app and Expo Go cannot be opened that way reliably. Changing it logs out every other phone.
- Google accounts start without the age confirmation, and the first onboarding step asks for it. The database lets nobody past that step without it.
- A match remembers who has not seen it yet, which is always the one who liked first. Their match moment plays when the app opens, comes back, or shows Matches. While they are using the app it only counts on the Matches tab, because filling the screen in the middle of a swipe or a message would be in the way.
- Notifications are sent by the database itself (`pg_net`), so there is no extra server to run or keep secrets on. They never contain what a message says, because they show on a locked phone.
- A phone belongs to a log-in and not to a person. Ending the log-in, however that happens, ends its notifications.
- Several messages in a row are one notification. The next one counts again after two minutes, or once they have been read.
- Notifications are offered after the first like, and once per phone. Phones only allow asking once or twice, so the app asks when it is clear what they are good for.
- Google opens in a browser on top of the app, through Supabase. Google's own library is smoother but is not in Expo Go.
