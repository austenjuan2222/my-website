// 國道數位孿生：頁面層（MapLibre 地圖、資料、面板、2D 降級）。
// 純函式（speedColor / summarize / fmtDataTime / fmtClock）可在 node 測試；DOM 與 maplibre 只在 createApp 內使用。
import { speedFor } from './data-core.js';
import { buildNetwork } from './sim-core.js';
import { createRoadDirectionIndex } from './road-directions.js?v=20261218-road-directions';
import { createRoadVehicles } from './road-vehicles.js?v=20261218-road-directions';
import { sunPosition, sunsetTime, glowIndex, weatherFactor } from './sky-core.js';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
export const STYLE_URL_DAY = 'https://tiles.openfreemap.org/styles/bright';

/** 依太陽高度決定地圖要用白天（亮色）或夜晚（暗色）底圖；民用曙暮光 −4° 為界。 */
export function mapModeFor(sunAltitudeDeg) {
  return sunAltitudeDeg > -4 ? 'day' : 'night';
}

/** 路段顏色：白天底圖較亮，改用深一點的綠黃紅，對比才夠。 */
export function lineColors(mode) {
  return mode === 'day' ? ['#e5394f', '#d99a00', '#12a463'] : ['#ff7a90', '#ffd36b', '#5df0a8'];
}

/** 抓取失敗的原因（給面板顯示，方便判斷是被擋還是伺服器錯誤）。 */
export function failReason(err) {
  const m = /HTTP (\d+)/.exec(String(err?.message || ''));
  if (m) return `伺服器回 ${m[1]}`;
  if (err?.name === 'AbortError') return '逾時';
  return '連線被擋或網路中斷';
}
const TAIWAN = { center: [120.95, 23.75], zoom: 6.6 };
const ROAD_HIGHLIGHT = 'freeway-selected';
const ROAD_WIDTH = ['interpolate', ['linear'], ['zoom'], 5, 2.5, 9, 4.5, 13, 7];
const DIRECTIONS = { N: '北向', S: '南向', E: '東向', W: '西向' };

/** 速度（km/h）→ 顏色：≥80 綠、40–80 黃、<40 紅。 */
export function speedColor(kmh) {
  return kmh >= 80 ? '#5df0a8' : kmh >= 40 ? '#ffd36b' : '#ff7a90';
}

/** 全網摘要：平均車速、壅塞（<40km/h）段數、最慢前 n 段。 */
export function summarize(sections, live, n = 5) {
  const rows = sections.map((s) => ({ s, v: speedFor(s, live) }));
  if (!rows.length) return { avg: 0, congested: 0, top: [] };
  let sum = 0, w = 0, congested = 0;
  for (const r of rows) {
    const wt = s_len(r.s);
    sum += r.v * wt; w += wt;
    if (r.v < 40) congested++;
  }
  const top = rows.filter((r) => r.v < 40).sort((a, b) => a.v - b.v).slice(0, n)
    .map((r) => ({ id: r.s.id, name: r.s.name, speed: Math.round(r.v), section: r.s }));
  return { avg: w ? sum / w : 0, congested, top };
}
function s_len(s) { return s.len > 0 ? s.len : 1; }

/** '2026-12-12T22:04:00+08:00' → '22:04'（直接取字串，不受瀏覽器時區影響）。 */
export function fmtDataTime(t) {
  const m = /T(\d{2}:\d{2})/.exec(t || '');
  return m ? m[1] : '--:--';
}

/** Date → 台灣時間 HH:MM。 */
export function fmtClock(d) {
  if (!d) return '--:--';
  return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

const COMPASS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
export function compass(az) { return COMPASS[Math.round(((az % 360) + 360) % 360 / 45) % 8]; }

export function mapDistanceKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 即時路況網址：加上每 30 秒換一次的參數，避免瀏覽器或中間快取一直回同一份舊資料。 */
export function liveUrl(ep, nowMs = Date.now()) {
  return `${String(ep).replace(/\/$/, '')}/live?t=${Math.floor(nowMs / 30000)}`;
}

export function nearestRoadPoint(point, sections, project) {
  let nearest = null;
  let best = Infinity;
  for (const section of sections) {
    let a = project(section.path[0]);
    for (let i = 1; i < section.path.length; i++) {
      const b = project(section.path[i]);
      const dx = b.x - a.x, dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      const t = length2 ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2)) : 0;
      const distance = (point.x - a.x - t * dx) ** 2 + (point.y - a.y - t * dy) ** 2;
      if (distance < best) {
        best = distance;
        const start = section.path[i - 1], end = section.path[i];
        nearest = { section, point: start.map((value, axis) => value + t * (end[axis] - value)) };
      }
      a = b;
    }
  }
  return nearest;
}

async function fetchJson(url, timeoutMs, noStore = false) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, noStore ? { signal: ctl.signal, cache: 'no-store' } : { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

export function createApp({ mapEl, overlayCanvas }) {
  const $ = (id) => document.getElementById(id);
  const app = { live: null, liveKind: '', sections: [], net: null, weather: defaultWeather() };

  function defaultWeather() {
    return { precip: 0, visibility: 24000, cloudLow: 0, cloudMid: 0, cloudHigh: 0, pm25: 0, ok: false };
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sunNow = () => { const c = TAIWAN.center; return sunPosition(new Date(), c[1], c[0]).altitudeDeg; };
  app.mapMode = mapModeFor(sunNow());
  app.lineOpacity = 0.92;
  app.terrainView = false;
  const map = new maplibregl.Map({
    container: mapEl, style: app.mapMode === 'day' ? STYLE_URL_DAY : STYLE_URL, center: TAIWAN.center,
    zoom: innerWidth < 640 ? 6 : TAIWAN.zoom, maxPitch: 85, attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  app.map = map;

  const mapLoaded = new Promise((res) => map.once('load', res));
  let roadSelection = null;
  let roadDirections = new Map();
  let trafficSegments = new Map();
  const vehicles = createRoadVehicles(map, reduced);
  const selectedRoadFilter = () => ['in', ['get', 'id'], ['literal',
    roadSelection?.directions.map(({ section }) => section?.id).filter(Boolean) ?? [],
  ]];

  function geojson() {
    return {
      type: 'FeatureCollection',
      features: app.sections.map((s) => ({
        type: 'Feature', properties: { id: s.id, speed: speedFor(s, app.live) },
        geometry: { type: 'LineString', coordinates: s.path },
      })),
    };
  }

  function ensureLayer() {
    if (map.getSource('freeway')) { map.getSource('freeway').setData(geojson()); return; }
    map.addSource('freeway', { type: 'geojson', data: geojson() });
    map.addLayer({
      id: ROAD_HIGHLIGHT, type: 'line', source: 'freeway', filter: selectedRoadFilter(),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 7, 9, 9, 13, 12],
        'line-color': app.mapMode === 'day' ? '#10244c' : '#eef4ff',
      },
    });
    map.addLayer({
      id: 'freeway-line', type: 'line', source: 'freeway',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ROAD_WIDTH,
        'line-color': ['step', ['get', 'speed'], lineColors(app.mapMode)[0], 40, lineColors(app.mapMode)[1], 80, lineColors(app.mapMode)[2]],
        'line-opacity': app.terrainView ? 0.92 : app.lineOpacity,
      },
    });
  }

  function renderTraffic() {
    const sum = summarize(app.sections, app.live);
    const kind = app.liveKind === 'live' ? '即時' : '快照';
    const snapshotDate = app.liveKind === 'snapshot' && app.live?.t ? `${app.live.t.slice(0, 10)} ` : '';
    $('data-time').textContent = app.live ? `${snapshotDate}${fmtDataTime(app.live.t)}（${kind}）` : '無資料';
    const chk = $('data-check');
    if (chk) {
      chk.textContent = app.liveKind !== 'live' ? `即時路況暫時連不上（${app.liveError || '未設定'}），顯示快照資料，15 秒後重試`
        : app.liveFailed ? `${fmtClock(app.liveCheckedAt)} 更新失敗（${app.liveError}），先沿用上一筆資料`
        : `每分鐘自動更新，上次檢查 ${fmtClock(app.liveCheckedAt)}`;
    }
    $('avg-speed').textContent = app.sections.length ? `${Math.round(sum.avg)} km/h` : '—';
    $('cong-count').textContent = `${sum.congested} / ${app.sections.length} 段`;
    const ul = $('top-list');
    ul.textContent = '';
    if (!sum.top.length) {
      const li = document.createElement('li');
      li.className = 'note'; li.textContent = '目前沒有低於 40 km/h 的路段';
      ul.append(li);
    }
    for (const t of sum.top) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      const n = document.createElement('span'); n.textContent = t.name;
      const sp = document.createElement('span'); sp.className = 'sp'; sp.textContent = `${t.speed} km/h`;
      b.append(n, sp);
      b.addEventListener('click', () => {
        flyTo(t.section);
        const middle = t.section.path[Math.floor(t.section.path.length / 2)];
        selectRoad(t.section, middle);
        $('road-title').focus();
      });
      li.append(b); ul.append(li);
    }
    if (map.isStyleLoaded() || map.getSource('freeway')) ensureLayer();
    renderRoadTraffic();
  }

  function renderRoadTraffic() {
    if (!roadSelection) return;
    const animated = [];
    let hasMeasurement = false;
    for (let i = 0; i < 2; i++) {
      const row = roadSelection.directions[i];
      $(`road-direction-${i}`).hidden = !row;
      if (!row) continue;
      $(`road-heading-${i}`).textContent = DIRECTIONS[row.direction] || '路段車速';
      const observed = row.section && app.live?.s?.[row.section.id]?.[0];
      const measured = Number.isFinite(observed) && observed > 0;
      $(`road-speed-${i}`).textContent = measured ? `${Math.round(observed)} km/h` : '無車速資料';
      if (!measured) continue;
      hasMeasurement = true;
      const segment = trafficSegments.get(row.section.id);
      if (segment) animated.push({ segment, speed: observed, tone: i });
    }
    const time = app.liveKind === 'snapshot' ? `${app.live.t?.slice(0, 10) || ''} ` : '';
    const kind = app.liveKind === 'snapshot' ? '快照' : app.liveFailed ? '上次即時資料' : '即時';
    $('road-traffic-time').textContent = hasMeasurement ? `${time}${fmtDataTime(app.live.t)}（${kind}）` : '';
    $('road-sim-note').hidden = !animated.length;
    vehicles.setRoads(animated);
  }

  function selectRoad(section, point) {
    const [lng, lat] = point;
    const directions = roadDirections.get(section.id) ?? [{ direction: section.dir, section }];
    const selection = { point, directions };
    roadSelection = selection;
    $('road-title').textContent = (section.name || section.road).replace('到', ' ↔ ');
    $('road-location').textContent = `${lat.toFixed(3)}°N · ${lng.toFixed(3)}°E`;
    $('road-weather').textContent = '載入中…';
    $('road-visibility').textContent = '';
    $('panel').classList.add('road-selected');
    $('road-selection').hidden = false;
    if (map.getLayer(ROAD_HIGHLIGHT)) map.setFilter(ROAD_HIGHLIGHT, selectedRoadFilter());
    renderRoadTraffic();
    refreshRoadWeather(selection);
  }

  async function refreshRoadWeather(selection) {
    const result = await forecastAt(selection.point, 'temperature_2m,weather_code,visibility').catch(() => null);
    if (roadSelection !== selection) return;
    const current = result?.current;
    const summary = current ? weatherSummary(current.weather_code, current.temperature_2m) : '';
    $('road-weather').textContent = summary || '暫無天氣資料';
    const visibility = Number.isFinite(current?.visibility) ? `能見度 ${(current.visibility / 1000).toFixed(1)} km` : '';
    const time = current?.time ? fmtDataTime(current.time) : '';
    $('road-visibility').textContent = [visibility, time].filter(Boolean).join(' · ');
  }

  function clearRoad() {
    if (!roadSelection) return;
    roadSelection = null;
    vehicles.setRoads([]);
    $('road-selection').hidden = true;
    $('panel').classList.remove('road-selected');
    if (map.getLayer(ROAD_HIGHLIGHT)) map.setFilter(ROAD_HIGHLIGHT, selectedRoadFilter());
  }

  function onRoadClick({ point, originalEvent }) {
    if (!map.getLayer('freeway-line')) return;
    const radius = originalEvent?.pointerType === 'touch' || innerWidth <= 640 ? 15 : 9;
    const { x, y } = point;
    const hits = map.queryRenderedFeatures([[x - radius, y - radius], [x + radius, y + radius]], { layers: ['freeway-line'] });
    const candidates = new Set(hits.map(({ properties }) => app.secById.get(properties.id)).filter(Boolean));
    const nearest = nearestRoadPoint(point, candidates, (lngLat) => map.project(lngLat));
    if (!nearest) {
      clearRoad();
      return;
    }
    selectRoad(nearest.section, nearest.point);
    if (map.getZoom() < 13.25) {
      map.easeTo({ center: nearest.point, zoom: 13.25, duration: reduced ? 0 : 500 });
    }
  }

  function flyTo(section) {
    map.fire('twin:locate');
    const b = new maplibregl.LngLatBounds();
    for (const p of section.path) b.extend(p);
    map.fitBounds(b, { padding: 120, maxZoom: 13, duration: reduced ? 0 : 1200 });
  }

  async function loadSections() {
    const j = await fetchJson('data/freeway/sections.json', 15000);
    app.sections = (j.sections || []).filter((s) => s.path && s.path.length >= 2);
    app.net = buildNetwork(app.sections);
    app.secById = new Map(app.sections.map((s) => [s.id, s]));
    roadDirections = createRoadDirectionIndex(app.sections);
    trafficSegments = new Map(app.net.segs.map(segment => [segment.id, segment]));
  }

  async function loadLive() {
    const ep = window.FREEWAY_LIVE_ENDPOINT;
    if (ep) {
      try {
        app.live = await fetchJson(liveUrl(ep), 8000, true);
        app.liveKind = 'live';
        app.liveCheckedAt = new Date();
        app.liveFailed = false;
        return;
      } catch (e) {
        app.liveError = failReason(e);
        // 已經有即時資料時，單次失敗就沿用它，不要退回舊快照（否則時間會卡在快照那一刻）
        if (app.liveKind === 'live' && app.live) { app.liveFailed = true; app.liveCheckedAt = new Date(); return; }
      }
    }
    try {
      app.live = await fetchJson('data/freeway/live-snapshot.json', 8000);
      app.liveKind = 'snapshot';
    } catch { app.live = null; app.liveKind = ''; }
  }

  function weatherLabel(code) {
    if (code === 0 || code === 1) return '晴朗';
    if (code === 2) return '多雲';
    if (code === 3) return '陰天';
    if (code === 45 || code === 48) return '有霧';
    if (code >= 51 && code <= 57) return '毛毛雨';
    if (code >= 61 && code <= 67) return '下雨';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '下雪';
    if (code >= 80 && code <= 82) return '陣雨';
    if (code >= 95 && code <= 99) return '雷雨';
    return '';
  }

  function weatherSummary(code, temperature) {
    return [weatherLabel(code), Number.isFinite(temperature) ? `${Math.round(temperature)}°C` : ''].filter(Boolean).join(' ');
  }

  function forecastAt([lng, lat], fields) {
    return fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=${fields}&timezone=Asia%2FTaipei`, 8000);
  }

  // ---- 天氣 ----
  let wxCenter = null, wxRequest = 0;
  async function loadWeather(force) {
    const c = map.getCenter();
    const here = [c.lng, c.lat];
    if (!force && wxCenter && mapDistanceKm(wxCenter, here) < 20) return;
    wxCenter = here;
    const request = ++wxRequest;
    const lat = c.lat.toFixed(3), lon = c.lng.toFixed(3);
    const w = defaultWeather();
    $('wx-summary').textContent = '更新中…';
    const [forecast, air] = await Promise.allSettled([
      forecastAt(here, 'temperature_2m,precipitation,visibility,cloud_cover_low,cloud_cover_mid,cloud_cover_high,weather_code'),
      fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5&timezone=Asia%2FTaipei`, 8000),
    ]);
    if (request !== wxRequest) return;
    const cur = forecast.status === 'fulfilled' ? forecast.value.current : null;
    if (cur && [cur.temperature_2m, cur.weather_code, cur.precipitation, cur.visibility].some(Number.isFinite)) {
      w.temperature = cur.temperature_2m;
      w.code = cur.weather_code;
      w.precip = cur.precipitation ?? 0;
      w.visibility = cur.visibility ?? 24000;
      w.cloudLow = cur.cloud_cover_low ?? 0;
      w.cloudMid = cur.cloud_cover_mid ?? 0;
      w.cloudHigh = cur.cloud_cover_high ?? 0;
      w.skyReady = [cur.cloud_cover_low, cur.cloud_cover_mid, cur.cloud_cover_high, cur.visibility, cur.precipitation]
        .every(Number.isFinite);
      w.ok = true;
    }
    const pm = air.status === 'fulfilled' ? air.value.current?.pm2_5 : null;
    if (Number.isFinite(pm)) {
      w.pm25 = pm;
      w.airOk = true;
    }
    app.weather = w;
    renderWeather();
    if (!$('terrain-stars').hidden) map.triggerRepaint?.();
  }

  function getWeather() {
    const c = map.getCenter();
    const w = app.weather;
    const date = new Date();
    return {
      precip: w.precip, visibility: w.visibility, cloudLow: w.cloudLow, cloudMid: w.cloudMid, cloudHigh: w.cloudHigh,
      skyReady: w.skyReady === true,
      pm25: w.pm25, date, sun: sunPosition(date, c.lat, c.lng),
    };
  }

  function renderWeather() {
    const w = app.weather, c = map.getCenter();
    const summary = weatherSummary(w.code, w.temperature);
    $('wx-summary').textContent = w.ok ? summary || `降雨 ${w.precip} mm/h` : '暫無天氣資料';
    $('w-precip').textContent = w.ok ? `${w.precip} mm/h` : '—';
    $('w-vis').textContent = w.ok ? `${(w.visibility / 1000).toFixed(1)} km` : '—';
    $('w-pm25').textContent = w.airOk ? `${Math.round(w.pm25)} µg/m³` : '—';
    $('wx-status').textContent = w.ok ? '' : '天氣資料暫時取不到';
    const g = glowIndex(w);
    const now = new Date();
    const set = sunsetTime(now, c.lat, c.lng);
    $('glow-score').textContent = w.ok ? String(g.score) : '—';
    $('glow-label').textContent = w.ok ? g.label : '';
    if (set) {
      const az = sunPosition(set, c.lat, c.lng).azimuthDeg;
      $('sunset').textContent = `${fmtClock(set)}，方位${compass(az)}（${Math.round(az)}°）`;
    } else $('sunset').textContent = '—';
    const f = weatherFactor(w);
    $('wx-effect').textContent = f.speedMul < 1 ? `天氣影響：模擬車速 ×${f.speedMul}、車距 ×${f.gapMul}` : '天氣對車流無明顯影響';
    document.querySelector('.fallback-sky')?.style.setProperty('background',
      sunPosition(now, c.lat, c.lng).altitudeDeg > 0 ? 'linear-gradient(rgba(140,190,240,.55),rgba(140,190,240,0))' : 'linear-gradient(#0b1230,rgba(11,18,48,0))');
  }

  function getTargetSpeeds() {
    const f = weatherFactor(app.weather);
    const segs = app.net ? app.net.segs : [];
    const out = new Float32Array(segs.length);
    for (let i = 0; i < segs.length; i++) {
      const s = app.secById.get(segs[i].id);
      out[i] = (s ? speedFor(s, app.live) : (segs[i].limit || 90) * 0.9) / 3.6 * f.speedMul;
    }
    return out;
  }

  async function detectGpu() {
    try {
      if (!navigator.gpu) return null;
      const adapter = await navigator.gpu.requestAdapter();
      return adapter ? await adapter.requestDevice() : null;
    } catch { return null; }
  }

  async function startGpu(detail) {
    const device = await detectGpu();
    if (!device) return false;
    let sim, sky;
    try { sim = await import('./gpu-sim.js?v=20261217-twin'); } catch { /* 尚未提供，維持路況線 */ }
    try { sky = await import('./gpu-sky.js?v=20261217-twin'); } catch { /* 同上 */ }
    let started = false;
    try {
      if (sky?.startGpuSky) {
        await sky.startGpuSky({ device, canvas: $('sky-canvas'), map, getWeather, isActive: () => !app.terrainView });
        document.querySelector('.fallback-sky')?.classList.add('hidden');
        started = true;
      }
      if (sim?.startGpuSim) {
        await sim.startGpuSim({ device, canvas: overlayCanvas, map, net: detail.net, getTargetSpeeds, getWeather,
          isActive: () => !app.terrainView });
        started = true;
        app.lineOpacity = 0.3;
      }
    } catch (e) { console.warn('GPU 模組啟動失敗，維持 2D', e); started = false; }
    if (map.getLayer('freeway-line')) map.setPaintProperty('freeway-line', 'line-opacity', app.terrainView ? 0.92 : app.lineOpacity);
    return started;
  }

  $('tilt').addEventListener('click', () => {
    map.fire('twin:locate');
    map.easeTo({ pitch: map.getPitch() > 20 ? 0 : 78, duration: reduced ? 0 : 900 });
  });
  $('toggle').addEventListener('click', () => {
    const p = $('panel'); const c = p.classList.toggle('collapsed');
    $('toggle').textContent = c ? '詳細' : '收合';
    $('toggle').setAttribute('aria-expanded', String(!c));
  });

  function closeRoadAndFocusMap() {
    clearRoad();
    map.getCanvas().focus();
  }

  $('road-close').addEventListener('click', closeRoadAndFocusMap);
  $('road-selection').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeRoadAndFocusMap();
  });
  map.on('click', onRoadClick);
  map.on('twin:locate', clearRoad);
  if (typeof map.getCanvas === 'function') {
    map.on('mouseenter', 'freeway-line', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'freeway-line', () => { map.getCanvas().style.cursor = ''; });
  }

  let refreshTimer = null, weatherTimer = null;
  // 白天／夜晚自動切換底圖（換底圖後 style.load 會把路段圖層加回來）
  function syncMapMode() {
    const mode = mapModeFor(sunNow());
    if (mode === app.mapMode || !map.setStyle) return;
    app.mapMode = mode;
    // Release the active DEM before MapLibre tears down its style and projection.
    if (map.getTerrain()) map.setTerrain(null);
    map.setStyle(mode === 'day' ? STYLE_URL_DAY : STYLE_URL, { diff: false });
  }
  const onVisible = async () => { if (!document.hidden) { await loadLive(); renderTraffic(); } };
  const ready = (async () => {
    await Promise.all([loadSections().catch(() => { app.sections = []; app.net = buildNetwork([]); app.secById = new Map(); }), mapLoaded]);
    await loadLive();
    ensureLayer();
    renderTraffic();
    renderWeather();
    loadWeather(true);
    map.on('moveend', () => loadWeather(false));
    weatherTimer = setInterval(() => {
      loadWeather(true);
      if (roadSelection) refreshRoadWeather(roadSelection);
    }, 10 * 60 * 1000);
    // 每分鐘更新；還沒拿到即時資料時改成 15 秒重試一次
    const tick = async () => {
      await loadLive(); renderTraffic(); syncMapMode();
      refreshTimer = setTimeout(tick, app.liveKind === 'live' && !app.liveFailed ? 60000 : 15000);
    };
    refreshTimer = setTimeout(tick, app.liveKind === 'live' ? 60000 : 15000);
    map.on?.('style.load', () => {
      ensureLayer();
      vehicles.restore();
    });
    // 分頁在背景時瀏覽器會延後計時器；切回來時立刻更新一次
    document.addEventListener?.('visibilitychange', onVisible);
    const detail = { map, net: app.net, getTargetSpeeds, getWeather };
    window.dispatchEvent(new CustomEvent('freeway:ready', { detail }));
    await startGpu(detail);
    return detail;
  })();

  app.ready = ready;
  app.getWeather = getWeather;
  app.setTerrainView = (active) => {
    if (app.terrainView === active) return;
    app.terrainView = active;
    document.body.classList.toggle('twin-terrain', active);
    if (map.getLayer('freeway-line')) map.setPaintProperty('freeway-line', 'line-opacity', active ? 0.92 : app.lineOpacity);
    $('sim-stats').textContent = '路況線';
  };
  app.stop = () => { clearTimeout(refreshTimer); clearInterval(weatherTimer); document.removeEventListener?.('visibilitychange', onVisible); clearRoad(); wxRequest++; };
  return app;
}
