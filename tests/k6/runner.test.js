import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSample, summarize } from './report.js';
import { catalogFrom, plan, smoke, validPayload } from './scenarios.js';

const tier = { id: 1, showingId: 100, status: 'OPEN', totalQuantity: 10, soldQuantity: 2, heldQuantity: 1, availableQuantity: 7 };

function stock(item = tier, salesOpen = true) {
  return {
    salesOpen,
    showings: [{ id: item.showingId, salesOpen, ticketTypes: [{ ...item }] }],
    ticketTypes: [{ ...item }],
  };
}

const events = Array.from({ length: 5 }, (_, i) => ({
  id: 10 + i, slug: 'event-' + i, title: 'Event ' + i,
  ...stock({ ...tier, id: 1 + i, showingId: 100 + i }),
}));
const ok = data => ({ success: true, data });
const catalog = catalogFrom(ok(events));
const inventory = { eventId: 10, ...stock() };
const isValidInventory = data => validPayload('inventory', ok(data), catalog, catalog[0]);

test('catalogFrom_partialSeed_waitsForAllFiveEvents', () => {
  assert.equal(catalogFrom(ok(events.slice(0, 4))), null);
});

test('catalogFrom_duplicateEventIds_rejectsIncompleteSeed', () => {
  assert.equal(catalogFrom(ok([...events, events[0]])), null);
});

test('catalogFrom_missingShowing_rejectsBrokenSeed', () => {
  const data = structuredClone(events);
  data[0].showings[0] = null;
  assert.equal(catalogFrom(ok(data)), null);
});

test('validPayload_listReordered_acceptsAllExpectedEvents', () => {
  assert.equal(validPayload('list', ok([...events].reverse()), catalog), true);
});

test('validPayload_listMissingOneEvent_rejectsRepeatedResults', () => {
  assert.equal(validPayload('list', ok([...events.slice(1), events[1]]), catalog), false);
});

test('validPayload_nullTierInList_rejectsMalformedEvent', () => {
  const data = structuredClone(events);
  data[0].ticketTypes[0] = null;
  assert.equal(validPayload('list', ok(data), catalog), false);
});

test('validPayload_wrongDetail_rejectsAnotherEventsSlug', () => {
  assert.equal(validPayload('detail', ok(events[1]), catalog, catalog[0]), false);
});

test('validPayload_detailWithWrongShowingId_rejectsReplacement', () => {
  const detail = { ...events[0], ...stock({ ...tier, showingId: 999 }) };
  assert.equal(validPayload('detail', ok(detail), catalog, catalog[0]), false);
});

test('validPayload_nullShowing_rejectsMissingNestedData', () => {
  assert.equal(isValidInventory({ ...inventory, showings: [null] }), false);
});

test('validPayload_changedTierIdInBothLists_rejectsReplacement', () => {
  assert.equal(isValidInventory({ eventId: 10, ...stock({ ...tier, id: 999 }) }), false);
});

test('validPayload_unmatchedTierQuantities_rejectsInconsistentLists', () => {
  const data = structuredClone(inventory);
  data.showings[0].ticketTypes[0].availableQuantity = 6;
  data.showings[0].ticketTypes[0].heldQuantity = 2;
  assert.equal(isValidInventory(data), false);
});

test('validPayload_repeatedNestedTier_rejectsDuplicate', () => {
  const data = structuredClone(inventory);
  data.showings[0].ticketTypes.push(tier);
  assert.equal(isValidInventory(data), false);
});

test('validPayload_tierMovedBetweenShowings_rejectsChangedOwnership', () => {
  const second = stock({ ...tier, id: 2, showingId: 101 });
  const event = structuredClone(events[0]);
  event.showings.push(...second.showings);
  event.ticketTypes.push(...second.ticketTypes);
  const initial = catalogFrom(ok([event, ...events.slice(1)]));
  assert.equal(validPayload('detail', ok(event), initial, initial[0]), true);
  event.showings[1].ticketTypes.push(...event.showings[0].ticketTypes.splice(0));
  event.showings[1].ticketTypes[1].showingId = 101;
  event.ticketTypes[0].showingId = 101;
  assert.equal(validPayload('detail', ok(event), initial, initial[0]), false);
});

test('validPayload_afterHold_acceptsConsistentStockChange', () => {
  const held = { ...tier, heldQuantity: 3, availableQuantity: 5 };
  assert.equal(isValidInventory({ eventId: 10, ...stock(held) }), true);
});

test('validPayload_closedSales_acceptsZeroAvailableTickets', () => {
  const closed = { ...tier, status: 'CLOSED', availableQuantity: 0 };
  assert.equal(isValidInventory({ eventId: 10, ...stock(closed, false) }), true);
});

test('validPayload_closedTierOnOpenShowing_rejectsPositiveAvailability', () => {
  assert.equal(isValidInventory({ eventId: 10, ...stock({ ...tier, status: 'CLOSED' }) }), false);
});

test('validPayload_soldOutTier_acceptsZeroAvailability', () => {
  const sold = { ...tier, soldQuantity: 9, status: 'SOLD_OUT', availableQuantity: 0 };
  assert.equal(isValidInventory({ eventId: 10, ...stock(sold) }), true);
});

for (const availableQuantity of [-1, 0, 1, 8, 1.5, '7']) {
  test('validPayload_availableQuantity' + JSON.stringify(availableQuantity) + '_rejectsInvalidInventory', () => {
    assert.equal(isValidInventory({ eventId: 10, ...stock({ ...tier, availableQuantity }) }), false);
  });
}

test('parseSample_dockerStatsWithGiB_convertsMemoryToMiB', () => {
  const rows = parseSample('lab-api-1|124.51%|1.5GiB / 8GiB\r\n', { 'lab-api-1': 'api' }, 'now');
  assert.deepEqual(rows, [{ service: 'api', cpuPercent: 124.51, memoryMiB: 1536, timestamp: 'now' }]);
});

function summary(stage) {
  const metric = values => ({ values, thresholds: { test: { ok: true } } });
  return {
    state: { testRunDurationMs: stage.seconds * 1000 },
    root_group: { checks: [{ name: 'list HTTP 200', passes: 100, fails: 0 }] },
    metrics: {
      vus_max: metric({ max: stage.vus }),
      http_reqs: metric({ count: 100, rate: 3.33 }),
      http_req_duration: metric({ count: 100, avg: 25, 'p(95)': 40, 'p(99)': 45, max: 60 }),
      http_req_failed: metric({ rate: 0 }),
      checks: metric({ rate: 1, passes: 200, fails: 0 }),
      invalid_payloads: metric({ count: 0 }),
      success_under_300ms: metric({ rate: 1 }),
    },
  };
}

const list = plan[1];

test('summarize_allThresholdsPassed_marksTheRunAsSuccessful', () => {
  assert.equal(summarize(list, summary(list), [], 0).passed, true);
});

test('summarize_missingResponseChecks_refusesAnIncompleteReport', () => {
  const input = summary(list);
  input.metrics.checks.values.passes = 199;
  assert.throws(() => summarize(list, input, [], 0), /Thiếu yêu cầu/);
});

test('summarize_missingInventoryAndDetail_failsTheSmokeRun', () => {
  assert.equal(summarize(smoke, summary(smoke), [], 0).passed, false);
});

test('summarize_thresholdFailure_retainsTheLatencyForDiagnosis', () => {
  const input = summary(list);
  input.metrics.http_req_duration.values['p(95)'] = 620;
  input.metrics.http_req_duration.thresholds = { 'p(95)<500': { ok: false } };
  const result = summarize(list, input, [], 99);
  assert.equal(result.passed, false);
  assert.equal(result.p95, 620);
  assert.deepEqual(result.problems, ['http_req_duration p(95)<500']);
});

test('summarize_incompleteDuration_doesNotPassAnInterruptedRun', () => {
  const input = summary(list);
  input.state.testRunDurationMs = 5000;
  assert.equal(summarize(list, input, [], 0).passed, false);
});
