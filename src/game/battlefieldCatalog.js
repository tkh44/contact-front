export const BATTLEFIELDS = Object.freeze([
  Object.freeze({ id: 'siversk', name: 'Siversk Steel Bridge' }),
  Object.freeze({ id: 'orchard', name: 'Orchard Vale' }),
  Object.freeze({ id: 'axle', name: 'Broken Axle' }),
  Object.freeze({ id: 'laurelgate', name: 'Laurel Gate' })
]);

const BATTLEFIELDS_BY_ID = new Map(BATTLEFIELDS.map(entry => [entry.id, entry]));

export function findBattlefield(id) {
  return typeof id === 'string' ? BATTLEFIELDS_BY_ID.get(id) : undefined;
}
