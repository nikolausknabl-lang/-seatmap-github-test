// Eventim seatmap-client 6.x uses delta-encoded IDs in its public inventory.
// Decode by seat ID, never by response array position or rendered (free-only) SVG.
export function decodeInventory(mapping, availability, priceCategories = []) {
  if (!Array.isArray(mapping?.generalAdmissions) || !Array.isArray(availability?.generalAdmissions)
      || !Array.isArray(mapping.seats) || !Array.isArray(availability.seats)) {
    throw new Error('Unsupported or incomplete SVG inventory schema');
  }
  if (mapping.key && availability.key && mapping.key !== availability.key) throw new Error('Inventory keys differ');
  for (const key of ['seatmapId', 'seatmapVersion']) {
    if (mapping[key] != null && availability[key] != null && mapping[key] !== availability[key]) throw new Error(`Inventory ${key} differs`);
  }
  if (availability.expired === true) throw new Error('Availability response is expired');
  let seatId = 0, categoryId = 0;
  const mapped = mapping.seats.map(row => {
    if (!Array.isArray(row) || row.length < 3 || !row.slice(0, 3).every(Number.isFinite)) throw new Error('Invalid mapping tuple');
    seatId += row[0]; categoryId += row[2];
    return { id: seatId, status: row[1], pcId: categoryId, tuple: row };
  });
  const ids = new Set(mapped.map(row => row.id));
  if (!mapped.length || ids.size !== mapped.length) throw new Error('Incomplete seat mapping');
  // The full API response distinguishes 0, 1 and 2. Keep that source code
  // separately from the binary availability and the legacy public classification.
  const original = new Map();
  const freeIdsOnly = availability.seats.every(Number.isFinite) && !availability.timestamp;
  // The timestamped Eventim 6.x response is the full delta-encoded inventory.
  if (freeIdsOnly) {
    for (const id of availability.seats) {
      if (!ids.has(id) || original.has(id)) throw new Error('Unknown or duplicate available seat');
      original.set(id, 1);
    }
  } else {
    let id = 0;
    for (const row of availability.seats) {
      if (!Array.isArray(row) || row.length < 2 || !Number.isInteger(row[0]) || ![0, 1, 2].includes(row[1])) throw new Error('Invalid availability tuple');
      id += row[0];
      if (!ids.has(id) || original.has(id)) throw new Error('Unknown or duplicate availability seat ID');
      original.set(id, row[1]);
    }
    if (original.size !== ids.size) throw new Error('Incomplete availability inventory');
  }
  const prices = new Map(priceCategories.map(p => [String(p.id), p]));
  return mapped.map((row, index) => {
    const price = prices.get(String(row.pcId));
    const publicSeat = row.status === 0;
    const apiAvailabilityStatus = original.get(row.id) ?? null;
    const available = apiAvailabilityStatus === 1;
    return { seat_id: row.id, seat_index: index, pcId: row.pcId, priceCategoryId: row.pcId,
      priceCategoryName: price?.name ?? price?.title ?? null,
      priceCategoryPrice: price?.priceNumber ?? price?.price ?? null,
      seatStatus: row.status, availabilityStatus: available ? 1 : 0, apiAvailabilityStatus,
      availability: publicSeat ? (available ? 1 : 2) : 0,
      displayed: publicSeat, mapping_tuple: row.tuple };
  });
}
