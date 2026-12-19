import { sunPosition } from './sky-core.js';

const DETAIL_ZOOM = 15;
const BUILDINGS = 'twin-buildings';
const LAYER = 'twin-blender-landmarks';
const SOLID_BUILDINGS = ['!', ['has', 'hide_3d']];
const assets = new Map();

export const LANDMARKS = [
  {
    id: 'taipei-101', name: '臺北 101', center: [121.564810, 25.033668], yaw: -1.5,
    parts: [13394877180, 13394877172, 1986379692, 6151836212, 6151836222, 6151842692, 6151836232],
  },
  {
    id: '85-sky-tower', name: '高雄 85 大樓', center: [120.300159, 22.611617], yaw: 18.4,
    parts: [3447408710, 3447408742, 3450387662, 3450387672],
  },
];

function near(map, landmark) {
  const center = map.getCenter();
  const [lon, lat] = landmark.center;
  return map.getZoom() >= DETAIL_ZOOM && Math.hypot(center.lng - lon, center.lat - lat) < 0.075;
}

function loadModel(landmark) {
  if (!assets.has(landmark.id)) {
    assets.set(landmark.id, Promise.all([
      import('three'),
      import('../lib/three/loaders/GLTFLoader.js'),
    ]).then(async ([THREE, { GLTFLoader }]) => {
      const url = new URL(`./models/${landmark.id}.glb?v=20261217`, import.meta.url);
      const { scene } = await new GLTFLoader().loadAsync(url.href);
      scene.rotation.y = THREE.MathUtils.degToRad(landmark.yaw);
      return { THREE, scene };
    }));
  }
  return assets.get(landmark.id);
}

function makeLayer(THREE, assetsById) {
  const camera = new THREE.Camera();
  const modelMatrix = new THREE.Matrix4();
  const align = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const scale = new THREE.Vector3();
  const scenes = new Map();
  let renderer;

  for (const [landmark, asset] of assetsById) {
    const scene = new THREE.Scene();
    scene.add(asset.clone(true));
    const [lon, lat] = landmark.center;
    const sun = sunPosition(new Date(), lat, lon);
    const alt = THREE.MathUtils.degToRad(Math.max(sun.altitudeDeg, 18));
    const az = THREE.MathUtils.degToRad(sun.azimuthDeg);
    const day = sun.altitudeDeg > -4;
    const key = new THREE.DirectionalLight(day ? 0xfff1db : 0xb7ccff, day ? 2.25 : 1.55);
    key.position.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    scene.add(new THREE.HemisphereLight(0xd7e8ff, 0xa0a49c, day ? 2.0 : 1.6), key);
    scenes.set(landmark, scene);
  }

  return {
    id: LAYER, type: 'custom', renderingMode: '3d',
    get drawable() { return renderer !== undefined; },
    onAdd(map, gl) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl });
        renderer.autoClear = false;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
      } catch (error) {
        console.warn('Blender 地標暫時無法渲染，保留建物圖層。', error);
      }
      this.map = map;
    },
    render(_gl, args) {
      if (!renderer) return;
      const projection = args.defaultProjectionData.mainMatrix;
      for (const [landmark, scene] of scenes) {
        if (!near(this.map, landmark)) continue;
        const elevation = this.map.queryTerrainElevation(landmark.center);
        const point = maplibregl.MercatorCoordinate.fromLngLat(landmark.center, (elevation ?? 0) + 0.4);
        const meter = point.meterInMercatorCoordinateUnits();
        modelMatrix.makeTranslation(point.x, point.y, point.z).scale(scale.set(meter, -meter, meter)).multiply(align);
        camera.projectionMatrix.fromArray(projection).multiply(modelMatrix);
        renderer.resetState();
        renderer.render(scene, camera);
      }
    },
    onRemove() { renderer?.dispose(); renderer = undefined; },
  };
}

export function installBlenderLandmarks(map, onChange = () => {}) {
  const loaded = new Map();
  const requested = new Set();
  let activeKey = '';
  let buildingLayer;
  let layer;

  function refresh() {
    const currentBuildings = map.getLayer(BUILDINGS);
    if (!currentBuildings) return;
    const wanted = LANDMARKS.filter(landmark => near(map, landmark));
    for (const landmark of wanted) {
      if (requested.has(landmark)) continue;
      requested.add(landmark);
      void loadModel(landmark).then(asset => { loaded.set(landmark, asset); refresh(); })
        .catch(error => console.warn(`${landmark.name} 模型載入失敗，保留建物圖層。`, error));
    }
    const available = wanted.filter(landmark => loaded.has(landmark));
    const nextKey = available.map(landmark => landmark.id).join(',');
    const styleChanged = currentBuildings !== buildingLayer;
    if (!styleChanged && nextKey === activeKey) return;

    if (map.getLayer(LAYER)) map.removeLayer(LAYER);
    if (available.length) {
      layer = makeLayer(loaded.get(available[0]).THREE, available.map(landmark => [landmark, loaded.get(landmark).scene]));
      map.addLayer(layer, map.getLayer('freeway-line') ? 'freeway-line' : undefined);
    } else layer = undefined;
    const shown = layer?.drawable ? available : [];
    const ids = shown.flatMap(landmark => landmark.parts);
    const buildingsFilter = ids.length ? ['all', SOLID_BUILDINGS, ['!', ['in', ['id'], ['literal', ids]]]] : SOLID_BUILDINGS;
    map.setFilter(BUILDINGS, buildingsFilter);
    if (map.getLayer('twin-building-roofs')) map.setFilter('twin-building-roofs', buildingsFilter);
    activeKey = nextKey;
    buildingLayer = currentBuildings;
    onChange(shown);
    map.triggerRepaint();
  }

  map.on('style.load', refresh);
  map.on('moveend', refresh);
  refresh();
}
