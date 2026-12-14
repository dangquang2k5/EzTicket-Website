// Pure JavaScript shared by the Node runner and the k6 script.
export const listPath = '/api/events?page=0&size=12';
export const endpoints = {
  list: { label: 'Danh sách sự kiện', path: listPath },
  detail: { label: 'Chi tiết sự kiện', path: '/api/events/by-slug/{slug}' },
  inventory: { label: 'Số vé còn lại', path: '/api/events/{id}/inventory' },
};

export const plan = [
  { name: 'warmup', route: 'mixed', vus: 3, seconds: 10 },
  { name: 'list-5', route: 'list', vus: 5, seconds: 30 },
  { name: 'list-20', route: 'list', vus: 20, seconds: 30 },
  { name: 'list-50', route: 'list', vus: 50, seconds: 30 },
  { name: 'detail-50', route: 'detail', vus: 50, seconds: 30 },
  { name: 'inventory-50', route: 'inventory', vus: 50, seconds: 30 },
];
export const smoke = { name: 'smoke', route: 'mixed', vus: 3, seconds: 5 };

const stockFields = ['totalQuantity', 'soldQuantity', 'heldQuantity', 'availableQuantity'];
const validId = id => Number.isSafeInteger(id) && id > 0;
const uniqueIds = items => items.every(item => validId(item?.id)) &&
  new Set(items.map(item => item.id)).size === items.length;

// On a fresh volume DataSeeder commits five events separately. Don't benchmark a partial seed.
export function catalogFrom(body) {
  const events = body?.data;
  if (body?.success !== true || !Array.isArray(events) || events.length < 5 || !uniqueIds(events) ||
      new Set(events.map(e => e.slug)).size !== events.length) return null;

  const catalog = [];
  for (const event of events) {
    const { id, slug, showings, ticketTypes } = event;
    if (typeof slug !== 'string' || !slug.trim() ||
        !Array.isArray(showings) || !showings.length || !uniqueIds(showings) ||
        !Array.isArray(ticketTypes) || !ticketTypes.length || !uniqueIds(ticketTypes)) return null;
    // Snapshot identities only. Quantities and sale status can change between requests.
    const entry = {
      id, slug, showingIds: showings.map(s => s.id),
      tierRefs: ticketTypes.map(t => ({ id: t.id, showingId: t.showingId })),
    };
    if (!matchesEvent(event, entry)) return null;
    catalog.push(entry);
  }
  return catalog;
}

function validStock(tier, salesOpen) {
  if (!stockFields.every(key => Number.isSafeInteger(tier[key]) && tier[key] >= 0)) return false;
  const remaining = tier.totalQuantity - tier.soldQuantity - tier.heldQuantity;
  if (remaining < 0) return false;
  if (tier.status === 'OPEN') return salesOpen && remaining > 0 && tier.availableQuantity === remaining;
  return (tier.status === 'CLOSED' || tier.status === 'SOLD_OUT') && tier.availableQuantity === 0;
}

function matchesInventory(data, expected) {
  const { ticketTypes, showings } = data;
  if (!Array.isArray(showings) || showings.length !== expected.showingIds.length || !uniqueIds(showings) ||
      !Array.isArray(ticketTypes) || ticketTypes.length !== expected.tierRefs.length || !uniqueIds(ticketTypes)) return false;
  const tiers = new Map(ticketTypes.map(t => [t.id, t]));
  if (!expected.tierRefs.every(ref => tiers.get(ref.id)?.showingId === ref.showingId)) return false;

  for (const showing of showings) {
    if (!expected.showingIds.includes(showing.id) || typeof showing.salesOpen !== 'boolean' ||
        !Array.isArray(showing.ticketTypes)) return false;
    // Each flat tier must appear exactly once under its own showing with the same stock.
    for (const nested of showing.ticketTypes) {
      const tier = tiers.get(nested?.id);
      if (!tier || tier.showingId !== showing.id || nested.showingId !== showing.id ||
          nested.status !== tier.status || !validStock(tier, showing.salesOpen) ||
          !stockFields.every(key => nested[key] === tier[key])) return false;
      tiers.delete(tier.id);
    }
  }
  return tiers.size === 0 && data.salesOpen === showings.some(s => s.salesOpen);
}

function matchesEvent(event, expected) {
  return event?.id === expected.id && event.slug === expected.slug &&
    typeof event.title === 'string' && event.title.trim().length > 0 && matchesInventory(event, expected);
}

export function validPayload(route, body, catalog, selected) {
  if (body?.success !== true || !body.data) return false;
  const data = body.data;
  if (route === 'list') {
    return Array.isArray(data) && data.length === catalog.length &&
      catalog.every(expected => data.some(event => matchesEvent(event, expected)));
  }
  if (route === 'detail') return matchesEvent(data, selected);
  return route === 'inventory' && data.eventId === selected.id && matchesInventory(data, selected);
}
