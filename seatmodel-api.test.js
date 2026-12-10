import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeInventory } from './seatmodel-api.js';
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
