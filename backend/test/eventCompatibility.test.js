import test from "node:test";
import assert from "node:assert/strict";
import { eventCompatibility } from "../src/services/eventCompatibility.js";

const inPerson = { mode: "in-person", city: "Pune", state: "Maharashtra", country: "India" };

test("online events are open to anyone and preserve cost sharing", () => {
  assert.deepEqual(eventCompatibility({ canContributeToCosts: true }, { mode: "online" }), { status: "online", label: "Online: anyone can join", canShareCosts: true });
});
test("local compatibility compares trimmed case-insensitive city names", () => {
  assert.equal(eventCompatibility({ homeCity: " pune ", travelPreference: "local" }, inPerson).status, "local");
});
test("state, country and international travel are allowed within their scopes", () => {
  assert.equal(eventCompatibility({ homeState: "MAHARASHTRA", travelPreference: "state" }, inPerson).status, "can_travel");
  assert.equal(eventCompatibility({ country: " india ", travelPreference: "country" }, inPerson).status, "can_travel");
  assert.equal(eventCompatibility({ travelPreference: "international" }, inPerson).status, "can_travel");
});
test("students outside their chosen travel range cannot attend", () => {
  assert.equal(eventCompatibility({ homeCity: "Mumbai", homeState: "Maharashtra", travelPreference: "local" }, inPerson).status, "cannot_travel");
  assert.equal(eventCompatibility({ homeState: "Gujarat", country: "India", travelPreference: "state" }, inPerson).status, "cannot_travel");
  assert.equal(eventCompatibility({ country: "Nepal", travelPreference: "country" }, inPerson).status, "cannot_travel");
});
test("missing location information stays unknown", () => {
  assert.deepEqual(eventCompatibility({}, inPerson), { status: "unknown", label: "Location not set", canShareCosts: false });
  assert.equal(eventCompatibility({ travelPreference: "international" }, { mode: "in-person" }).status, "unknown");
});
test("hybrid events use the same travel rule as in-person events", () => {
  assert.equal(eventCompatibility({ homeCity: "Pune" }, { ...inPerson, mode: "hybrid" }).status, "local");
});
