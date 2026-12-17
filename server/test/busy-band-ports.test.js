import { test } from "node:test";
import assert from "node:assert/strict";
import { busyBandPorts } from "../src/reconcile/instance.js";

test("busyBandPorts lists only unmanaged ports inside the band", () => {
  const containers = [
    { Labels: {}, Ports: [{ PublicPort: 8081 }, { PublicPort: 9000 }, {}] },
    { Labels: { "streamshare.suite.managed": "true" }, Ports: [{ PublicPort: 8082 }] },
    { Ports: [{ PublicPort: 8081 }, { PublicPort: 8099 }] },
  ];
  assert.deepEqual(busyBandPorts(containers, { first: 8080, last: 8099 }), [8081, 8099]);
});
