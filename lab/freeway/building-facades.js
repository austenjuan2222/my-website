export const FACADE_ZOOM = 15;
const LAST_TEXTURE_ZOOM = 22;
const TEXTURE_SIZE = 32;
const materials = {
  concrete: { wall: '#beb9ad', seam: '#aeaa9f', frame: '#c9c4b9', glass: '#8a9293', reflection: '#a8afae' },
  stone: { wall: '#b49d8c', seam: '#a48d7b', frame: '#c3ae9d', glass: '#838786', reflection: '#a29f98' },
  glass: { wall: '#899ea8', seam: '#758b96', frame: '#9aadb4', glass: '#6d8794', reflection: '#8da8b1' },
};

function spriteName(material, zoom) {
  return `twin-facade-${material}-${zoom}`;
}

function drawMaterial(material) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { wall, seam, frame, glass, reflection } = materials[material];
  const rect = (color, x, y, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  rect(wall, 0, 0, 32, 32);
  rect(seam, 0, 0, 32, 2);
  rect(seam, 0, 0, 2, 32);
  rect(seam, 6, 6, 22, 20);
  rect(frame, 7, 6, 20, 19);
  rect(glass, 9, 8, 16, 13);
  rect(reflection, 9, 8, 16, 4);
  rect(frame, 16, 8, 2, 13);
  rect(frame, 6, 23, 23, 2);
  return ctx.getImageData(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
}

function atZoom(zoom, height, facade) {
  const image = material => ['image', spriteName(material, zoom)];
  return ['step', height,
    ['match', facade, 0, image('stone'), 2, image('stone'), image('concrete')],
    18, ['match', facade, 1, image('stone'), 3, image('glass'), image('concrete')],
    42, image('glass'),
  ];
}

function addFacadePatterns(map, height, facade) {
  const sprites = Object.keys(materials).map(material => [material, drawMaterial(material)]);
  if (sprites.some(([, image]) => !image)) return null;

  const pattern = ['step', ['zoom'], atZoom(FACADE_ZOOM, height, facade)];
  for (let zoom = FACADE_ZOOM; zoom <= LAST_TEXTURE_ZOOM; zoom++) {
    // MapLibre samples these patterns in integer-zoom pixels. A matching display
    // size per zoom keeps a window bay roughly the same size against the geometry.
    const pixelRatio = 2 ** (18 - zoom);
    for (const [material, image] of sprites) {
      const id = spriteName(material, zoom);
      if (!map.hasImage(id)) map.addImage(id, image, { pixelRatio });
    }
    if (zoom > FACADE_ZOOM) pattern.push(zoom, atZoom(zoom, height, facade));
  }

  return pattern;
}

export function installFacadeDetail(map, layer, height, facade) {
  let active = false;
  let pattern;
  return () => {
    const near = map.getZoom() >= FACADE_ZOOM;
    if (near === active) return;
    active = near;
    if (near && pattern === undefined) pattern = addFacadePatterns(map, height, facade);
    // Preserve exactly the same footprints and Blender masking filter at both levels.
    map.setPaintProperty(layer, 'fill-extrusion-pattern', active ? pattern : null);
  };
}
