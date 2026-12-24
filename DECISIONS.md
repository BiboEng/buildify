# Decisions

One line for each thing the brief left open, newest last.

- The project lives in its own `buildify` folder with its own git repo, because the home folder it was started from is already a git repo and is not empty.
- Expo SDK 58, because it is the current stable SDK and the store version of Expo Go only opens SDK 58 projects.
- Local Supabase runs without Docker, inside WSL, using the CLI's native runtime (`experimental.stack` in `supabase/config.jsonc`). Docker was not installed here. If Docker is running, the same command uses it instead.
- The keyboard is handled with React Native's `KeyboardAvoidingView`. Keyboard Controller is smoother but is not in Expo Go.
- `npm audit` lists issues in `react-native-svg`'s CSS parser and in Jest's file search. Both versions are pinned by the SDK, the app never parses outside SVG files, and Jest never ships, so they are left alone.
