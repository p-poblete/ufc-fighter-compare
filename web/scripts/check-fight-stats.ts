// CA49 (spec §14.1 #6–#7): "No data" conditions of the fight view, checked on fixtures. Run: npm run check:fight-stats
import assert from "node:assert/strict";
import { hasStrikingData, hasGrapplingData, strikeSplit } from "../src/lib/fight-stats.ts";
const full = { sig_landed: 50, clinch: 10, ground: 5, td: 2, td_attempted: 4, taken_down: 1, sub_att: 0 };
assert.equal(hasStrikingData(null), false);
assert.equal(hasGrapplingData(null), false);
assert.equal(hasStrikingData({ ...full, clinch: null }), false);
assert.equal(hasStrikingData({ ...full, sig_landed: null }), false);
assert.equal(hasGrapplingData({ ...full, sub_att: null }), false);
assert.equal(hasGrapplingData({ ...full, taken_down: null }), false);
assert.equal(hasStrikingData(full), true);
assert.equal(hasGrapplingData(full), true);
assert.deepEqual(strikeSplit(full), { distance: 35, clinch: 10, ground: 5 });
assert.equal(strikeSplit({ sig_landed: 3, clinch: 5, ground: 5 })!.distance, 0);
assert.equal(strikeSplit(null), null);
console.log("ok");
