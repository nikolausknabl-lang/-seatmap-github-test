import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureSeatmodelWithRetry, decodeInventory } from './seatmodel-api.js';
const mapping = { generalAdmissions: [], seats: [[1,0,1],[2,0,1],[1,1,-1],[1,0,1]] };
const availability = { generalAdmissions: [], key:'k', timestamp:1, seats:[[1,0],[2,1],[1,0],[1,2]] };
test('joins original status codes by ID without changing normalized counts', () => {
 const seats = decodeInventory(mapping, availability);
 assert.deepEqual(seats.map(s=>[s.seat_id,s.priceCategoryId,s.apiAvailabilityStatus,s.availabilityStatus,s.availability]), [[1,1,0,0,2],[3,2,1,1,1],[4,1,0,0,0],[5,2,2,0,2]]);
});
test('free-ID-only response does not invent original codes for unavailable seats', () => {
 const seats = decodeInventory(mapping,{generalAdmissions:[],seats:[3]});
 assert.deepEqual(seats.map(s=>s.apiAvailabilityStatus),[null,1,null,null]);
 assert.deepEqual(seats.map(s=>s.availability),[2,1,0,2]);
});
test('rejects unknown response shapes and unmatched, missing or duplicate IDs', () => {
 assert.throws(()=>decodeInventory({},{}));
 assert.throws(()=>decodeInventory(mapping,{generalAdmissions:[],seats:[999]}));
 assert.throws(()=>decodeInventory(mapping,{...availability,seats:[[1,0],[2,1]]}),/Incomplete/);
 assert.throws(()=>decodeInventory(mapping,{...availability,seats:[[1,0],[0,1],[3,0],[1,2]]}),/duplicate/);
});
test('rejects wrong inventory versions and expired replies', () => {
 assert.throws(()=>decodeInventory({...mapping,seatmapVersion:1},{...availability,seatmapVersion:2}),/version/i);
 assert.throws(()=>decodeInventory(mapping,{...availability,expired:true}),/expired/);
});

test('retries expired inventory without saving it, then persists fresh data once', async () => {
  const responses = [
    { availability: { ...availability, expired: true }, mapping },
    { availability: { ...availability, expired: true }, mapping },
    { availability, mapping },
  ];
  const refreshed = [], written = [];
  const result = await captureSeatmodelWithRetry({
    getBodies: async attempt => responses[attempt - 1],
    hasSvg: async () => true,
    refresh: async attempt => { refreshed.push(attempt); },
    writeSidecar: async bodies => {
      written.push(decodeInventory(bodies.mapping, bodies.availability));
      return 'good.json';
    },
  });
  assert.equal(result.sidecar, 'good.json');
  assert.equal(result.attempts, 3);
  assert.deepEqual(refreshed, [2, 3]);
  assert.equal(written.length, 1);
});
test('bounds retries on persistently expired inventory and never writes it', async () => {
  let refreshes = 0;
  const result = await captureSeatmodelWithRetry({
    getBodies: async () => ({ availability: { ...availability, expired: true }, mapping }),
    hasSvg: async () => true,
    refresh: async () => { refreshes++; },
    writeSidecar: async () => { assert.fail('expired inventory must not be written'); },
  });
  assert.equal(result.sidecar, null);
  assert.equal(result.svgSeen, true);
  assert.equal(result.attempts, 4);
  assert.equal(refreshes, 3);
  assert.equal(result.retryReason, 'expired availability');
});
test('retries incomplete SVG inventory even if a refresh temporarily hides the SVG', async () => {
  let calls = 0;
  const result = await captureSeatmodelWithRetry({
    getBodies: async () => ({}),
    hasSvg: async () => calls === 0,
    refresh: async () => {},
    writeSidecar: async () => { calls++; return null; },
  });
  assert.equal(result.svgSeen, true);
  assert.equal(result.sidecar, null);
  assert.equal(calls, 4);
});
test('leaves legacy non-SVG fallback unchanged if there is no expired inventory', async () => {
  const result = await captureSeatmodelWithRetry({
    getBodies: async () => ({}),
    hasSvg: async () => false,
    refresh: async () => { assert.fail('legacy fallback must not refresh'); },
    writeSidecar: async () => null,
  });
  assert.equal(result.sidecar, null);
  assert.equal(result.attempts, 1);
  assert.equal(result.retryReason, undefined);
});
test('a transient reload error does not end all retries', async () => {
  const result = await captureSeatmodelWithRetry({
    getBodies: async attempt => attempt === 1 ? {} : { mapping, availability },
    hasSvg: async () => true,
    refresh: async attempt => { if (attempt === 2) throw new Error('timeout'); },
    writeSidecar: async bodies => bodies.availability ? 'good.json' : null,
  });
  assert.equal(result.sidecar, 'good.json');
  assert.equal(result.attempts, 3);
});
