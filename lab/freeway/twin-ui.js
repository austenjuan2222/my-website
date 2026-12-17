import { attachFreeFlight } from './free-flight.js?v=20261217-twin';
import { installTaiwan3D } from './taiwan-3d.js?v=20261217-color';
import { installBlenderLandmarks, LANDMARKS } from './landmarks.js?v=20261217-blender';

const TAIWAN = [[118.1, 21.86], [122.07, 26.42]];
const CLIFF = [121.6904, 24.2145];
const SATELLITE_ID = 'twin-satellite-imagery';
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
  const narrow = matchMedia('(max-width: 640px)');
  const input = $('twin-place');
  const modelStatus = $('twin-detail');
  const clipButton = $('twin-cliff-ref');
  const clip = $('twin-cliff-film');
  const video = clip.querySelector('video');
  const params = new URLSearchParams(location.search);
  const satelliteButton = $('twin-satellite');
  let satellite = params.get('place') === 'cliff';
  let detailed = false;
  let landmarks = [];
  const refreshDetailLabel = () => {
    modelStatus.textContent = landmarks[0]?.name ?? (detailed ? '3D 建物圖層' : '放大看 3D 建物');
  };

  for (const name of PLACES.keys()) $('twin-places').append(new Option(name));
  if (narrow.matches) {
    panel.classList.add('collapsed');
    $('toggle').textContent = '展開';
    $('toggle').setAttribute('aria-expanded', 'false');
  }
  const layout = new ResizeObserver(() => {
    document.documentElement.style.setProperty('--twin-toolbar-bottom', `${Math.ceil(toolbar.getBoundingClientRect().bottom)}px`);
    document.documentElement.style.setProperty('--twin-panel-height', `${Math.ceil(panel.getBoundingClientRect().height)}px`);
  });
  layout.observe(toolbar);
  layout.observe(panel);

  const flight = attachFreeFlight({
    map, button: $('twin-fly'), controls: $('twin-flight-controls'), status: $('twin-flight-status'),
    allowStart: () => !clip.open && Boolean(map.getStyle()?.layers?.length),
  });
  const flyingState = new MutationObserver(() => {
    document.body.classList.toggle('twin-flying', flight.active);
    if (flight.active && narrow.matches && !panel.classList.contains('collapsed')) $('toggle').click();
    view3D.refresh();
  });
  flyingState.observe($('twin-fly'), { attributes: true, attributeFilter: ['aria-pressed'] });

  const view3D = installTaiwan3D(map, {
    reducedMotion, isFlying: () => flight.active,
    onDetail: (detail) => { detailed = detail; refreshDetailLabel(); },
    onTerrain: () => app.setTerrainView(Boolean(map.getTerrain())),
  });
  installBlenderLandmarks(map, (shown) => { landmarks = shown; refreshDetailLabel(); });
  map.on('twin:locate', () => flight.stop());

  function refreshSatellite() {
    if (!map.getSource('openmaptiles')) return;
    if (!satellite) {
      if (map.getLayer(SATELLITE_ID)) map.removeLayer(SATELLITE_ID);
      if (map.getSource(SATELLITE_ID)) map.removeSource(SATELLITE_ID);
      return;
    }
    if (!map.getSource(SATELLITE_ID)) map.addSource(SATELLITE_ID, {
      type: 'raster', tiles: ['https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp'], tileSize: 512, maxzoom: 12,
      attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
    });
    if (map.getLayer(SATELLITE_ID)) return;
    const firstOverlay = map.getStyle().layers.find(layer => layer.type === 'line' || layer.id === 'building' || layer.id === 'twin-buildings');
    map.addLayer({ id: SATELLITE_ID, type: 'raster', source: SATELLITE_ID }, firstOverlay?.id);
  }
  satelliteButton.setAttribute('aria-pressed', String(satellite));
  satelliteButton.addEventListener('click', () => {
    satellite = !satellite;
    satelliteButton.setAttribute('aria-pressed', String(satellite));
    refreshSatellite();
  });
  map.on('style.load', refreshSatellite);

  function overview() {
    flight.stop();
    const top = Math.ceil(toolbar.getBoundingClientRect().bottom) + 10;
    map.fitBounds(TAIWAN, {
      pitch: 0, bearing: 0, maxZoom: 8, duration: reducedMotion ? 0 : 650,
      padding: narrow.matches
        ? { top, left: 14, right: 42, bottom: Math.ceil(panel.getBoundingClientRect().height) + 12 }
        : { top, left: Math.min(360, Math.floor(innerWidth * 0.32)), right: 72, bottom: 30 },
    });
  }

  function goTo(center, zoom = 16, landmark) {
    flight.stop();
    const framing = landmark ? { pitch: 55, bearing: landmark.id === 'taipei-101' ? 18 : 8,
      offset: [0, landmark.id === 'taipei-101' ? 88 : 59] } : { pitch: zoom >= 14 ? 60 : 36 };
    map.easeTo({ center, zoom, ...framing,
      duration: reducedMotion ? 0 : 950 });
  }

  function showCliffReference() {
    const center = map.getCenter();
    const near = map.getZoom() >= 12 && Math.hypot(center.lng - CLIFF[0], center.lat - CLIFF[1]) < 0.075;
    clipButton.hidden = !near;
  }

  $('twin-overview').addEventListener('click', overview);
  $('twin-search').addEventListener('submit', (event) => {
    event.preventDefault();
    const place = locatePlace(input.value);
    if (!place) {
      input.setCustomValidity('請選擇清單中的縣市或地標。');
      input.reportValidity();
      return;
    }
    input.value = place[0];
    const landmark = LANDMARKS.find(({ name }) => name === place[0]);
    goTo(place[1], place[0] === '清水斷崖' ? 15 : landmark ? 15.8 : 16, landmark);
  });
  input.addEventListener('input', () => input.setCustomValidity(''));

  clipButton.addEventListener('click', () => {
    flight.pause(true);
    if (!video.getAttribute('src')) video.src = video.dataset.src;
    clip.showModal();
    video.currentTime = 0;
    void video.play().catch(() => {});
  });
  clip.addEventListener('close', () => {
    video.pause();
    flight.pause(false);
  });
  map.on('moveend', showCliffReference);

  map.once('load', () => {
    const landmark = LANDMARKS.find(({ id }) => id === params.get('landmark'));
    if (landmark) {
      input.value = landmark.name;
      goTo(landmark.center, 15.8, landmark);
      return;
    }
    const cliff = params.get('place') === 'cliff';
    const lon = Number(params.get('lon'));
    const lat = Number(params.get('lat'));
    const hasCenter = Number.isFinite(lon) && lon >= 118.1 && lon <= 122.15 && Number.isFinite(lat) && lat >= 21.8 && lat <= 26.5;
    if (cliff || hasCenter) {
      const center = cliff ? CLIFF : [lon, lat];
      const rawHeading = Number(params.get('heading'));
      const heading = cliff ? 48 : Number.isFinite(rawHeading) ? rawHeading : 0;
      const requestedZoom = Number(params.get('zoom'));
      const zoom = !cliff && requestedZoom >= 6 && requestedZoom <= 18 ? requestedZoom : 15;
      map.jumpTo({ center, zoom, pitch: zoom >= 14 ? 60 : 36, bearing: heading });
      if (cliff) { input.value = '清水斷崖'; clipButton.hidden = false; }
      if (params.get('view') === 'flight') {
        // Let the underlying DEM settle before launching from a deep link; the
        // ordinary keyboard/button entry remains available immediately.
        map.once('idle', () => flight.start({ center, heading, ...(cliff ? { altitude: 112 } : {}) }));
      }
    } else {
      overview();
    }
  });

  return flight;
}
