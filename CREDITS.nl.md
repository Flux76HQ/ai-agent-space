# Bronnen en licenties

[English](CREDITS.md) · [Nederlands](CREDITS.nl.md)

Alle modellen, meubels, planten, personages, portretten, wanddecoraties en
schermtexturen zijn gemaakt voor AI Agent Space. `src/office` bouwt de
robotbehuizingen, beweegbare gewrichten, gebogen vizieren, eikenhouten vloer,
prenten en skyline op uit procedurele geometrie en lokale canvastekeningen.
`src/Portrait.tsx` tekent de bijpassende SVG-portretten. Er worden geen
modelpakketten, gedownloade texturen, schermafbeeldingen of weblettertypen gebruikt.

- De outfits en accessoires per rol en het meubilair per afdeling zijn originele
  procedurele ontwerpen. Het scherm ‘Over deze app’ gebruikt de Flux76-woordmerken
  van de uitgever, lokaal meegeleverd als `public/flux76-light.png` en `public/flux76-dark.png`.
- De ronde tafels, stoelopstellingen, laptops, verbindingsgangen, vergaderruimtes
  en lounges zijn originele procedurele ontwerpen.
  De eigenaar levert de project- en teamlogo’s aan. Ze worden niet meegeleverd met de app.

- [Three.js](https://github.com/mrdoob/three.js) — MIT, inclusief RoundedBoxGeometry,
  BufferGeometryUtils en de procedurele RoomEnvironment voor reflecties.
- [React Three Fiber](https://github.com/pmndrs/react-three-fiber) en
  [drei](https://github.com/pmndrs/drei) — MIT, integratie van de scène, camerabesturing rond een punt en schaduwen.
- [Lucide](https://lucide.dev/license) — ISC en MIT, pictogrammen voor de gebruikersinterface.
- [Material Design Icons](https://pictogrammers.com/library/mdi/) — Pictogrammers,
  Apache 2.0, lokaal meegeleverde paden uit `@mdi/js` voor navigatie- en menupictogrammen.
- `src/henk.webp` is een speciaal voor de app met AI gemaakte inlogillustratie,
  gebaseerd op het eigen 3D-model van de coördinator. De afbeelding wordt lokaal
  meegeleverd en bevat geen live profielgegevens.
- `public/icon.svg` is een origineel logo met een baan en een ster. De Apple-pictogrammen,
  maskeerbare pictogrammen en gewone PNG-pictogrammen zijn lokaal gerasterde versies van dat ontwerp.
