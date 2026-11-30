# ABYSSAL — THE LAST SHIP

*A cinematic survival horror experience hidden inside a custom 404 page.*

<https://abyssal-the-last-ship.onrender.com/>

**Live experience:** [Play ABYSSAL — THE LAST SHIP](https://abyssal-the-last-ship.onrender.com/the-last-ship)  
**Research portal:** [Open the ABYSSAL website](https://abyssal-the-last-ship.onrender.com/)

You were looking for a page that doesn't exist. Instead, you found a ship lost beneath the ocean.

ABYSSAL is a browser-based survival horror experience built around the unexpected discovery of an abandoned deep-sea vessel. Its Express server turns unknown URLs into the entrance to the game.

## Cinematic walkthrough

[Watch or download the 60-second walkthrough](media/ABYSSAL_60s_Cinematic_Walkthrough.mp4)

A silent cinematic montage of live website captures, covering the research portal, transmission archive, ship exploration, radio puzzle, relay recovery and escape ending.

- Duration: 60 seconds
- Format: MP4 (H.264), 1920 × 1080, 30 fps
- Audio: none

## Experience

Explore the ship, investigate its rooms, piece together a transmission, restore power and attempt to recover the relay fragment before the threat aboard the vessel reaches you.

## Verified features

The current source includes:

- A public-facing research portal and transmission archive.
- A custom 404 experience served for unknown routes with a genuine HTTP `404` status.
- Five connected locations: the Bridge, Corridor, Crew Quarters, Engine Room and Flooded Lower Deck.
- Environmental clues and room-to-room exploration.
- An auxiliary power objective and a radio receiver puzzle built around **47.40 Hz**.
- A relay recovery objective and an escape/ending sequence.
- Creature encounters, escalating threat behaviour, flashlight, hiding and bulkhead interactions.
- A restart flow.
- Keyboard controls and on-screen controls in the game interface.
- Audio disabled by default, with an in-game audio toggle.

These features are documented from the project source; exact browser/device compatibility should be confirmed on the target devices.

## Screenshots

| Research portal | Transmission archive |
|---|---|
| ![ABYSSAL home page](screenshots/01-home-desktop.png) | ![Transmission archive](screenshots/02-archive-desktop.png) |

| Entering the ship | Engine room |
|---|---|
| ![404 game entry](screenshots/mission-12/01-desktop-arrival.png) | ![Engine room gameplay](screenshots/mission-12/05-engine-room.png) |

**Mobile gameplay**

![ABYSSAL mobile gameplay](screenshots/mission-12/11-mobile-gameplay.png)

## Technology

- **Runtime:** Node.js
- **Server:** Express 4
- **Frontend:** HTML, CSS and vanilla JavaScript
- **Assets:** Local photographic JPG assets
- **Package manager:** npm

## Requirements

- Node.js (a current LTS release is recommended)
- npm

## Run locally

1. Clone or download this repository.
2. Open a terminal in the project root.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the server:

   ```bash
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000).

The server uses `process.env.PORT` when supplied and otherwise defaults to port `3000`.

## Routes

| Path | Behaviour |
|---|---|
| `/` | ABYSSAL research portal |
| `/archive` | Transmission log archive |
| Any unknown path | Custom survival-horror 404 experience (HTTP 404) |

The game is intentionally entered through a missing page. Visiting an unknown path is therefore part of the experience, not an error in the deployment.

## Controls

- **W / A / S / D** or **Arrow keys** — move
- **E** — interact
- **F** — toggle flashlight
- **Escape** — pause

The game interface also includes touch-friendly on-screen controls. Audio starts off and can be enabled using the in-game audio control.

## Deployment — Render

**Live deployment:** [https://abyssal-the-last-ship.onrender.com/](https://abyssal-the-last-ship.onrender.com/)

Deploy this project as a **Node.js Web Service**, not a Static Site. The Express server is responsible for the custom route handling and HTTP 404 response.

When the repository root contains `package.json`, use:

| Setting | Value |
|---|---|
| Runtime / Language | Node |
| Root Directory | Leave blank (repository root) |
| Build Command | `npm install` |
| Start Command | `npm start` |

Render supplies the `PORT` environment variable. The server listens on `0.0.0.0` and uses that port automatically.

1. Create a new **Web Service** in the Render dashboard.
2. Connect the GitHub repository.
3. Select the `main` branch.
4. Enter the settings in the table above.
5. Choose a plan and deploy.
6. When deployment reports **Live**, test `/`, `/archive` and an arbitrary missing path (for example `/the-last-ship`).

Official guide: [Deploy a Node Express App on Render](https://render.com/docs/deploy-node-express-app).

## Horror experience notice

ABYSSAL is designed as a survival-horror experience and includes unsettling imagery, creature encounters, threat/breach sequences and atmospheric sound. Audio is disabled by default.

## Credits and attribution

The project includes local photographic assets and locally authored frontend code. No external asset attribution information was present in the supplied project files; add creator/source credits here if required by the asset licences or original creators.

## Project structure

```text
.
├── server.js
├── package.json
├── package-lock.json
├── public/
│   ├── index.html
│   ├── archive.html
│   ├── 404.html
│   ├── assets/
│   ├── css/
│   └── js/
└── screenshots/
```
