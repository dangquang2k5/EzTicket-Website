import { it } from "node:test";
import assert from "node:assert/strict";
import { paginate } from "@/lib/pagination";

it("paginate_secondPage_returnsE2AndTotal", () => {
  assert.deepEqual(paginate(["E1", "E2"], 1, 1), {
    paginatedItems: ["E2"], totalItems: 2, totalPages: 2, currentPage: 2,
  });
});

it("paginate_afterFiltering_clampsToLastPage", () => {
  assert.equal(paginate(["E1"], 1, 1).currentPage, 1);
  assert.deepEqual(paginate([], 1, 1).paginatedItems, []);
});
