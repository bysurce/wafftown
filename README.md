# Wafftown

A 3D open-world street-life game set in Warri, Delta State. It runs in the browser. Three.js and Vite, the city, vehicles, textures and sounds are generated in code.

    npm install
    npm run dev      # local
    npm run build    # outputs dist/

| File | What it holds |
| --- | --- |
| `src/main.js` | Game loop, player, combat, police, traffic, missions, HUD, touch controls |
| `src/world.js` | City layout, buildings, roads, bridge, collisions |
| `src/people.js` | Skinned characters, clothing, animation, guns |
| `src/vehicles.js` | Keke, minibus, okada, cars, police pickup |
| `src/life.js` | Roles, work, food, sleep, canoe crossing, businesses, menus |
| `src/dialogue.js` | Conversation engine: intents, moods, haggling, replies |
| `src/sky.js`, `src/audio.js` | Day and night cycle, synthesised sound and radio |

To add lines people can say, edit `G` and `BARK` in `src/dialogue.js`. To add story steps, edit `STEP` and `talkMission` in `src/main.js`.

## Characters

Bodies are baked offline by `tools/build_people.py` into `public/people.bin` and `public/skin_*.jpg` from the MakeHuman base mesh and shape targets (CC0, via the `anny` Python package). The script expects that package unpacked next to it in `anny_x/`, and the `meshoptimizer` npm package.

## The map
Roads, side streets, rivers, building footprints and business names are real, from OpenStreetMap (© OpenStreetMap contributors, ODbL). Where nobody has drawn the buildings yet (parts of Effurun, PTI and eastern Udu), plots are invented; wall colours, shop fronts and floors are invented everywhere except the photo-matched buildings. The extract is in `data/`; `node tools/build_map.mjs` turns it into `public/warri.json` and `public/warri.bin`. `src/town.js` holds the network, ground and collisions; `src/world.js` builds 200 m squares around the player.

## Pages and online play

`index.html` is the front page (The Warri We Want); `play.html` is the game. `src/real.js` holds the realistic surfaces, cloth, skin, grass and final picture, `tools/bake_textures.py` makes the textures in `public/tx`, `src/inside.js` builds rooms, `src/econ.js` holds buildings, prices and doors, `src/flat.js` is the flat view, `src/net.js` is chat, other players and suggestions.

`api/index.js` is the online service (Vercel function + Neon Postgres). It creates its own tables on first use. Environment variables:

- `DATABASE_URL`: set by the Neon integration.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: redirect address `https://wafftown.vercel.app/api/auth/google/callback`.
- `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`: return address `https://wafftown.vercel.app/api/auth/apple/callback`.
- `SESSION_SECRET` (optional): changing it signs everybody out.

Without `DATABASE_URL` the game still runs, with everything saved on the player's own device. Test locally with `LOCAL_DB=1 npm run preview`. `data/extra.txt` holds business names checked by eye.
