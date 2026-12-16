import assert from "node:assert/strict";
import test from "node:test";
import { getSaseEventCheckinUrl, parseMemberQrId } from "../lib/checkin-qr";

const eventId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

test("member QR values must be UUIDs", () => {
  assert.equal(parseMemberQrId(` ${eventId} `), eventId);
  assert.equal(parseMemberQrId("not-a-member-id"), null);
});

test("event QR accepts same-origin SASE check-in URLs only", () => {
  assert.equal(
    getSaseEventCheckinUrl(`/checkin/scan/${eventId}`, "https://sase.example"),
    `https://sase.example/checkin/scan/${eventId}`,
  );
  assert.equal(
    getSaseEventCheckinUrl(`https://sase.example/checkin/scan/${eventId}`, "https://sase.example"),
    `https://sase.example/checkin/scan/${eventId}`,
  );
  assert.equal(
    getSaseEventCheckinUrl(`https://lumahacks.example/checkin/scan/${eventId}`, "https://sase.example"),
    null,
  );
  assert.equal(getSaseEventCheckinUrl("https://sase.example/not-checkin", "https://sase.example"), null);
});
