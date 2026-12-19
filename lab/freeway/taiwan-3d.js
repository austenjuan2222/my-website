import { FACADE_ZOOM, installFacadeDetail } from './building-facades.js?v=20261219-facades';

const BUILDING_ID = 'twin-buildings';
const ROOF_ID = 'twin-building-roofs';
const BUILDING_ZOOM = 14;
const TERRAIN_ID = 'twin-terrain';
const TERRAIN_ZOOM = 9;

const terrainSource = {
  type: 'raster-dem',
  tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
  encoding: 'terrarium',
  tileSize: 512,
  maxzoom: 12,
  attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
};

const height = ['max', 3, ['to-number', ['coalesce', ['get', 'render_height'], 6], 6]];
const base = ['max', 0, ['min', height, ['to-number', ['get', 'render_min_height'], 0]]];
// Stable facade colors for footprints that have no mapped color.
const facade = ['%', ['to-number', ['id'], 0], 5];
const facadeColor = ['interpolate', ['linear'], height,
  6, ['to-color', ['match', facade, 0, '#cfb290', 1, '#e1c6a4', 2, '#c3866e', 3, '#b8bfaf', '#9cb6bd']],
  45, ['to-color', ['match', facade, 0, '#c6ad93', 1, '#d3c5b2', 2, '#b88e83', 3, '#a9b3b0', '#86a4b3']],
  160, ['to-color', ['match', facade, 0, '#80a7b7', 1, '#a3b9c5', 2, '#7299a7', 3, '#879cb2', '#8ab4b1']],
];
const buildingLayer = {
  id: BUILDING_ID,
  type: 'fill-extrusion',
  source: 'openmaptiles',
  'source-layer': 'building',
  minzoom: BUILDING_ZOOM,
  filter: ['!', ['has', 'hide_3d']],
  paint: {
    'fill-extrusion-color': ['to-color', ['get', 'colour'], facadeColor],
    'fill-extrusion-height': height,
    'fill-extrusion-base': base,
    'fill-extrusion-opacity': 1,
  },
};

// Separate the roof material from the repeating wall pattern. The shallow cap
// stays within centimeter-scale height precision of the supplied city geometry.
const roofLayer = {
  ...buildingLayer,
  id: ROOF_ID,
  minzoom: FACADE_ZOOM,
  paint: {
    'fill-extrusion-base': height,
    'fill-extrusion-height': ['+', height, 0.06],
    'fill-extrusion-color': ['to-color', ['get', 'roof_colour'],
      ['step', height, ['to-color', ['match', facade, 0, '#b5a895', 2, '#9d8477', 3, '#a6a9a3', '#aba99f']],
        22, '#92999a', 52, '#839098']],
    'fill-extrusion-opacity': 1,
    'fill-extrusion-vertical-gradient': false,
  },
};

// Building heights are OpenMapTiles render values (including estimates).
// Terrain exaggeration stays at 1 so the flight controller can sample true elevations.
export function installTaiwan3D(map, {
  reducedMotion = false, isFlying = () => false, onDetail = () => {}, onTerrain = () => {},
} = {}) {
  let detail, terrainState;
  let source, loaded = false, errors = 0, terrainFailed = false;
  let firstTileTimer, styleFrame;
  let wasDetailed = false;
  let refreshFacades;
  let disposed = false;

  function reportTerrain(state) {
    if (state === terrainState) return;
    terrainState = state;
    onTerrain(state);
  }

  function setFlat() {
    if (map.getTerrain()?.source === TERRAIN_ID) map.setTerrain(null);
  }

  function failTerrain() {
    clearTimeout(firstTileTimer);
    terrainFailed = true;
    setFlat();
    reportTerrain('unavailable');
  }

  function refreshTerrain() {
    if (!isFlying() && map.getZoom() < TERRAIN_ZOOM) {
      clearTimeout(firstTileTimer);
      firstTileTimer = undefined;
      terrainFailed = false;
      errors = 0;
      setFlat();
      reportTerrain('off');
      return;
    }
    if (terrainFailed) {
      reportTerrain('unavailable');
      return;
    }
    if (!source) {
      map.addSource(TERRAIN_ID, terrainSource);
      source = map.getSource(TERRAIN_ID);
    }
    if (map.getTerrain()?.source !== TERRAIN_ID) {
      map.setTerrain({ source: TERRAIN_ID, exaggeration: 1 });
    }
    if (!loaded && firstTileTimer === undefined) {
      firstTileTimer = setTimeout(() => {
        if (!loaded && map.getTerrain()?.source === TERRAIN_ID) failTerrain();
      }, 20000);
    }
    reportTerrain(loaded ? 'ready' : 'loading');
  }

  function installLayers() {
    if (disposed || !map.getSource('openmaptiles')) return;
    if (!map.getLayer(BUILDING_ID)) {
      // OpenFreeMap Dark uses landuse_park; Bright uses park and landcover-grass-park.
      if (map.getLayer('landuse_park')) {
        if (map.getLayer('background')) map.setPaintProperty('background', 'background-color', '#182822');
        map.setPaintProperty('landuse_park', 'fill-color', '#234031');
        if (map.getLayer('landcover_wood')) {
          map.setPaintProperty('landcover_wood', 'fill-pattern', null);
          map.setPaintProperty('landcover_wood', 'fill-color', '#294736');
        }
        if (map.getLayer('water')) map.setPaintProperty('water', 'fill-color', '#172e43');
      }
      const labels = map.getStyle().layers.find((layer) => layer.type === 'symbol');
      map.addLayer(buildingLayer, labels?.id);
      map.addLayer(roofLayer, labels?.id);
      refreshFacades = installFacadeDetail(map, BUILDING_ID, height, facade);
    }
    const currentSource = map.getSource(TERRAIN_ID);
    if (currentSource !== source) {
      clearTimeout(firstTileTimer);
      firstTileTimer = undefined;
      source = currentSource;
      loaded = false;
      errors = 0;
    }
    refresh();
  }

  function refresh() {
    if (disposed || !map.getLayer(BUILDING_ID)) return;
    refreshTerrain();
    refreshFacades?.();
    const detailed = map.getZoom() >= BUILDING_ZOOM;
    if (detailed !== detail) {
      detail = detailed;
      onDetail(detailed);
    }
    if (detailed && !wasDetailed && map.getPitch() < 18 && !isFlying()) {
      map.easeTo({ pitch: 55, duration: reducedMotion ? 0 : 550 });
    }
    wasDetailed = detailed;
  }

  function onStyleData() {
    // setStyle with style diffs may emit styledata without recreating the style.
    if (styleFrame !== undefined) return;
    styleFrame = requestAnimationFrame(() => {
      styleFrame = undefined;
      if (map.isStyleLoaded()) installLayers();
    });
  }

  function onSourceData(event) {
    if (event.sourceId !== TERRAIN_ID || !event.tile?.dem || terrainFailed) return;
    loaded = true;
    clearTimeout(firstTileTimer);
    firstTileTimer = undefined;
    if (map.getTerrain()?.source === TERRAIN_ID) reportTerrain('ready');
  }

  function onError(event) {
    if (event.sourceId !== TERRAIN_ID || loaded || terrainFailed) return;
    if (++errors >= 3) failTerrain();
  }

  map.on('style.load', installLayers);
  map.on('styledata', onStyleData);
  map.on('zoomend', refresh);
  map.on('sourcedata', onSourceData);
  map.on('error', onError);
  if (map.isStyleLoaded()) installLayers();

  return {
    refresh,
    dispose() {
      disposed = true;
      map.off('style.load', installLayers);
      map.off('styledata', onStyleData);
      map.off('zoomend', refresh);
      map.off('sourcedata', onSourceData);
      map.off('error', onError);
      clearTimeout(firstTileTimer);
      if (styleFrame !== undefined) cancelAnimationFrame(styleFrame);
      setFlat();
      if (map.getLayer(ROOF_ID)) map.removeLayer(ROOF_ID);
      if (map.getLayer(BUILDING_ID)) map.removeLayer(BUILDING_ID);
      if (map.getSource(TERRAIN_ID)) map.removeSource(TERRAIN_ID);
    },
  };
}
