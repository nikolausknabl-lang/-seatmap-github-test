// Eventim seatmap-client 6.x uses delta-encoded IDs in its public inventory.
// Decode by seat ID, never by response array position or rendered (free-only) SVG.
export function decodeInventory(mapping, availability, priceCategories = []) {
  if (!Array.isArray(mapping?.generalAdmissions) || !Array.isArray(availability?.generalAdmissions)
      || !Array.isArray(mapping.seats) || !Array.isArray(availability.seats)) {
    throw new Error('Unsupported or incomplete SVG inventory schema');
  }
  if (mapping.key && availability.key && mapping.key !== availability.key) throw new Error('Inventory keys differ');
  let seatId = 0, categoryId = 0;
  const mapped = mapping.seats.map(row => {
    if (!Array.isArray(row) || row.length < 3 || !row.slice(0, 3).every(Number.isFinite)) throw new Error('Invalid mapping tuple');
    seatId += row[0]; categoryId += row[2];
    return { id: seatId, status: row[1], pcId: categoryId, tuple: row };
  });
  const free = new Set();
  if (availability.seats.every(Number.isFinite)) {
    availability.seats.forEach(id => free.add(id));
  } else {
    let id = 0;
    for (const row of availability.seats) {
      if (!Array.isArray(row) || row.length < 2 || !Number.isFinite(row[0]) || ![0, 1, 2].includes(row[1])) throw new Error('Invalid availability tuple');
      id += row[0]; if (row[1] === 1) free.add(id);
    }
  }
  const ids = new Set(mapped.map(row => row.id));
  if (!mapped.length || ids.size !== mapped.length || [...free].some(id => !ids.has(id))) throw new Error('Incomplete seat mapping');
  const prices = new Map(priceCategories.map(p => [String(p.id), p]));
  return mapped.map((row, index) => {
    const price = prices.get(String(row.pcId));
    const publicSeat = row.status === 0;
    const available = free.has(row.id);
    return { seat_id: row.id, seat_index: index, pcId: row.pcId, priceCategoryId: row.pcId,
      priceCategoryName: price?.name ?? price?.title ?? null,
      priceCategoryPrice: price?.priceNumber ?? price?.price ?? null,
      seatStatus: row.status, availabilityStatus: available ? 1 : 0,
      availability: publicSeat ? (available ? 1 : 2) : 0,
      displayed: publicSeat, mapping_tuple: row.tuple };
  });
}
