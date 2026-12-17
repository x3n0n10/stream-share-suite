// Renders the gluetun component's stored field values into a normalized
// container spec (see docker/spec.js) — the thing the reconciler actually
// diffs and, when it decides to, creates.

import { GLUETUN_SCHEMA } from "../schema/gluetun.js";
import { renderEnv } from "../schema/registry.js";
import { getSelfNetworks } from "../docker/self.js";
import { listComponents } from "../store/components.js";
import { parseExtraEnv } from "./env.js";
import { containerPrefix } from "./prefix.js";

// Overridable per the containerName field, the same way instances are —
// critically, this is how a gluetun container the operator already runs
// under a different name stays adopted after this default changes.
export function gluetunContainerName(values = {}) {
  return String(values.containerName || "").trim() || `${containerPrefix()}gluetun`;
}

const IMAGE_FIELD = GLUETUN_SCHEMA.fields.find((f) => f.key === "image");
const NETWORKS_FIELD = GLUETUN_SCHEMA.fields.find((f) => f.key === "networks");

// Every instance port, published by gluetun rather than by the instances.
//
// This is the one place the dependency runs backwards: an instance inside
// gluetun's network namespace cannot bind a host port itself, so gluetun has
// to do it. The consequence is worth stating plainly — adding an instance
// changes gluetun's spec, which recreates gluetun, which cascades to every
// other instance sharing its namespace. That is the same thing `docker compose
// up` does to this topology, and it is why the plan shows the cascade.
function instancePorts() {
  return listComponents("instance")
    .map((row) => Number(JSON.parse(row.config_json).port))
    .filter((port) => Number.isFinite(port) && port > 0)
    .sort((a, b) => a - b)
    .map((port) => ({ host: port, container: port, protocol: "tcp" }));
}

export async function renderGluetunSpec(values) {
  const env = { ...parseExtraEnv(values.extraEnv), ...renderEnv(GLUETUN_SCHEMA, values) };

  // Fixed, not a schema field: this is where the rest of the Suite (and, in a
  // later phase, the VPN healer) expects to find the control server, and
  // there is no reason it would ever need to be anything else.
  env.HTTP_CONTROL_SERVER_ADDRESS = ":8000";

  // gluetun's control server rejects every route with no auth role configured
  // at all — there is no "unauthenticated but reachable" mode any more. This
  // key is generated once, on the component's first save (see the gluetun
  // branch in routes/stack.js's PUT /components/:kind), and kept stable in
  // storage afterwards under a key the schema doesn't declare — regenerating
  // it here on every render would make every plan see its own env as changed
  // and think gluetun needs recreating.
  if (values._controlServerApiKey) {
    env.HTTP_CONTROL_SERVER_AUTH_DEFAULT_ROLE = JSON.stringify({
      auth: "apikey",
      apikey: values._controlServerApiKey,
    });
  }

  // Computed rather than asked of the operator: gluetun must accept inbound
  // from whatever subnet the Suite itself is on, or it blocks the Suite's own
  // reach to gluetun's control API and, once instances exist, their traffic
  // to PostgreSQL. See the blueprint's invariants table. Left unset (gluetun
  // then applies its own default firewall) if it can't be determined —
  // never guessed.
  const selfNetworks = await getSelfNetworks();
  const subnets = selfNetworks.map((n) => n.subnet).filter(Boolean);
  // Added to, never replacing, the operator's own subnets (e.g. a LAN range),
  // from the field or an extraEnv line: overwriting them silently dropped them.
  const extraSubnets = [values.outboundSubnets, env.FIREWALL_OUTBOUND_SUBNETS]
    .join(",")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allSubnets = [...new Set([...subnets, ...extraSubnets])];
  if (allSubnets.length > 0) env.FIREWALL_OUTBOUND_SUBNETS = allSubnets.join(",");

  const networks = String(values.networks || NETWORKS_FIELD.default)
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);

  const spec = {
    name: gluetunContainerName(values),
    image: values.image || IMAGE_FIELD.default,
    env,
    capAdd: ["NET_ADMIN"],
    devices: ["/dev/net/tun:/dev/net/tun"],
    networks,
    restartPolicy: "unless-stopped",
  };

  const ports = instancePorts();
  if (ports.length > 0) spec.ports = ports;

  return spec;
}
