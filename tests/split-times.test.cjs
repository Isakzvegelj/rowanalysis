const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const context = {};
vm.runInNewContext(html.match(/^const DISTANCES = .*;$/m)[0], context);
for (const name of ['parseRaceText', 'estimateSplitTime', 'estimateRaceSplits', 'formatTime']) {
  const source = html.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}`));
  assert(source, `${name} is present in standalone page`);
  vm.runInNewContext(source[0], context);
}

test('constant speed covers 500m in 100 seconds', () => {
  assert.equal(context.estimateSplitTime(Array(10).fill(5)), 100);
});

test('variable speed adds equal-distance segment durations', () => {
  const speeds = Array.from({ length: 10 }, (_, index) => index % 2 ? 6 : 4);
  assert(Math.abs(context.estimateSplitTime(speeds) - (250 / 4 + 250 / 6)) < 1e-10);
});

test('incomplete and invalid splits stay unavailable', () => {
  for (const speeds of [[], Array(9).fill(5), Array(11).fill(5), ...[0, -1, NaN, Infinity, null, '5'].map(value => [...Array(9).fill(5), value])]) {
    assert.equal(context.estimateSplitTime(speeds), null);
  }
  assert.equal(context.formatTime(null), '—');
  assert.equal(context.formatTime(NaN), '—');
  assert.equal(context.formatTime(Infinity), '—');
});

test('parsed race splits retain their distances when a row is missing', () => {
  const rows = Array.from({ length: 40 }, (_, index) => {
    const distance = (index + 1) * 50;
    const speed = distance <= 500 ? 4 : 5;
    return `${distance} ${speed} 35`;
  });
  rows.splice(2, 1);
  const race = context.parseRaceText(['Venue', 'Country', 'SLO', 'Dist. Speed Stroke', ...rows].join('\n'), 'race.pdf');
  assert.deepEqual(Array.from(context.estimateRaceSplits(race.boats[0])), [null, 100, 100, 100]);
});

test('bundled races can still provide speeds in distance order', () => {
  const speeds = [...Array(10).fill(4), ...Array(30).fill(5)];
  assert.deepEqual(Array.from(context.estimateRaceSplits({ speed: speeds })), [125, 100, 100, 100]);
});

test('formatted times carry rounded seconds into the next minute', () => {
  assert.equal(context.formatTime(59.96), '1:00.0');
  assert.equal(context.formatTime(119.96), '2:00.0');
  assert.equal(context.formatTime(65.23), '1:05.2');
});
