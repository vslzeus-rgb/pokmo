# Grovebound

A small Three.js creature-collector clicker game.

## Project layout

- `index.html` contains the app shell and the Three.js import map.
- `styles.css` contains layout, visual styling, and responsive rules.
- `src/main.js` starts the game, builds the clearing, and handles UI/state.
- `src/creatures.js` contains the encounter roster and procedural character models.
- `assets/models/` stores imported GLB character assets such as `squirtle.glb`.

## Run locally

From the project root, start a static server:

```powershell
py -m http.server 8000
```

Open `http://localhost:8000`. The app imports Three.js and fonts from CDNs, so the browser needs network access.