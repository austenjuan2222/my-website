import { compass, fmtClock, mapDistanceKm } from './app.js?v=20261219-true-sky';
import { sunPosition } from './sky-core.js';
import { readSkyForecast, skyObservation } from './sky-forecast.js?v=20261219-true-sky';
import { attachFreeFlight } from './free-flight.js?v=20261220-camera-reset';
import { installTaiwan3D } from './taiwan-3d.js?v=20261219-visual-repair';
import { installBlenderLandmarks, LANDMARKS } from './landmarks.js?v=20261219-visual-repair';

const TAIWAN = [[118.1, 21.86], [122.07, 26.42]];
const MAIN_ISLAND = [[120.02, 21.86], [122.06, 25.33]];
const CLIFF = [121.6904, 24.2145];
const CLIFF_TAKEOFF = { center: [121.6975, 24.2048], heading: 330, altitude: 465, pitch: 73 };
const SATELLITE_ID = 'twin-satellite-imagery';
const AERIAL_ID = 'twin-aerial-imagery';
const AERIAL_SKY = {
  day: { 'sky-color': '#85b4cc', 'horizon-color': '#d4e6e9', 'fog-color': '#c4d2d8' },
  night: { 'sky-color': '#101e35', 'horizon-color': '#344b61', 'fog-color': '#465d70' },
};
const PLACES = new Map([
  ['臺北市', [121.5654, 25.0330]], ['新北市', [121.4591, 25.0122]], ['基隆市', [121.7460, 25.1282]],
  ['桃園市', [121.3010, 24.9937]], ['新竹市', [120.9686, 24.8066]], ['新竹縣', [121.0118, 24.8278]],
  ['苗栗縣', [120.8214, 24.5649]], ['臺中市', [120.6840, 24.1493]], ['彰化縣', [120.5417, 24.0756]],
  ['南投縣', [120.6849, 23.9099]], ['雲林縣', [120.5343, 23.7052]], ['嘉義市', [120.4511, 23.4800]],
  ['嘉義縣', [120.2912, 23.4589]], ['臺南市', [120.2026, 22.9966]], ['高雄市', [120.3088, 22.6273]],
  ['屏東縣', [120.4880, 22.6734]], ['宜蘭縣', [121.7533, 24.7560]], ['花蓮縣', [121.6060, 23.9910]],
  ['臺東縣', [121.1502, 22.7554]], ['澎湖縣', [119.5667, 23.5655]], ['金門縣', [118.3215, 24.4318]],
  ['連江縣', [119.9495, 26.1588]], ['清水斷崖', CLIFF],
  ['太魯閣', [121.6110, 24.1580]], ['玉山', [120.9573, 23.4700]], ['小琉球', [120.3734, 22.3423]],
  ['綠島', [121.4834, 22.6695]], ['蘭嶼', [121.5480, 22.0480]],
  ...LANDMARKS.map(({ name, center }) => [name, center]),
]);

const normalize = (text) => text.trim().replaceAll('台', '臺').replace(/\s+/g, '').toLowerCase();

export function locatePlace(text) {
  const key = normalize(text);
  if (!key) return null;
  if (key === '馬祖') return ['連江縣', PLACES.get('連江縣')];
  if (key === '101') return ['臺北 101', PLACES.get('臺北 101')];
  if (key === '85' || key === '85大樓') return ['高雄 85 大樓', PLACES.get('高雄 85 大樓')];
  return [...PLACES].find(([name]) => normalize(name) === key)
    ?? [...PLACES].find(([name]) => normalize(name).startsWith(key)) ?? null;
}

export function installTwinUI(app) {
  const { map } = app;
  const $ = (id) => document.getElementById(id);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toolbar = document.querySelector('.twin-toolbar');
  const panel = $('panel');
  const flightControls = $('twin-flight-controls');
  const starsCanvas = $('terrain-stars');
  const watchStars = $('twin-watch-stars');
  const nightStatus = $('twin-night-status');
  const nightObservation = $('twin-star-observation');
  const nightWeather = $('twin-star-weather');
  const nightHeading = $('twin-star-heading');
  let skyPreview = null;
  let drawStars;
  let starsImport;
  let sceneSkyKey = '';
  let skyBeforeScene;
  const tools = $('twin-tools');
  const toolsSummary = tools.querySelector('summary');
  const flyButton = $('twin-fly');
  const exitFlight = $('twin-exit-flight');
  const closeTools = () => { tools.open = false; };
  tools.addEventListener('toggle', () => {
    document.body.classList.toggle('twin-tools-open', tools.open);
  });
  document.addEventListener('pointerdown', (event) => {
    if (tools.open && !tools.contains(event.target) && !event.target.closest('.maplibregl-ctrl-top-right')) closeTools();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !tools.open || $('twin-cliff-film').open) return;
    closeTools();
    toolsSummary.focus();
  });
  const narrow = matchMedia('(max-width: 640px)');
  const input = $('twin-place');
  const modelStatus = $('twin-detail');
  const clipButton = $('twin-cliff-ref');
  const clip = $('twin-cliff-film');
  const video = clip.querySelector('video');
  const params = new URLSearchParams(location.search);
  const satelliteButton = $('twin-satellite');
  const cliffFlight = narrow.matches
    ? { ...CLIFF_TAKEOFF, center: [121.7018, 24.2050] }
    : CLIFF_TAKEOFF;
  const eastShore = [CLIFF, PLACES.get('宜蘭縣'), PLACES.get('花蓮縣'), PLACES.get('臺東縣')];
  let satellite = params.get('place') === 'cliff';
  let cliffTakeoff = false;
  let restorePanel = false;
  let detailed = false;
  let nearCliff = false;
  let landmarks = [];
  const refreshDetailLabel = () => {
    modelStatus.textContent = landmarks[0]?.name ?? (nearCliff ? '清水斷崖' : detailed ? '3D 建物圖層' : '放大看 3D 建物');
  };

  for (const name of PLACES.keys()) $('twin-places').append(new Option(name));
  const layout = new ResizeObserver(() => {
    document.documentElement.style.setProperty('--twin-toolbar-bottom', `${Math.ceil(toolbar.getBoundingClientRect().bottom)}px`);
    document.documentElement.style.setProperty('--twin-flight-height', `${Math.ceil(flightControls.getBoundingClientRect().height)}px`);
    document.documentElement.style.setProperty('--twin-panel-height', `${Math.ceil(panel.getBoundingClientRect().height)}px`);
  });
  layout.observe(toolbar);
  layout.observe(panel);
  layout.observe(flightControls);

  const flight = attachFreeFlight({
    map, button: flyButton, controls: flightControls, status: $('twin-flight-status'),
    allowStart: () => !clip.open && Boolean(map.getStyle()?.layers?.length),
    startOptions: () => {
      if (cliffTakeoff) return cliffFlight;
      const location = map.getCenter().toArray();
      const coast = eastShore.find(place => mapDistanceKm(location, place) < 14);
      // Look farther toward the coast without moving the selected takeoff point.
      if (coast) return { heading: 285, pitch: location[0] > coast[0] ? 82 : undefined };
    },
  });
  const flyingState = new MutationObserver(() => {
    document.body.classList.toggle('twin-flying', flight.active);
    exitFlight.hidden = !flight.active;
    if (tools.contains(document.activeElement)) toolsSummary.focus();
    closeTools();
    if (flight.active) {
      cliffTakeoff = false;
      restorePanel = !panel.classList.contains('collapsed');
      if (restorePanel) $('toggle').click();
    } else if (restorePanel && panel.classList.contains('collapsed')) {
      $('toggle').click();
    }
    view3D.refresh();
    refreshAerialFlight();
  });
  const returnToMap = () => { flight.stop(); toolsSummary.focus(); };
  exitFlight.addEventListener('click', returnToMap);
  $('twin-reset-flight').addEventListener('click', () => flight.reset());
  document.addEventListener('keydown', (event) => {
    if (!flight.active || event.defaultPrevented || event.key !== 'Escape' || clip.open) return;
    returnToMap();
  });
  flyingState.observe(flyButton, { attributes: true, attributeFilter: ['aria-pressed'] });

  const view3D = installTaiwan3D(map, {
    reducedMotion, isFlying: () => flight.active,
    onDetail: (detail) => { detailed = detail; refreshDetailLabel(); },
    onTerrain: () => {
      app.setTerrainView(Boolean(map.getTerrain()));
      refreshSceneSky();
    },
  });
  installBlenderLandmarks(map, (shown) => { landmarks = shown; refreshDetailLabel(); });
  map.on('twin:locate', () => {
    cliffTakeoff = false;
    flight.stop();
    stopSkyPreview();
  });
  map.on('movestart', (event) => { if (event.originalEvent) cliffTakeoff = false; });

  // Leave the live traffic overlay visible when simplifying the aerial view.
  const hiddenDuringFlight = new Set();

  function refreshSceneSky() {
    if (!map.getSource('openmaptiles')) return;
    const starView = map.getPitch() >= 66 &&
      (Boolean(skyPreview) || (app.mapMode === 'night' && Boolean(map.getTerrain() || flight.active)));
    const aerial = flight.active && Boolean(map.getLayer(SATELLITE_ID));
    const key = starView ? 'stars' : aerial ? app.mapMode : '';
    if (key === sceneSkyKey) return;
    sceneSkyKey = key;

    if (key) {
      if (skyBeforeScene === undefined) skyBeforeScene = map.getSky() ?? null;
      // Let the canvas show through the atmosphere while the map still covers the terrain.
      const palette = starView
        ? { ...AERIAL_SKY.night, 'sky-color': 'transparent', 'horizon-color': 'transparent' }
        : AERIAL_SKY[key];
      map.setSky({
        ...palette,
        'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.9, 'atmosphere-blend': 0,
      });
    } else if (skyBeforeScene !== undefined) {
      map.setSky(skyBeforeScene ?? undefined);
      skyBeforeScene = undefined;
    }

    starsCanvas.hidden = !starView;
    if (starView) {
      if (drawStars) drawStars();
      else starsImport ??= import('./terrain-stars.js?v=20261219-true-sky')
        .then(({ createTerrainStars }) => {
          drawStars = createTerrainStars(map, starsCanvas, () => {
            if (!skyPreview) return app.getWeather();
            const { observation, observer, weather } = skyPreview;
            const date = observation.forecast ? observation.date : new Date();
            const sun = observation.forecast ? observation.sun : sunPosition(date, observer.lat, observer.lng);
            return { ...weather, date, sun, observer, skyReady: Boolean(weather) };
          });
          if (!starsCanvas.hidden) drawStars();
        })
        .catch(() => { starsImport = undefined; });
    }
  }

  function stopSkyPreview() {
    if (!skyPreview) return null;
    const { camera, controller, refreshTimer } = skyPreview;
    clearTimeout(refreshTimer);
    controller.abort();
    skyPreview = null;
    watchStars.setAttribute('aria-pressed', 'false');
    nightStatus.hidden = true;
    document.body.classList.remove('twin-night-preview');
    refreshSceneSky();
    drawStars?.();
    return camera;
  }

  function updateStarHeading() {
    if (!skyPreview) return;
    const bearing = (Math.round(map.getBearing()) + 360) % 360;
    const heading = `朝${compass(bearing)} ${bearing}° · ${skyPreview.location}`;
    if (nightHeading.textContent !== heading) nightHeading.textContent = heading;
  }

  async function loadPreviewWeather(preview) {
    try {
      const { forecast, date } = preview.observation;
      nightObservation.textContent = forecast ? `今晚 ${fmtClock(date)} · 天氣預報` : `現在 ${fmtClock(date)} · 目前天氣`;
      const weather = await readSkyForecast(preview.position, preview.observation, preview.controller.signal);
      if (skyPreview !== preview) return;
      preview.weather = weather;
      const clouds = Math.round(Math.max(weather.cloudLow, weather.cloudMid, weather.cloudHigh));
      const conditions = weather.precip >= 5 || weather.cloudLow >= 98 || weather.visibility <= 500
        ? '雲霧或降水遮住星光'
        : weather.precip > 0 || clouds >= 50 || weather.visibility < 8000 ? '星光較暗' : '天氣有利觀星';
      nightWeather.textContent = `各層雲量最高 ${clouds}% · ${conditions}`;
    } catch {
      if (skyPreview !== preview) return;
      preview.weather = null;
      nightWeather.textContent = '天氣資料暫時取不到';
    }
    drawStars?.();
    preview.refreshTimer = setTimeout(() => {
      preview.observation = skyObservation(preview.position);
      loadPreviewWeather(preview);
    }, 10 * 60_000);
  }

  function toggleSkyPreview() {
    closeTools();
    const previous = stopSkyPreview();
    if (previous) {
      map.easeTo({ ...previous, duration: reducedMotion ? 0 : 420 });
      return;
    }
    if (!map.getSource('openmaptiles')) return;

    flight.stop();
    const center = map.getCenter();
    const camera = { center, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), roll: map.getRoll() };
    const offshore = camera.zoom < 9;
    const position = offshore ? [121.703, 24.21] : [center.lng, center.lat];
    const [lng, lat] = position;
    const observation = skyObservation(position, new Date());
    skyPreview = {
      camera, position, observation, observer: { lng, lat }, controller: new AbortController(),
      location: offshore ? '清水斷崖外海' : `${lat.toFixed(2)}°N ${lng.toFixed(2)}°E`,
    };
    nightWeather.textContent = '正在查詢觀測點天氣';
    watchStars.setAttribute('aria-pressed', 'true');
    nightStatus.hidden = false;
    document.body.classList.add('twin-night-preview');

    const elevation = map.queryTerrainElevation(position) ?? 0;
    const horizon = map.calculateCameraOptionsFromCameraLngLatAltRotation(position, elevation + 1550, 39, 85, 0);
    map.easeTo({ ...horizon, duration: reducedMotion ? 0 : 500 });
    refreshSceneSky();
    drawStars?.();
    updateStarHeading();
    loadPreviewWeather(skyPreview);
  }

  watchStars.addEventListener('click', toggleSkyPreview);
  map.on('pitch', refreshSceneSky);
  map.on('rotate', updateStarHeading);
  map.on('moveend', refreshSceneSky);
  map.on('render', () => { if (!starsCanvas.hidden) drawStars?.(); });

  function refreshAerialFlight() {
    if (!map.getSource('openmaptiles')) return;
    const aerialFlight = flight.active && Boolean(map.getLayer(SATELLITE_ID));
    if (aerialFlight) {
      for (const layer of map.getStyle().layers) {
        const sourceLayer = layer['source-layer'];
        const baseOverlay = layer.source === 'openmaptiles' && (
          (layer.type === 'line' && ['transportation', 'waterway'].includes(sourceLayer))
          || (layer.type === 'symbol' && ['poi', 'transportation_name', 'transportation'].includes(sourceLayer))
        );
        if (!baseOverlay || layer.layout?.visibility === 'none') continue;
        hiddenDuringFlight.add(layer.id);
        map.setLayoutProperty(layer.id, 'visibility', 'none');
      }
    } else {
      for (const id of hiddenDuringFlight) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', null);
      }
      hiddenDuringFlight.clear();
    }
    refreshSceneSky();
  }

  function refreshSatellite() {
    if (!map.getSource('openmaptiles')) return;
    if (!satellite) {
      for (const id of [AERIAL_ID, SATELLITE_ID]) {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
      refreshAerialFlight();
      return;
    }
    if (!map.getSource(SATELLITE_ID)) map.addSource(SATELLITE_ID, {
      type: 'raster', tiles: ['https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp'], tileSize: 512, maxzoom: 12,
      attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
    });
    if (!map.getSource(AERIAL_ID)) map.addSource(AERIAL_ID, {
      type: 'raster',
      tiles: ['https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/EPSG:3857/{z}/{y}/{x}'],
      tileSize: 256, minzoom: 12, maxzoom: 17, bounds: TAIWAN.flat(),
      attribution: '<a href="https://maps.nlsc.gov.tw/">© 內政部國土測繪中心</a>',
    });
    // Drape imagery above land and water fills, while keeping buildings and roads visible.
    const before = ['water_name', 'building', 'twin-buildings', 'freeway-line'].find(id => map.getLayer(id));
    if (!map.getLayer(SATELLITE_ID)) map.addLayer({
      id: SATELLITE_ID, type: 'raster', source: SATELLITE_ID,
      paint: { 'raster-brightness-min': ['interpolate', ['linear'], ['zoom'], 12, 0, 15, 0.10] },
    }, before);
    if (!map.getLayer(AERIAL_ID)) map.addLayer({
      id: AERIAL_ID, type: 'raster', source: AERIAL_ID, minzoom: 13,
      paint: { 'raster-opacity': 0.92 },
    }, before);
    refreshAerialFlight();
  }
  satelliteButton.setAttribute('aria-pressed', String(satellite));
  satelliteButton.addEventListener('click', () => {
    satellite = !satellite;
    satelliteButton.setAttribute('aria-pressed', String(satellite));
    refreshSatellite();
  });
  map.on('style.load', () => {
    hiddenDuringFlight.clear();
    sceneSkyKey = '';
    skyBeforeScene = undefined;
    starsCanvas.hidden = true;
    refreshSatellite();
  });

  function overview(bounds = TAIWAN) {
    map.fire('twin:locate');
    const top = Math.ceil(toolbar.getBoundingClientRect().bottom) + 10;
    map.fitBounds(bounds, {
      pitch: 0, bearing: 0, maxZoom: 8, duration: reducedMotion ? 0 : 650,
      padding: narrow.matches
        ? { top, left: 14, right: 14, bottom: Math.ceil(panel.getBoundingClientRect().height) + 12 }
        : { top, left: 90, right: 90, bottom: 30 },
    });
  }

  function goToCliff() {
    map.fire('twin:locate');
    satellite = true;
    satelliteButton.setAttribute('aria-pressed', 'true');
    refreshSatellite();
    input.value = '清水斷崖';
    cliffTakeoff = true;
    map.easeTo({ center: [121.688, 24.2145], zoom: 14.45, pitch: 63, bearing: 24, duration: reducedMotion ? 0 : 950 });
    clipButton.hidden = false;
  }

  function goTo(center, zoom = 16, landmark) {
    map.fire('twin:locate');
    const framing = landmark ? { pitch: 55, bearing: landmark.id === 'taipei-101' ? 18 : 8,
      offset: [0, landmark.id === 'taipei-101' ? 88 : 59] } : { pitch: zoom >= 14 ? 60 : 36 };
    map.easeTo({ center, zoom, ...framing,
      duration: reducedMotion ? 0 : 950 });
  }

  function showCliffReference() {
    const center = map.getCenter();
    const near = map.getZoom() >= 12 && Math.hypot(center.lng - CLIFF[0], center.lat - CLIFF[1]) < 0.075;
    if (near === nearCliff) return;
    nearCliff = near;
    clipButton.hidden = !near;
    refreshDetailLabel();
  }

  function updateMapLocation() {
    const { lng, lat } = map.getCenter().wrap();
    const coords = [lng, lat];
    let label = '地圖中心';
    if (map.getZoom() >= 10) {
      let closest = 5;
      for (const [name, point] of PLACES) {
        const km = mapDistanceKm(coords, point);
        if (km >= closest) continue;
        closest = km;
        label = `${name}附近`;
      }
    }
    const formatted = `${Math.abs(lat).toFixed(3)}°${lat < 0 ? 'S' : 'N'} · ${Math.abs(lng).toFixed(3)}°${lng < 0 ? 'W' : 'E'}`;
    if ($('map-location').textContent !== label) $('map-location').textContent = label;
    if ($('map-coordinates').textContent !== formatted) $('map-coordinates').textContent = formatted;
  }

  $('twin-overview').addEventListener('click', () => {
    toolsSummary.focus();
    closeTools();
    overview();
  });
  $('twin-search').addEventListener('submit', (event) => {
    event.preventDefault();
    const place = locatePlace(input.value);
    if (!place) {
      input.setCustomValidity('請選擇清單中的縣市或地標。');
      input.reportValidity();
      return;
    }
    input.value = place[0];
    toolsSummary.focus();
    closeTools();
    if (place[0] === '清水斷崖') {
      goToCliff();
      return;
    }
    const landmark = LANDMARKS.find(({ name }) => name === place[0]);
    goTo(place[1], landmark ? 15.8 : 16, landmark);
  });
  input.addEventListener('input', () => input.setCustomValidity(''));

  clipButton.addEventListener('click', () => {
    flight.pause(true);
    if (!video.getAttribute('src')) video.src = video.dataset.src;
    clip.showModal();
    closeTools();
    video.currentTime = 0;
    void video.play().catch(() => {});
  });
  clip.addEventListener('close', () => {
    video.pause();
    flight.pause(false);
    toolsSummary.focus();
  });
  map.on('moveend', showCliffReference);
  map.on('moveend', updateMapLocation);
  updateMapLocation();
  $('tilt').addEventListener('click', () => { toolsSummary.focus(); closeTools(); });

  map.once('load', () => {
    flyButton.disabled = false;
    const landmark = LANDMARKS.find(({ id }) => id === params.get('landmark'));
    if (landmark) {
      input.value = landmark.name;
      goTo(landmark.center, 15.8, landmark);
      return;
    }
    if (params.get('place') === 'cliff') {
      goToCliff();
      if (params.get('view') === 'flight') {
        // Slow or missing imagery must not delay the takeoff indefinitely.
        const launch = () => {
          clearTimeout(timer);
          map.off('idle', launch);
          if (cliffTakeoff) flight.start(cliffFlight);
        };
        const timer = setTimeout(launch, 2500);
        map.on('idle', launch);
      }
      return;
    }
    const lon = Number(params.get('lon'));
    const lat = Number(params.get('lat'));
    const hasCenter = Number.isFinite(lon) && lon >= 118.1 && lon <= 122.15 && Number.isFinite(lat) && lat >= 21.8 && lat <= 26.5;
    if (hasCenter) {
      const center = [lon, lat];
      const rawHeading = Number(params.get('heading'));
      const heading = Number.isFinite(rawHeading) ? rawHeading : 0;
      const requestedZoom = Number(params.get('zoom'));
      const zoom = requestedZoom >= 6 && requestedZoom <= 18 ? requestedZoom : 15;
      map.jumpTo({ center, zoom, pitch: zoom >= 14 ? 60 : 36, bearing: heading });
      if (params.get('view') === 'flight') {
        // Let the underlying DEM settle before launching from a deep link; the
        // ordinary keyboard/button entry remains available immediately.
        map.once('idle', () => flight.start({ center, heading }));
      }
    } else {
      overview(MAIN_ISLAND);
    }
  });

  return flight;
}
