export const FLIGHT_KEYS = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'climb', ArrowUp: 'climb', KeyS: 'descend', ArrowDown: 'descend',
  KeyE: 'faster', KeyQ: 'slower',
};

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const TAU = Math.PI * 2;

export function flightConfig(bounds, island) {
  const padding = island ? 200 : 80;
  return {
    x0: bounds.x0 + padding, x1: bounds.x1 - padding,
    z0: bounds.z0 + padding, z1: bounds.z1 - padding,
    clearance: island ? 260 : 110,
    probe: island ? 210 : 55,
    ceiling: island ? 8500 : 5200,
    cruise: island ? 175 : 65,
    speedLimit: island ? 460 : 195,
    throttle: island ? 140 : 75,
    verticalRate: island ? 145 : 82,
  };
}

function floorAt(x, z, config, sampleHeight) {
  const r = config.probe;
  return config.clearance + Math.max(0,
    sampleHeight(x, z) ?? 0,
    sampleHeight(x + r, z) ?? 0, sampleHeight(x - r, z) ?? 0,
    sampleHeight(x, z + r) ?? 0, sampleHeight(x, z - r) ?? 0,
  );
}

export function beginFlight(position, heading, config, sampleHeight) {
  const x = clamp(position.x, config.x0, config.x1);
  const z = clamp(position.z, config.z0, config.z1);
  return {
    x, z, y: clamp(position.y, floorAt(x, z, config, sampleHeight), config.ceiling),
    heading, speed: config.cruise, bank: 0, pitch: 0, blocked: false,
  };
}

export function stepFlight(flight, held, dt, config, sampleHeight) {
  if (dt <= 0) return;
  const turn = Number(held.has('right')) - Number(held.has('left'));
  const climb = Number(held.has('climb')) - Number(held.has('descend'));
  const throttle = Number(held.has('faster')) - Number(held.has('slower'));
  flight.heading = (flight.heading + turn * 0.87 * dt + TAU) % TAU;
  flight.speed = clamp(flight.speed + throttle * config.throttle * dt, 25, config.speedLimit);
  const x = flight.x + Math.sin(flight.heading) * flight.speed * dt;
  const z = flight.z - Math.cos(flight.heading) * flight.speed * dt;
  flight.x = clamp(x, config.x0, config.x1);
  flight.z = clamp(z, config.z0, config.z1);
  flight.blocked = x !== flight.x || z !== flight.z;
  flight.y = clamp(flight.y + climb * config.verticalRate * dt,
    floorAt(flight.x, flight.z, config, sampleHeight), config.ceiling);
  const ease = 1 - Math.exp(-dt * 4);
  flight.bank += (-turn * 0.22 - flight.bank) * ease;
  flight.pitch += (climb * 0.16 - flight.pitch) * ease;
}
