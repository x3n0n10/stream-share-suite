// Exercises the real gluetun schema through renderGluetunSpec, including the
// self-network lookup — via a fake Docker proxy, the same technique as
// docker-client.test.js — rather than mocking it away, since "does the
// computed FIREWALL_OUTBOUND_SUBNETS actually reach the env" is exactly the
// kind of wiring that's easy to get right in isolation and wrong end to end.

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { renderGluetunSpec, gluetunContainerName } from "../src/reconcile/gluetun.js";
import { GLUETUN_SCHEMA } from "../src/schema/gluetun.js";
import { validate } from "../src/schema/registry.js";
import { freshDatabase } from "./helpers.js";

let server;
let nextInspectResponse;

before(async () => {
  server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(nextInspectResponse));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  process.env.DOCKER_PROXY_URL = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

beforeEach(() => {
  // renderGluetunSpec now reads the instance list, to publish their ports on
  // their behalf, so it needs a store even when no instances exist.
  freshDatabase();
  nextInspectResponse = {
    Id: "selfid",
    NetworkSettings: { Networks: { ssbackend: { IPAddress: "172.18.0.20", IPPrefixLen: 24 } } },
  };
});

const WIREGUARD_VALUES = {
  networks: "ssbackend, nordvpn",
  vpnServiceProvider: "nordvpn",
  vpnType: "wireguard",
  wireguardPrivateKey: "secret-key",
};

test("computes FIREWALL_OUTBOUND_SUBNETS from the Suite's own network", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal(spec.env.FIREWALL_OUTBOUND_SUBNETS, "172.18.0.0/24");
});

test("keeps subnets the operator added under extra environment variables", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, extraEnv: "FIREWALL_OUTBOUND_SUBNETS=192.168.1.0/24, 172.18.0.0/24" });
  assert.equal(spec.env.FIREWALL_OUTBOUND_SUBNETS, "172.18.0.0/24,192.168.1.0/24");
});

test("adds the Extra outbound subnets field to the Suite's own subnet", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, outboundSubnets: "192.168.1.0/24,10.10.0.0/16" });
  assert.equal(spec.env.FIREWALL_OUTBOUND_SUBNETS, "172.18.0.0/24,192.168.1.0/24,10.10.0.0/16");
});

test("joins multiple self-networks' subnets when the Suite is on more than one", async () => {
  nextInspectResponse.NetworkSettings.Networks.extra = { IPAddress: "10.0.0.5", IPPrefixLen: 16 };
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal(spec.env.FIREWALL_OUTBOUND_SUBNETS, "172.18.0.0/24,10.0.0.0/16");
});

test("leaves FIREWALL_OUTBOUND_SUBNETS unset when self-inspection fails, rather than guessing", async () => {
  const original = process.env.DOCKER_PROXY_URL;
  process.env.DOCKER_PROXY_URL = "http://127.0.0.1:1";
  try {
    const spec = await renderGluetunSpec(WIREGUARD_VALUES);
    assert.equal("FIREWALL_OUTBOUND_SUBNETS" in spec.env, false);
  } finally {
    process.env.DOCKER_PROXY_URL = original;
  }
});

test("HTTP_CONTROL_SERVER_ADDRESS is fixed regardless of input", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal(spec.env.HTTP_CONTROL_SERVER_ADDRESS, ":8000");
});

test("HTTP_CONTROL_SERVER_AUTH_DEFAULT_ROLE is unset when no control-server key has been generated yet", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal("HTTP_CONTROL_SERVER_AUTH_DEFAULT_ROLE" in spec.env, false);
});

test("HTTP_CONTROL_SERVER_AUTH_DEFAULT_ROLE carries the stored control-server key as apikey auth", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, _controlServerApiKey: "generated-key" });
  assert.deepEqual(JSON.parse(spec.env.HTTP_CONTROL_SERVER_AUTH_DEFAULT_ROLE), {
    auth: "apikey",
    apikey: "generated-key",
  });
});

test("the networks field is parsed from a comma-separated string, trimmed", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.deepEqual(spec.networks, ["ssbackend", "nordvpn"]);
});

test("the image falls back to the schema default when unset", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal(spec.image, "qmcgaw/gluetun:latest");
});

test("an explicit image overrides the default", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, image: "qmcgaw/gluetun:v3.40" });
  assert.equal(spec.image, "qmcgaw/gluetun:v3.40");
});

test("OpenVPN fields are rendered and WireGuard fields are omitted when vpnType is openvpn", async () => {
  const spec = await renderGluetunSpec({
    networks: "ssbackend",
    vpnServiceProvider: "nordvpn",
    vpnType: "openvpn",
    openvpnUser: "user1",
    openvpnPassword: "pass1",
  });
  assert.equal(spec.env.OPENVPN_USER, "user1");
  assert.equal(spec.env.OPENVPN_PASSWORD, "pass1");
  assert.equal("WIREGUARD_PRIVATE_KEY" in spec.env, false);
});

test("the container name defaults to the Suite's container prefix plus gluetun", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal(spec.name, gluetunContainerName(WIREGUARD_VALUES));
  assert.equal(spec.name, "streamshare-suite-gluetun");
});

test("an explicit containerName overrides the prefixed default, for adopting an existing container", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, containerName: "stream-share-gluetun" });
  assert.equal(spec.name, "stream-share-gluetun");
});

test("always carries NET_ADMIN and the tun device, unconditionally", async () => {
  const spec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.deepEqual(spec.capAdd, ["NET_ADMIN"]);
  assert.deepEqual(spec.devices, ["/dev/net/tun:/dev/net/tun"]);
});

test("WIREGUARD_ADDRESSES is required for Mullvad's WireGuard setup but not NordVPN's", () => {
  const mullvad = { networks: "x", vpnType: "wireguard", vpnServiceProvider: "mullvad", wireguardPrivateKey: "k" };
  assert.equal(validate(GLUETUN_SCHEMA, mullvad).some((e) => e.key === "wireguardAddresses"), true);

  const nordvpn = { ...mullvad, vpnServiceProvider: "nordvpn" };
  assert.equal(validate(GLUETUN_SCHEMA, nordvpn).some((e) => e.key === "wireguardAddresses"), false);
});

test("WIREGUARD_ADDRESSES is rendered for Mullvad and absent for NordVPN", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, vpnServiceProvider: "mullvad", wireguardAddresses: "10.64.0.2/32" });
  assert.equal(spec.env.WIREGUARD_ADDRESSES, "10.64.0.2/32");

  const nordvpnSpec = await renderGluetunSpec(WIREGUARD_VALUES);
  assert.equal("WIREGUARD_ADDRESSES" in nordvpnSpec.env, false);
});

test("SERVER_REGIONS only renders for Private Internet Access", async () => {
  const pia = await renderGluetunSpec({ ...WIREGUARD_VALUES, vpnServiceProvider: "private internet access", serverRegions: "us_east" });
  assert.equal(pia.env.SERVER_REGIONS, "us_east");

  const nordvpnSpec = await renderGluetunSpec({ ...WIREGUARD_VALUES, serverRegions: "us_east" });
  assert.equal("SERVER_REGIONS" in nordvpnSpec.env, false);
});

test("extraEnv fills in unmodeled variables without needing a schema field", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, extraEnv: "FREE_ONLY=on\nUNBOUND=off" });
  assert.equal(spec.env.FREE_ONLY, "on");
  assert.equal(spec.env.UNBOUND, "off");
});

test("extraEnv never overrides a value a named field already set", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, extraEnv: "VPN_SERVICE_PROVIDER=mullvad\nHTTP_CONTROL_SERVER_ADDRESS=:9999" });
  assert.equal(spec.env.VPN_SERVICE_PROVIDER, "nordvpn");
  assert.equal(spec.env.HTTP_CONTROL_SERVER_ADDRESS, ":8000");
});

test("extraEnv ignores blank lines, comments, and malformed lines instead of failing", async () => {
  const spec = await renderGluetunSpec({ ...WIREGUARD_VALUES, extraEnv: "\n# a comment\nnotAKeyValueLine\nOK=yes\n" });
  assert.equal(spec.env.OK, "yes");
  assert.equal("notAKeyValueLine" in spec.env, false);
});
