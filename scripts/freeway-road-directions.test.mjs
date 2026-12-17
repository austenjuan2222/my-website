import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadDirectionIndex } from '../lab/freeway/road-directions.js';

const segment = (id, dir, stops, road = '國道3號') => ({ id, road, dir, name: `${road}(${stops})` });
const ids = (index, id) => index.get(id).map(({ direction, section }) => [direction, section?.id ?? null]);

test('indexes north/south and east/west in a stable order from either section', () => {
  const index = createRoadDirectionIndex([
    segment('0289', 'S', '斗六到古坑(北)'),
    segment('0290', 'N', '古坑(北)到斗六'),
    segment('0349', 'E', '台北端到萬芳', '國道3甲'),
    segment('0350', 'W', '萬芳到台北端', '國道3甲'),
  ]);
  for (const id of ['0289', '0290']) assert.deepEqual(ids(index, id), [['N', '0290'], ['S', '0289']]);
  for (const id of ['0349', '0350']) assert.deepEqual(ids(index, id), [['E', '0349'], ['W', '0350']]);
});

test('does not substitute an adjacent section, a qualifier, or a different road', () => {
  const index = createRoadDirectionIndex([
    segment('0289', 'S', '斗六到古坑(北)'),
    segment('east', 'N', '古坑(南)到斗六'),
    segment('neighbor', 'N', '古坑(北)到古坑系統'),
    segment('other-road', 'N', '古坑(北)到斗六', '國道3甲'),
    segment('unknown', 'X', '古坑(北)到斗六'),
  ]);
  assert.deepEqual(ids(index, '0289'), [['N', null], ['S', '0289']]);
  assert.deepEqual(ids(index, 'unknown'), [['X', 'unknown']]);
});

test('does not pair ambiguous duplicate records or records without named endpoints', () => {
  const missingName = { ...segment('missing-name', 'E', 'A到B'), name: '' };
  const index = createRoadDirectionIndex([
    segment('south', 'S', 'A到B'),
    segment('north-a', 'N', 'B到A'),
    segment('north-b', 'N', 'B到A'),
    missingName,
    segment('west', 'W', 'B到A'),
  ]);
  assert.deepEqual(ids(index, 'south'), [['N', null], ['S', 'south']]);
  assert.deepEqual(ids(index, 'north-a'), [['N', 'north-a'], ['S', null]]);
  assert.deepEqual(ids(index, 'missing-name'), [['E', 'missing-name'], ['W', null]]);
});
