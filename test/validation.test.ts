import assert from "node:assert/strict";
import test from "node:test";
import { batchInput } from "../dist/features/batch/batch.controller.js";
import { orderInput } from "../dist/features/order/order.controller.js";

test("batch validation rejects minimum orders above available stock", () => {
  const parsed = batchInput.safeParse({
    name: "Rice",
    category: "Grain",
    district: "Naogaon",
    harvestDate: "2027-01-15",
    pricePerKg: 80,
    availableKg: 4,
    minOrderKg: 5,
    operator: "Local growers",
    description: "A local harvest.",
  });
  assert.equal(parsed.success, false);
});

test("batch validation accepts complete valid listings and applies defaults", () => {
  const parsed = batchInput.safeParse({
    name: "Rice",
    category: "Grain",
    district: "Naogaon",
    harvestDate: "2027-01-15",
    pricePerKg: 80,
    availableKg: 20,
    minOrderKg: 5,
    operator: "Local growers",
    description: "A local harvest.",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.emoji, "🌱");
});

test("orders reject invalid emails, ids, and non-positive quantities", () => {
  const parsed = orderInput.safeParse({
    buyer: { name: "Buyer", email: "not-an-email", phone: "0123456789" },
    deliveryAddress: "Dhaka",
    items: [{ productId: "invalid", quantityKg: 0 }],
  });
  assert.equal(parsed.success, false);
});
