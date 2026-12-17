import { positionAt } from './sim-core.js';

const LAYER = 'freeway-selected-vehicles';
const ICONS = ['freeway-car-cyan', 'freeway-car-amber'];
const COLORS = ['#6de3fe', '#ffd281'];
const EMPTY = { type: 'FeatureCollection', features: [] };

function carImage(color) {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 40;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  ctx.beginPath();
  ctx.roundRect(2, 1, 8, 18, 3);
  ctx.fillStyle = '#102034';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#08101c';
  ctx.stroke();
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(3, 3, 6, 14, 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#18354f';
  ctx.fillRect(4, 6, 4, 3);
  ctx.fillRect(4, 13, 4, 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(3, 3, 2, 2);
  ctx.fillRect(7, 3, 2, 2);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function vehicleFeature(lane, distance) {
  const [x, y] = positionAt(lane.segment, distance);
  const [ax, ay] = positionAt(lane.segment, distance - 12);
  const [bx, by] = positionAt(lane.segment, distance + 12);
  const heading = Math.atan2(bx - ax, ay - by) * 180 / Math.PI;
  return {
    type: 'Feature',
    properties: { icon: ICONS[lane.tone], heading, section: lane.segment.id },
    geometry: {
      type: 'Point',
      coordinates: [x * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI],
    },
  };
}

export function createRoadVehicles(map, reducedMotion) {
  let lanes = [];
  let frame = 0;
  let lastFrame = null;
  let images;

  function render() {
    const source = map.getSource(LAYER);
    if (!source) return;
    const features = [];
    for (const lane of lanes) {
      const length = lane.segment.lengthM;
      const count = Math.max(2, Math.min(28, Math.ceil(length / 480)));
      for (let i = 0; i < count; i++) {
        const distance = (lane.offset + i * length / count) % length;
        features.push(vehicleFeature(lane, distance));
      }
    }
    source.setData({ type: 'FeatureCollection', features });
  }

  function install() {
    if (!lanes.length || map.getLayer(LAYER) || !map.getLayer('freeway-line')) return;
    images ??= COLORS.map(carImage);
    ICONS.forEach((id, i) => {
      if (!map.hasImage(id)) map.addImage(id, images[i], { pixelRatio: 2 });
    });
    map.addSource(LAYER, { type: 'geojson', data: EMPTY });
    map.addLayer({
      id: LAYER, type: 'symbol', source: LAYER, minzoom: 11,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  function animate(time) {
    frame = requestAnimationFrame(animate);
    lastFrame ??= time;
    if (time - lastFrame < 50) return;
    const delta = Math.min((time - lastFrame) / 1000, 0.12);
    lastFrame = time;
    if (!map.getSource(LAYER) || map.getZoom() < 11 || document.hidden) return;
    for (const lane of lanes) lane.offset = (lane.offset + lane.speed / 3.6 * delta) % lane.segment.lengthM;
    render();
  }

  function setRoads(roads) {
    lanes = roads.map(({ segment, speed, tone }) => ({
      segment, speed, tone,
      offset: lanes.find(lane => lane.segment === segment)?.offset ?? (tone === 0 ? 0 : segment.lengthM * 0.18),
    }));
    if (!lanes.length) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = null;
    }
    install();
    render();
    if (lanes.length && !reducedMotion && !frame) frame = requestAnimationFrame(animate);
  }

  return { setRoads, restore() { install(); render(); } };
}
