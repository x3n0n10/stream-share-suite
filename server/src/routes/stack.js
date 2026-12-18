// The reconciler's HTTP surface: configure components, see what applying
// would do across the whole stack, and apply it as a background job with a
// pollable log.
//
// Two levels, deliberately. The stack-level plan is the one that can be
// trusted with a change that touches several containers, because only it
// knows the order and the cascade. The per-component routes stay for a
// one-off tweak to a single thing.

import { Router } from "express";
import { randomUUID } from "node:crypto";
import { validate, toPublicFields, applyPatch } from "../schema/registry.js";
import {
  getComponentValues,
  saveComponentValues,
  componentId,
  listComponents,
  listComponentHistory,
  getComponentHistoryEntry,
} from "../store/components.js";
import { setSetting, getNumber } from "../store/settings.js";
import {
  getCatalogEntry,
  catalogKinds,
  activeComponents,
  isVpnEnabled,
  VPN_ENABLED_SETTING,
  isCaddyEnabled,
  CADDY_ENABLED_SETTING,
} from "../reconcile/catalog.js";
import {
  planComponent,
  planStack,
  applyPlan,
  applyStack,
  removeOrphan,
  checkForUpdate,
} from "../reconcile/reconciler.js";
import { createJob, appendError, jobLogger, finishJob, getJob, isApplyRunning, setApplyRunning } from "../reconcile/jobs.js";
import { ping, listContainers, DockerError } from "../docker/client.js";
import { getSelfContainerName } from "../docker/self.js";
import {
  instanceUrl,
  instanceContainerName,
  portBand,
  busyBandPorts,
  cacheRoot,
  cacheRootUsers,
  setCacheRoot,
  allocatedPorts,
  reassignOutOfRangeInstances,
  PORT_BAND_WIDTH,
  PORT_BAND_START_SETTING,
} from "../reconcile/instance.js";
import { containerPrefix } from "../reconcile/prefix.js";
import { isPassThrough } from "../reconcile/failover.js";
import { provisionInstance, deprovisionInstance } from "../reconcile/provisioning.js";
import { connectionTarget } from "../reconcile/postgres.js";
import { testConnection } from "../reconcile/database.js";
import { listImportCandidates, importCandidate } from "../reconcile/import.js";
import { fetchFailoverSupport } from "../instanceClient.js";
import { getVersions, invalidateVersions } from "../reconcile/versions.js";
import { isAutoCheckEnabled, lastCheckedAt, withUpdates } from "../updates/check.js";
import { kickUpdateCheck } from "../updates/scheduler.js";
import { SuiteError, UNKNOWN_JOB, kindNotActive, sendError, sendFieldErrors, unknownInstanceKey } from "../errors.js";

function componentOr404(req, res, next) {
  const entry = getCatalogEntry(req.params.kind);
  if (!entry) return sendError(res, 404, new SuiteError("unknown_kind", `Unknown component kind: ${req.params.kind}`, { kind: req.params.kind }));
  req.componentEntry = entry;
  req.componentKey = req.query.key || "";
  next();
}

// Resolves a configured component to the live node the reconciler plans
// against. A kind that is switched off (gluetun with the VPN disabled) is
// configurable but not plannable — planning something that is not part of the
// stack would produce a row nobody asked for.
function activeNode(kind, key = "") {
  return activeComponents().find((node) => node.id === componentId(kind, key)) || null;
}

// A plan's spec carries rendered env values, some of which came from secret
// schema fields — never echo them. The key list is still useful for the UI
// ("this many variables will be set") without reproducing the values.
function redactPlan(plan) {
  if (!plan.spec) return plan;
  const { spec, ...rest } = plan;
  return { ...rest, spec: { ...spec, env: Object.keys(spec.env || {}) } };
}

function dockerFailure(res, err) {
  if (err instanceof DockerError) {
    return sendError(res, err.status && err.status < 500 ? err.status : 502, err);
  }
  throw err;
}

// Runs a plan-shaped operation as a background job, answering immediately.
// Several applies restart the network this very request is being served over,
// so none of them may be a synchronous held-open request.
function startJob(res, label, work) {
  if (isApplyRunning()) {
    return sendError(res, 409, new SuiteError("apply_in_progress", "Another change is still being applied. Wait for it to finish."));
  }
  setApplyRunning(true);
  const job = createJob(label);
  res.status(202).json({ jobId: job.id });

  (async () => {
    try {
      await work(jobLogger(job));
      finishJob(job, null);
    } catch (err) {
      appendError(job, err);
      finishJob(job, err);
    } finally {
      setApplyRunning(false);
      // Whatever the job did, what is running may have changed: the sidebar's
      // versions should reflect it on the next poll, not a minute later.
      invalidateVersions();
    }
  })();
}

export function createStackRouter() {
  const router = Router();

  // Cheap and safe to poll: tells the UI whether to even attempt a plan.
  router.get("/docker/status", async (req, res) => {
    let reachable = false;
    try {
      reachable = await ping();
    } catch {
      reachable = false;
    }
    res.json({ reachable });
  });

  // The name Caddy uses to reach the Suite over Docker's DNS, so an operator
  // can see what the dashboard reverse_proxy will point at. Never throws.
  router.get("/self", async (req, res) => {
    res.json({ containerName: await getSelfContainerName() });
  });

  // What each active component is running, for the sidebar's version block. A
  // lookup that fails only degrades its own row, so this answers even with
  // Docker down; the guard is because Express 4 does not catch async throws.
  router.get("/versions", async (req, res) => {
    try {
      res.json(withUpdates(await getVersions(req.config)));
    } catch (err) {
      sendError(res, 500, new SuiteError("versions_failed", `Could not read versions: ${err.message}`, { detail: err.message }));
    }
  });

  // Which instances run a StreamShare with failover, for the fallback picker.
  // An instance that cannot be reached or times out (not created or still
  // starting) is listed as unreachable, so the picker can say why it cannot be
  // picked yet. One that answers with an HTTP error counts as unsupported.
  router.get("/failover-support", async (req, res) => {
    // Managed only: external slugs share the id space with managed keys.
    // A pass-through instance refuses fallback requests, so it is listed apart and not probed.
    const passThrough = req.config.instances.filter((i) => i.managed && isPassThrough(getComponentValues("instance", i.id))).map((i) => i.id);
    const managed = req.config.instances.filter((i) => i.managed && !passThrough.includes(i.id));
    const answers = await Promise.all(
      managed.map((i) => fetchFailoverSupport(i, { timeoutMs: 3000 }).catch((e) => (e.status === 502 || e.status === 504 ? null : false)))
    );
    const idsWhere = (answer) => managed.filter((_, n) => answers[n] === answer).map((i) => i.id);
    res.json({ supported: idsWhere(true), unreachable: idsWhere(null), passThrough });
  });

  // Runs the update check now instead of waiting for the daily tick. Awaits the
  // run (a few GitHub calls) so the answer says whether it completed.
  router.post("/updates/check", async (req, res) => {
    if (!isAutoCheckEnabled()) {
      return sendError(res, 409, new SuiteError("update_checks_off", "Automatic update checks are off. Turn them on and save first."));
    }
    const result = await kickUpdateCheck();
    res.json({ checkedAt: lastCheckedAt(), complete: !!result && result.checkedAt === result.attemptedAt });
  });

  // Stack-wide settings. The VPN toggle and the instance port range start are
  // the only two actually settable here — the data path, and the container
  // prefix, are environment variables the operator sets once in compose
  // (SUITE_DATA_DIR, SUITE_CONTAINER_PREFIX) and are never editable here for
  // the same reason they are never asked for twice: a UI override would just
  // be retyping the same string the compose file already carries. A path
  // that is set but unreachable still surfaces — as
  // an "incomplete" row on the component that needs it, from catalog.js's
  // readiness check, which is where a wrong value actually has a consequence
  // worth explaining. containerPrefix is included read-only so the UI can
  // preview a container's default name without guessing at a value only the
  // environment actually knows.
  function stackSettings() {
    return {
      vpnEnabled: isVpnEnabled(),
      caddyEnabled: isCaddyEnabled(),
      containerPrefix: containerPrefix(),
      instancePortStart: portBand().first,
      cacheRoot: cacheRoot(),
      cacheRootUsers: cacheRootUsers().map(({ key, values }) => values.displayName || key),
    };
  }

  // The last port the band can start at and still fit PORT_BAND_WIDTH slots
  // below 65535.
  const MAX_PORT_BAND_START = 65535 - (PORT_BAND_WIDTH - 1);

  router.get("/settings", (req, res) => {
    res.json(stackSettings());
  });

  // For the setup wizard's "default range is taken" warning. Docker being
  // unreachable isn't this check's problem to report, so it answers "none busy".
  router.get("/port-check", async (req, res) => {
    const band = portBand();
    let busy = [];
    try {
      busy = busyBandPorts(await listContainers(), band);
    } catch {
      // Docker unreachable: report nothing busy.
    }
    res.json({ ...band, busy });
  });

  router.put("/settings", (req, res) => {
    if (typeof req.body?.vpnEnabled === "boolean") {
      setSetting(VPN_ENABLED_SETTING, req.body.vpnEnabled ? "true" : "false");
    }
    if (typeof req.body?.caddyEnabled === "boolean") {
      setSetting(CADDY_ENABLED_SETTING, req.body.caddyEnabled ? "true" : "false");
    }
    if (req.body?.instancePortStart !== undefined) {
      const start = Number(req.body.instancePortStart);
      if (!Number.isInteger(start) || start < 1 || start > MAX_PORT_BAND_START) {
        return sendError(
          res,
          400,
          new SuiteError(
            "port_start_invalid",
            `Instance port range start must be a whole number between 1 and ${MAX_PORT_BAND_START}.`,
            { max: MAX_PORT_BAND_START },
          ),
        );
      }
      try {
        reassignOutOfRangeInstances({ first: start, last: start + PORT_BAND_WIDTH - 1 });
      } catch (err) {
        return sendError(res, 400, err);
      }
      setSetting(PORT_BAND_START_SETTING, start);
    }
    if (typeof req.body?.cacheRoot === "string") {
      const root = req.body.cacheRoot.trim();
      if (root && !root.startsWith("/")) {
        return sendError(res, 400, new SuiteError("cache_root_invalid", "The cache folder must be an absolute path on the Docker host, like /mnt/cache."));
      }
      setCacheRoot(root, { keepExisting: req.body.keepExisting === true });
    }
    res.json(stackSettings());
  });

  // Every kind the Suite knows about, and whether it is currently part of the
  // stack. The UI needs both: a switched-off kind still has a form.
  router.get("/components", (req, res) => {
    const active = new Set(activeComponents().map((node) => node.kind));
    res.json({
      components: catalogKinds().map((kind) => {
        const entry = getCatalogEntry(kind);
        return {
          kind,
          label: entry.label,
          description: entry.description,
          active: active.has(kind),
        };
      }),
    });
  });

  router.get("/components/:kind", componentOr404, (req, res) => {
    const { schema, label, description } = req.componentEntry;
    const values = getComponentValues(req.params.kind, req.componentKey);
    res.json({
      kind: req.params.kind,
      key: req.componentKey,
      label,
      description,
      active: !!activeNode(req.params.kind, req.componentKey),
      fields: toPublicFields(schema, values),
    });
  });

  router.put("/components/:kind", componentOr404, (req, res) => {
    // Instances have their own routes, which check the key and the port; this
    // one would save an unknown key or a clashing port without a word.
    if (req.params.kind === "instance") {
      return sendError(res, 400, new SuiteError("instance_edit_route", "Edit an instance through /api/stack/instances/:key."));
    }
    const { schema } = req.componentEntry;
    const existing = getComponentValues(req.params.kind, req.componentKey);
    const next = applyPatch(schema, existing, req.body || {});

    const errors = validate(schema, next);
    if (errors.length > 0) return sendFieldErrors(res, errors, req.params.kind);

    // gluetun's control server needs an auth role configured at all (see
    // renderGluetunSpec) — generated once, on the first save that gives
    // gluetun any real values, and kept stable under a key the schema
    // doesn't declare (same convention as an instance's generated _apiKey).
    if (req.params.kind === "gluetun" && !next._controlServerApiKey) {
      next._controlServerApiKey = randomUUID();
    }

    saveComponentValues(req.params.kind, next, req.componentKey);
    res.json({ fields: toPublicFields(schema, next) });
  });

  // Past versions of this component's stored values, newest first — never
  // the raw config_json (which can hold secrets), same write-only convention
  // as the component's *current* values, which are also only ever projected
  // through toPublicFields.
  router.get("/components/:kind/history", componentOr404, (req, res) => {
    const entries = listComponentHistory(req.params.kind, req.componentKey);
    res.json({ history: entries });
  });

  // Restoring is just another save of the values from that point in time —
  // it does not touch Docker. Like any other edit, the operator sees the
  // resulting plan (almost always "recreate") and applies it the normal way.
  router.post("/components/:kind/history/:id/restore", componentOr404, (req, res) => {
    const entry = getComponentHistoryEntry(Number(req.params.id));
    if (!entry || entry.kind !== req.params.kind || entry.key !== req.componentKey) {
      return sendError(res, 404, new SuiteError("unknown_history_entry", "Unknown history entry"));
    }

    const { schema } = req.componentEntry;
    const values = JSON.parse(entry.config_json);
    saveComponentValues(req.params.kind, values, req.componentKey);
    res.json({ fields: toPublicFields(schema, values) });
  });

  // The whole stack, ordered, with the cascade applied. Read-only and
  // side-effect-free, so the frontend can call it on every load of the page.
  router.get("/plan", async (req, res) => {
    try {
      const { plans, summary } = await planStack();
      res.json({ plans: plans.map(redactPlan), summary, vpnEnabled: isVpnEnabled() });
    } catch (err) {
      dockerFailure(res, err);
    }
  });

  router.post("/apply", async (req, res) => {
    let plans;
    try {
      ({ plans } = await planStack());
    } catch (err) {
      return dockerFailure(res, err);
    }

    startJob(res, "stack", (log) => applyStack(plans, { log }));
  });

  // Read-only single-component plan, for the per-component card.
  router.get("/components/:kind/plan", componentOr404, async (req, res) => {
    const node = activeNode(req.params.kind, req.componentKey);
    if (!node) {
      return sendError(res, 409, kindNotActive(req.params.kind));
    }

    const values = getComponentValues(req.params.kind, req.componentKey);
    const errors = validate(node.schema, values);
    if (errors.length > 0) return sendFieldErrors(res, errors, req.params.kind, { incomplete: true });

    try {
      const plan = await planComponent(node, await node.render(values, node.key));
      res.json(redactPlan(plan));
    } catch (err) {
      dockerFailure(res, err);
    }
  });

  router.post("/components/:kind/apply", componentOr404, async (req, res) => {
    const node = activeNode(req.params.kind, req.componentKey);
    if (!node) {
      return sendError(res, 409, kindNotActive(req.params.kind));
    }

    const values = getComponentValues(req.params.kind, req.componentKey);
    const errors = validate(node.schema, values);
    if (errors.length > 0) return sendFieldErrors(res, errors, req.params.kind);

    const takeover = !!req.body?.takeover;

    startJob(res, req.params.kind, async (log) => {
      const plan = await planComponent(node, await node.render(values, node.key));
      log(`Plan: ${plan.action}.`, { code: "plan_action", params: { action: plan.action } });
      await applyPlan(plan, { log, takeover });
    });
  });

  // Pulls this component's own already-configured image and recreates it
  // only if that actually produced different content — see checkForUpdate.
  // Same shape as /apply (job-based, componentOr404 gives it the ?key=
  // convention for free, so this works for an instance without any special
  // casing), deliberately a separate action rather than folded into /apply:
  // planStack()/plan is called on every page load and must stay side-effect-
  // free, so a network pull can never be something that happens implicitly.
  router.post("/components/:kind/pull", componentOr404, async (req, res) => {
    const node = activeNode(req.params.kind, req.componentKey);
    if (!node) {
      return sendError(res, 409, kindNotActive(req.params.kind));
    }

    const values = getComponentValues(req.params.kind, req.componentKey);
    const errors = validate(node.schema, values);
    if (errors.length > 0) return sendFieldErrors(res, errors, req.params.kind);

    startJob(res, req.params.kind, async (log) => {
      await checkForUpdate(node, await node.render(values, node.key), { log });
    });
  });

  // --- instances ------------------------------------------------------------
  //
  // Instances are the first kind of which there can be several, so unlike the
  // singletons they need creating and removing rather than only configuring.

  // The same pull as /components/:kind/pull for every instance, one after another in one job.
  // Other kinds (VPN, Caddy, ...) stay separate on purpose. One instance
  // failing doesn't stop the rest; the job fails at the end if any did.
  router.post("/instances/pull-all", (req, res) => {
    const nodes = activeComponents().filter((node) => node.kind === "instance");
    startJob(res, "instance", async (log) => {
      const failed = [];
      for (const node of nodes) {
        log(`Updating ${node.label}...`, { code: "instance_updating", params: { name: node.label } });
        try {
          const values = getComponentValues("instance", node.key);
          const errors = validate(node.schema, values);
          if (errors.length > 0) throw new Error(`invalid configuration (${errors.map((e) => e.key).join(", ")})`);
          await checkForUpdate(node, await node.render(values, node.key), { log });
        } catch (err) {
          log(`${node.label}: ${err.message}`, { code: "instance_update_failed", params: { name: node.label, error: err.message } });
          failed.push(node.label);
        }
      }
      if (failed.length > 0) {
        throw new SuiteError("instances_update_failed", `Some instances could not be updated: ${failed.join(", ")}`, { names: failed.join(", ") });
      }
    });
  });

  router.get("/instances", (req, res) => {
    res.json({
      instances: listComponents("instance").map((row) => {
        const values = JSON.parse(row.config_json);
        return {
          key: row.key,
          displayName: values.displayName || row.key,
          containerName: instanceContainerName(row.key, values),
          port: Number(values.port) || null,
          // Computed, never typed — see reconcile/instance.js.
          url: instanceUrl(row.key, values),
          publicBaseUrl: values.publicBaseUrl || null,
          databaseName: values._dbName || null,
          passThrough: isPassThrough(values),
        };
      }),
      portBand: portBand(),
    });
  });

  router.post("/instances", (req, res) => {
    const { schema } = getCatalogEntry("instance");
    const values = applyPatch(schema, {}, req.body || {});

    const errors = validate(schema, values);
    if (errors.length > 0) return sendFieldErrors(res, errors, "instance");

    try {
      const { key, port } = provisionInstance(values);
      res.status(201).json({ key, port });
    } catch (err) {
      sendError(res, 409, err);
    }
  });

  // Editing an existing instance. Its own dedicated route rather than the
  // generic PUT /components/:kind?key= every other component uses, because a
  // manually overridden port needs one check nothing else does: does it clash
  // with a port some other instance already has. allocatedPorts(exceptKey)
  // exists for exactly this — see reconcile/instance.js — the generic route
  // has no way to know it should be called.
  router.put("/instances/:key", (req, res) => {
    const key = req.params.key;
    if (listComponents("instance").every((row) => row.key !== key)) {
      return sendError(res, 404, unknownInstanceKey(key));
    }

    const { schema } = getCatalogEntry("instance");
    const existing = getComponentValues("instance", key);
    const next = applyPatch(schema, existing, req.body || {});

    const errors = validate(schema, next);
    if (errors.length > 0) return sendFieldErrors(res, errors, "instance");

    const port = Number(next.port);
    if (Number.isFinite(port) && port > 0) {
      const clashingKey = allocatedPorts({ exceptKey: key }).get(port);
      if (clashingKey) {
        return sendFieldErrors(
          res,
          [
            {
              key: "port",
              code: "port_in_use",
              message: `Port ${port} is already used by ${clashingKey}.`,
              params: { port, instance: clashingKey },
            },
          ],
          "instance",
        );
      }
    }

    saveComponentValues("instance", next, key);
    res.json({ fields: toPublicFields(schema, next) });
  });

  // Copies this instance's own Xtream username/password into its authUser/
  // authPassword — the same one-time copy the add-instance wizard's "Use my
  // provider credentials" option does at creation, made repeatable after the
  // fact. Entirely server-side: authPassword is a secret field the browser
  // never sees (see toPublicFields), so there is no other way to offer this
  // once an instance already exists.
  router.post("/instances/:key/use-provider-credentials", (req, res) => {
    const key = req.params.key;
    if (listComponents("instance").every((row) => row.key !== key)) {
      return sendError(res, 404, unknownInstanceKey(key));
    }

    const { schema } = getCatalogEntry("instance");
    const existing = getComponentValues("instance", key);
    if (existing.providerType !== "xtream") {
      return sendError(res, 400, new SuiteError("xtream_only", "Only an Xtream instance has provider credentials to use."));
    }

    const next = {
      ...existing,
      authMode: "basic",
      authUser: existing.xtreamUser,
      authPassword: existing.xtreamPassword,
    };
    saveComponentValues("instance", next, key);
    res.json({ fields: toPublicFields(schema, next) });
  });

  // Removing an instance stops and removes its own container as part of the
  // same job — see deprovisionInstance for why that has to happen before the
  // database is touched. The database is a separate decision and is kept
  // unless dropDatabase is asked for outright.
  router.post("/instances/:key/remove", (req, res) => {
    const key = req.params.key;
    if (listComponents("instance").every((row) => row.key !== key)) {
      return sendError(res, 404, unknownInstanceKey(key));
    }

    const dropData = req.body?.dropDatabase === true;
    startJob(res, `remove ${key}`, (log) => deprovisionInstance(key, { dropData, log }));
  });

  // Proves the administrator credentials work before an instance depends on
  // them, the same way the instance form's connection test does.
  router.post("/database/test", async (req, res) => {
    const values = getComponentValues("postgres");
    const target = connectionTarget(values);
    if (!target.host) {
      return sendError(res, 400, new SuiteError("no_database_host", "No database host is configured yet."), { ok: false });
    }
    res.json(await testConnection(target));
  });

  // --- import from running containers ----------------------------------------
  //
  // Distinct from Adopt: adopting a container only ever means "leave it
  // running, untouched" and never fills in the Suite's own configuration for
  // it. Import actually reads a real container's env, image and networks and
  // turns that into stored configuration — see reconcile/import.js. Neither
  // one ever touches the container itself.

  router.get("/import/candidates", async (req, res) => {
    try {
      res.json({ candidates: await listImportCandidates() });
    } catch (err) {
      dockerFailure(res, err);
    }
  });

  router.post("/import", async (req, res) => {
    const containerId = String(req.body?.containerId || "");
    const kind = String(req.body?.kind || "");
    if (!containerId || !kind) {
      return sendError(res, 400, new SuiteError("container_and_kind_required", "containerId and kind are required"));
    }

    try {
      const result = await importCandidate(containerId, kind, { overwrite: !!req.body?.overwrite });
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof DockerError) return dockerFailure(res, err);
      sendError(res, 409, err);
    }
  });

  // Removing an orphan is its own action, never part of an apply — the
  // reconciler does not destroy containers it can no longer describe unless
  // asked to in as many words.
  router.post("/orphans/remove", (req, res) => {
    const containerId = String(req.body?.containerId || "");
    if (!containerId) return sendError(res, 400, new SuiteError("container_id_required", "containerId is required"));

    startJob(res, "orphan", (log) => removeOrphan(containerId, { log }));
  });

  router.get("/jobs/:jobId", (req, res) => {
    const job = getJob(req.params.jobId);
    if (!job) return sendError(res, 404, UNKNOWN_JOB);
    res.json(job);
  });

  return router;
}
