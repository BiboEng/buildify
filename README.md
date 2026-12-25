# Buildify

Find people to build projects with. Someone with a project finds people for it. Someone with skills
but no idea finds a project, or another person to come up with one together. Swipe, match, chat, and
form a team.

Built with Expo SDK 58, Expo Router, TypeScript and Supabase, for iOS and Android. It also runs on
the web, which the tests use.

There are two ways to run it. **Demo mode** needs nothing but Node and keeps everything in memory.
**Supabase mode** uses a real database, on your computer or hosted.

- [Run the demo](#run-the-demo)
- [Run it with local Supabase](#run-it-with-local-supabase)
- [Open it on a real phone](#open-it-on-a-real-phone)
- [Connect a hosted Supabase project](#connect-a-hosted-supabase-project)
- [What is different on Windows with WSL](#what-is-different-on-windows-with-wsl)
- [How it is built](#how-it-is-built)
- [Tests](#tests)

You need Node 22.13 or newer. Run every command from this folder, in PowerShell on Windows.

## Run the demo

```
npm install
npm start
```

Press `w` to open it in a browser. For your phone, see [below](#open-it-on-a-real-phone).

On the log-in screen, **Log in as Robin** opens an account that already has a project, a team,
matches and chats. Or create your own: the sample people like you back, answer messages, accept
invites and invite you to their projects, so you can try everything alone.

The demo forgets everything when the app reloads. To try it as two people, log out and create a
second account without reloading.

## Run it with local Supabase

This runs a complete Supabase on your computer: database, log-in, live updates and file storage.

**1. Start it.** This works with Docker Desktop. Without Docker, it runs inside WSL on its own, which
needs Ubuntu 22.04 or newer (`wsl --install` if you have no WSL yet).

```
npm run db:start
```

The first start downloads Supabase, which takes a few minutes and about 1.5 GB of disk. When it is
ready it prints a table. Copy the value next to **Publishable**.

**2. Create the tables and sample people.**

```
npm run db:reset
```

Run this again whenever you want to start over. It deletes everything in the local database first.

**3. Tell the app to use it.** Copy `.env.example` to `.env` and fill it in:

```
EXPO_PUBLIC_API_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<the Publishable value from step 1>
```

**4. Start the app** with `npm start`, and press `w`. Restart Expo after every change to `.env`.

Create an account, or log in as one of the sample people. Their emails and password are at the top of
`supabase/seed.sql`.

You can look inside the database at http://127.0.0.1:54323. Stop everything with `npm run db:stop`.
Your data is still there next time.

## Open it on a real phone

Install **Expo Go** from the App Store or Google Play. It has to support SDK 58, which the current
store version does.

### Demo mode

1. Put the phone and the computer on the same Wi-Fi.
2. Run `npm start` **in PowerShell, not inside WSL**.
3. Scan the QR code, with the Camera app on an iPhone or inside Expo Go on Android.

If the phone cannot connect:

- The first time, Windows asks whether Node.js may use the network. Allow it.
- Windows blocks this on networks marked **Public**. At home, open Settings > Network & internet >
  Wi-Fi > your network, and choose **Private network**. Do not do this in a café or at school.
- School and office networks often keep devices apart, and then nothing on this list helps. Use a
  tunnel instead: `npm install -g @expo/ngrok`, then `npx expo start --tunnel`.

### With Supabase

`127.0.0.1` and `localhost` always mean "this device". On your phone that is the phone itself, so the
address that works in your browser cannot work there. Local Supabase also only listens to programs on
your own computer.

**The simple way is a [hosted project](#connect-a-hosted-supabase-project).** Its address works from
anywhere.

To use local Supabase from your phone, Windows has to pass connections on to it:

1. Find your computer's address on the network. Run `ipconfig` and look for **IPv4 Address** under
   your Wi-Fi adapter, for example `192.168.1.20`. Ignore the one called `vEthernet (WSL)`.
2. Open PowerShell **as administrator** and run:

   ```powershell
   netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=54331 connectaddress=127.0.0.1 connectport=54321
   New-NetFirewallRule -DisplayName "Buildify phone testing" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 54331 -Profile Private
   ```

3. In `.env`, use your own address with the new port, then restart Expo:

   ```
   EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.20:54331
   ```

4. When you are done, close it again, also as administrator:

   ```powershell
   netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=54331
   Remove-NetFirewallRule -DisplayName "Buildify phone testing"
   ```

Only do this on a network you trust. Local Supabase uses the same keys on every computer, so while
this is open, anyone on the network could read your test data. These port forwarding steps follow
Microsoft's documentation but have not been tried with this project.

## Connect a hosted Supabase project

These steps have not been run, because this project was built against local Supabase only.

1. Create a project at https://supabase.com/dashboard and keep its database password.
2. Connect this folder to it and create the tables. The project ref is the part of the dashboard
   address after `/project/`.

   ```
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote
   ```

   This does not add the sample people, and it should not: their password is in this repository.

3. In the dashboard, open **Connect** and copy the project URL and the **publishable** key into
   `.env`:

   ```
   EXPO_PUBLIC_API_MODE=supabase
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   Never use the secret or service role key. Everything in `.env` ends up inside the app, and that
   key gets around every security rule.

4. Decide about email confirmation, under **Authentication > Sign In / Providers > Email**. New
   projects ask people to confirm their address, but Supabase's built-in email only reaches members of
   your own team and sends two messages an hour. While you are testing, turn **Confirm email** off.
   Before real people use it, turn it on and set up your own email service under
   **Authentication > Emails > SMTP Settings**.
5. On the same page, set the minimum password length to 8, which is what the app asks for.
6. For **Forgot your password?**, open **Authentication > Emails > Reset password**. Use the subject
   `Your Buildify code` and paste in `supabase/templates/recovery.html`. The app asks for a code, and
   the standard email only has a link. This also needs your own email service from step 4.
7. Restart Expo with `npm start`.

### Log in with Google

The button stays hidden until you have done this. It needs a hosted project. Like the steps above,
this has not been run against a real Google account.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and fill in the
   consent screen under **Google Auth Platform**: app name, your email, **External**.
2. Under **Clients**, create a client of type **Web application**. Also for the phone app, because
   Google talks to Supabase and not to the app. Add this **Authorized redirect URI**:

   ```
   https://<project-ref>.supabase.co/auth/v1/callback
   ```

3. In the Supabase dashboard, open **Authentication > Sign In / Providers > Google**, switch it on, and
   paste the client ID and client secret. The secret goes there and nowhere else, never in `.env`.
4. Under **Authentication > URL Configuration**, add these **Redirect URLs**:

   ```
   buildify://auth-callback
   exp://**
   http://localhost:8081/**
   ```

   The first is for the finished app. The other two are for Expo Go and the browser while you are
   building. Take them out before real people use it.

5. Add `EXPO_PUBLIC_GOOGLE_LOG_IN=true` to `.env` and restart Expo.
6. While the consent screen is in **Testing**, only the test users you list there can log in. Press
   **Publish app** when you are ready.

Google does not say whether someone is an adult, so new people are asked in the first step after
logging in. For the App Store, Apple asks apps with a Google log-in to also offer one that keeps
people's data private, such as Sign in with Apple. That is not built yet.

### Notifications on the phone

People hear about new matches, invites and messages while the app is closed. The database sends these
through Expo, which passes them on to Apple and Google. They say who, and never what a message says.

They need a real build of the app on a real phone. In Expo Go, in a browser and in the demo the app
does not offer them. They have not been tried on a real phone yet.

1. Give the app a project at Expo. This adds a project id to `app.json`, and until it is there the app
   does not offer notifications.

   ```
   npx eas-cli login
   npx eas-cli init
   ```

2. **Android:** create a project in the [Firebase console](https://console.firebase.google.com/) and
   add an Android app with the package name `com.buildify.app`. Put its `google-services.json` in this
   folder and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`.
   Then, under **Settings > Service accounts**, generate a private key and give it to Expo with
   `npx eas-cli credentials`. That key is secret: keep it out of this folder.
3. **iPhone:** this needs a paid Apple Developer account. `eas-cli` creates the key when you build.
4. Build the app with `npx eas-cli build` and install it. A build does not get your `.env`, so add the
   same variables to the project at expo.dev first.

Local Supabase sends to Expo as well, if a phone has registered with it.

## What is different on Windows with WSL

|                             | On Windows with WSL                                                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where to run commands       | PowerShell, in this folder. The app and Expo run on Windows. Only Supabase runs inside WSL, and `npm run db:*` does that for you.                                           |
| Why not run Expo inside WSL | WSL has its own network, so the QR code would point to an address your phone cannot reach. File changes on the Windows drive are also not noticed reliably from inside WSL. |
| Docker                      | Not needed. If Docker Desktop is running, `npm run db:start` uses it. The database it creates is separate from the one in WSL.                                              |
| `localhost`                 | Windows can open what runs in WSL at `127.0.0.1`. Your phone cannot.                                                                                                        |
| Where the database lives    | Inside WSL, in `~/.supabase`, because Postgres cannot keep its files on the Windows drive. The Supabase program itself is in `~/.cache/buildify`.                           |
| Getting the space back      | Run `npm run supabase -- stack destroy`, then delete those two folders inside WSL.                                                                                          |

## How it is built

```mermaid
flowchart TB
  subgraph phone["Phone"]
    screens["Screens<br/>deck, matches, chat, projects, profile"]
    data["Data layer<br/>loaded data and unsent messages"]
    contract["API contract<br/>everything the app can ask for"]
    demo["Demo backend<br/>in memory"]
    client["Supabase client"]
    screens --> data --> contract
    contract -->|demo mode| demo
    contract -->|Supabase mode| client
  end

  subgraph supabase["Supabase"]
    auth["Auth<br/>accounts and sessions"]
    functions["Database functions<br/>check who is asking and what they may do"]
    tables[("Locked tables<br/>people, projects, matches, chats, invites")]
    realtime["Realtime<br/>one private channel per person"]
    storage["Storage<br/>photos"]
    functions -->|read and save| tables
    tables -->|something changed| realtime
  end

  google["Google"]
  email["Email service"]

  client -->|log in| auth
  client -->|swipe, send, invite| functions
  client -->|upload photo| storage
  realtime -.->|look again| client
  auth -->|who is this?| google
  auth -->|send code| email
```

- **The database decides, not the phone.** The app cannot read or change a table. It can only call
  functions, and each one works out who is asking from their log-in.
- **The demo follows the same rules.** Screens only know the API contract, so they work the same with
  either backend.

### What happens when Ana writes to Ben

```mermaid
sequenceDiagram
  participant Ana as Ana's phone
  participant DB as Database
  participant RT as Realtime
  participant Ben as Ben's phone

  Ana->>DB: Send this message
  DB->>DB: Is Ana in this chat?
  DB->>DB: Save the message
  DB-->>Ana: Saved
  DB->>RT: This chat changed
  RT-->>Ben: Look again
  Ben->>DB: What is new in this chat?
  DB->>DB: Is Ben in this chat?
  DB-->>Ben: The message
```

A live update only says that something changed, never what. Ben's phone has to ask for the message,
so someone who was just removed or blocked gets nothing.

## Tests

```
npm run check        type check, lint, unit tests and a scan for secrets
npm run test:e2e     the web app at phone size, in demo mode
npm run test:db      the database and its security rules, needs npm run db:start
```

The browser tests need a one-time `npx playwright install chromium`. Screenshots go to `.screens/`.

`CLAUDE.md` explains how the code is organised, `DECISIONS.md` why, and `PROGRESS.md` what is next.
