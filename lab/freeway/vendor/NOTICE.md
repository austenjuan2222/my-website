# Astronomy sources

`../star-catalog.js` contains the 1,627 stars with visual magnitude <= 5 from
[d3-celestial stars.6.json](https://github.com/ofrohn/d3-celestial/blob/7e720a3de062059d4c5400a379146a601d9010e0/data/stars.6.json),
commit `7e720a3de062059d4c5400a379146a601d9010e0` (BSD-3-Clause, copyright Olaf Frohn).
Each row is `[HIP id, J2000 right ascension degrees, declination degrees, V magnitude, B-V]`.
Upstream coordinates wrap RA into -180..180; they are normalized by the coordinate transform.
See `d3-celestial-LICENSE`. Original catalog conversion/source details are in the
[upstream data documentation](https://github.com/ofrohn/d3-celestial/blob/7e720a3de062059d4c5400a379146a601d9010e0/data/readme.md).

`suncalc.js` is an unmodified copy of [SunCalc index.js](https://github.com/mourner/suncalc/blob/e74c269603dc232d0b3c9d0b4cabe9d75be35c25/index.js),
commit `e74c269603dc232d0b3c9d0b4cabe9d75be35c25` (BSD-2-Clause, copyright Volodymyr Agafonkin).
See `suncalc-LICENSE`. Its current APIs use degrees and north-clockwise azimuths.
Lunar calculations include topocentric parallax and atmospheric refraction.
The small lunar reference fixture in `scripts/freeway-sky.test.mjs` is taken from
[SunCalc test/fixtures.json](https://github.com/mourner/suncalc/blob/e74c269603dc232d0b3c9d0b4cabe9d75be35c25/test/fixtures.json),
whose coordinates were fetched from JPL Horizons; it is covered by the same license.

The renderer uses J2000 precession and local sidereal time for star directions.
Star extinction, twinkle, apparent star size, lunar surface shading and moonlight
exposure are visual approximations. No fabricated stars or constellation geometry is added.
