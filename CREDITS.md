# Credits

[English](CREDITS.md) · [Nederlands](CREDITS.nl.md)

All models, furniture, plants, characters, portraits, wall art and display textures
were created for AI Agent Space. `src/office` builds the robot shells, articulated
joints, curved visors, oak floor, prints and skyline from procedural geometry
and local canvas drawings. `src/Portrait.tsx` draws the matching SVG portraits. No model
packs, downloaded textures, screenshot assets or web fonts are used.

- Role outfits, accessories and department furniture are original procedural
  designs. The About screen uses the publisher's Flux76 wordmarks, bundled
  locally as `public/flux76-light.png` and `public/flux76-dark.png`.
- Round tables, chair layouts, laptops, connecting halls, meeting rooms
  and lounges are original procedural designs.
  Project and team logos are owner-supplied, not bundled with the app.

- [Three.js](https://github.com/mrdoob/three.js) — MIT, including RoundedBoxGeometry,
  BufferGeometryUtils and the procedural RoomEnvironment for reflections.
- [React Three Fiber](https://github.com/pmndrs/react-three-fiber) and
  [drei](https://github.com/pmndrs/drei) — MIT, scene integration, orbit controls and shadows.
- [Lucide](https://lucide.dev/license) — ISC and MIT, interface glyphs.
- [Material Design Icons](https://pictogrammers.com/library/mdi/) — Pictogrammers,
  Apache 2.0, locally bundled navigation and menu paths from `@mdi/js`.
- `src/henk.webp` is an original AI-generated login illustration based on
  the app's own coordinator model. It is bundled locally and contains no live profile data.
- `public/icon.svg` is an original orbit and star mark for this app. The Apple, maskable
  and regular PNG icons are local rasterizations of that design.
