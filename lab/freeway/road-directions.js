const northSouth = ['N', 'S'];
const eastWest = ['E', 'W'];
const directionOrder = new Map([
  ['N', northSouth], ['S', northSouth],
  ['E', eastWest], ['W', eastWest],
]);

const normalize = (value) => (value ?? '').normalize('NFKC').replace(/\s/g, '');

function roadEndpoints(section) {
  const road = normalize(section.road);
  const name = normalize(section.name);
  const prefix = `${road}(`;
  if (!road || !name.startsWith(prefix) || !name.endsWith(')')) return null;
  const stops = name.slice(prefix.length, -1).split('到');
  if (stops.length !== 2 || !stops[0] || !stops[1] || stops[0] === stops[1]) return null;
  return [road, ...stops];
}

const sectionKey = (road, direction, from, to) => JSON.stringify([road, direction, from, to]);

/** Index both directions of the same official interchange-to-interchange section. */
export function createRoadDirectionIndex(sections) {
  const namedSections = new Map();
  const endpointsById = new Map();

  for (const section of sections) {
    if (!directionOrder.has(section.dir)) continue;
    const endpoints = roadEndpoints(section);
    if (!endpoints) continue;
    const [road, from, to] = endpoints;
    const key = sectionKey(road, section.dir, from, to);
    endpointsById.set(section.id, endpoints);
    namedSections.set(key, namedSections.has(key) ? null : section);
  }

  const index = new Map();
  for (const section of sections) {
    const direction = section.dir;
    const order = directionOrder.get(direction);
    if (!order) {
      index.set(section.id, [{ direction, section }]);
      continue;
    }

    let opposite = null;
    const endpoints = endpointsById.get(section.id);
    if (endpoints) {
      const [road, from, to] = endpoints;
      const reverse = direction === order[0] ? order[1] : order[0];
      // Similar road shapes can belong to ramps or neighboring sections.
      // Only pair unique records with explicitly reversed endpoints.
      if (namedSections.get(sectionKey(road, direction, from, to)) === section) {
        opposite = namedSections.get(sectionKey(road, reverse, to, from)) ?? null;
      }
    }
    index.set(section.id, order.map((dir) => ({ direction: dir, section: dir === direction ? section : opposite })));
  }
  return index;
}
