import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeInventory } from './seatmodel-api.js';
const mapping = { generalAdmissions: [], seats: [[1,0,1],[2,0,1],[1,1,-1]] };
test('joins delta-encoded IDs and categories without counting locked seats as sold', () => {
 const seats = decodeInventory(mapping, {generalAdmissions: [], key:'k', timestamp:1, seats:[[1,0],[2,1]]});
 assert.deepEqual(seats.map(s=>[s.seat_id,s.priceCategoryId,s.availability]), [[1,1,2],[3,2,1],[4,1,0]]);
});
test('supports direct free seat ID responses', () => assert.equal(decodeInventory(mapping,{generalAdmissions:[],seats:[3]})[1].availabilityStatus,1));
test('rejects unknown response shapes and unmatched IDs', () => {
 assert.throws(()=>decodeInventory({},{}));
 assert.throws(()=>decodeInventory(mapping,{generalAdmissions:[],seats:[999]}));
});
