import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginFlight, flightConfig, stepFlight } from '../lab/flyover/manual-flight.js';

const config = flightConfig({ x0: -5000, x1: 5000, z0: -5000, z1: 5000 }, true);
const flat = () => 0;

test('manual flight advances north, turns right, climbs and accelerates', () => {
  const flight = beginFlight({ x: 0, y: 1000, z: 0 }, 0, config, flat);
  stepFlight(flight, new Set(), 0.1, config, flat);
  assert.equal(flight.x, 0);
  assert.equal(flight.z, -config.cruise * 0.1);
  stepFlight(flight, new Set(['right', 'climb', 'faster']), 0.1, config, flat);
  assert.ok(flight.x > 0 && flight.heading > 0 && flight.y > 1000);
  assert.ok(flight.speed > config.cruise && flight.bank < 0);
});

test('manual flight respects map boundary and ground sampled on the flanks', () => {
  const terrain = (x, z) => z < -90 ? 680 : 20;
  const flight = beginFlight({ x: 8000, y: 0, z: -100 }, Math.PI / 2, config, terrain);
  assert.equal(flight.x, config.x1);
  assert.equal(flight.y, 680 + config.clearance);
  stepFlight(flight, new Set(['descend']), 0.1, config, terrain);
  assert.equal(flight.x, config.x1);
  assert.equal(flight.y, 680 + config.clearance);
  assert.equal(flight.blocked, true);
});

test('manual flight clamps altitude, speed and wraps headings', () => {
  const flight = beginFlight({ x: 0, y: 10000, z: 0 }, Math.PI * 2 - 0.01, config, flat);
  flight.speed = config.speedLimit;
  stepFlight(flight, new Set(['right', 'climb', 'faster']), 0.1, config, flat);
  assert.equal(flight.speed, config.speedLimit);
  assert.equal(flight.y, config.ceiling);
  assert.ok(flight.heading > 0 && flight.heading < 0.1);
});
