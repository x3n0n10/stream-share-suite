import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useNavCaps } from "../lib/useNavCaps.js";
import LogoMark from "../components/LogoMark.jsx";
import { IconCheck, IconClose } from "../components/Icons.jsx";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api.js";
import StepWelcome from "./setup/StepWelcome.jsx";
import StepPortRange from "./setup/StepPortRange.jsx";
import StepInstances from "./setup/StepInstances.jsx";
import StepFeatures from "./setup/StepFeatures.jsx";
import StepDatabase from "./setup/StepDatabase.jsx";
import StepExternalAccess from "./setup/StepExternalAccess.jsx";
import StepVpn from "./setup/StepVpn.jsx";
import StepHealthCheck from "./setup/StepHealthCheck.jsx";
import StepDone from "./setup/StepDone.jsx";

// Step ids in display order, for the progress bar only. Each step decides for
// itself where "next" goes (StepVpn skips StepHealthCheck when the VPN is
// off); see each step's own onNext call.
const STEP_ORDER = ["portRange", "instances", "features", "database", "access", "vpn", "health", "done"];

function Progress({ step }) {
  const { t } = useTranslation();
  const current = STEP_ORDER.indexOf(step);

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 px-1">
      {STEP_ORDER.map((id, i) => (
        <div key={id} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-[background-color,color,transform] duration-300 ease-out-smooth ${
              i === current
                ? "scale-110 bg-accent-600 text-white ring-4 ring-accent-500/25"
                : i < current
                  ? "bg-accent-100 text-accent-700 dark:bg-accent-900/40 dark:text-accent-400"
                  : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
            }`}
          >
            {i < current ? (
              <IconCheck className="wizard-check h-3.5 w-3.5" />
            ) : (
              i + 1
            )}
          </span>
          <span
            className={`hidden text-xs sm:inline ${
              i === current ? "font-medium text-slate-900 dark:text-white" : "text-slate-400 dark:text-slate-500"
            }`}
          >
            {t(`setup.steps.${id}`)}
          </span>
          {i < STEP_ORDER.length - 1 && (
            <span className="relative mx-1 h-px w-6 overflow-hidden bg-slate-200 dark:bg-slate-800">
              <span
                className={`absolute inset-0 origin-left bg-accent-500 transition-transform duration-500 ease-out-smooth ${
                  i < current ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Setup() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Closable once instances exist, i.e. not first run (survives refresh/deep link).
  const closable = useNavCaps().hasInstances;
  const [step, setStep] = useState("welcome");
  // The steps actually visited, in order — not a fixed prior-in-display-order
  // lookup, because the sequence itself branches (StepVpn skips StepHealthCheck
  // when the VPN is off). Back has to retrace what really happened, not the
  // display order.
  const [history, setHistory] = useState([]);
  // Which way the last move went, so the new step slides in from the matching side.
  const [direction, setDirection] = useState("forward");
  // Every existing instance, plus any created later in this run via
  // StepInstances's own setInstances calls — every other step reads this
  // same list, which is what makes the whole wizard idempotent rather than
  // "first run only."
  const [instances, setInstances] = useState([]);

  useEffect(() => {
    api.stackInstances().then((r) => setInstances(r.instances));
  }, []);

  function goNext(nextStep) {
    setDirection("forward");
    setHistory((h) => [...h, step]);
    setStep(nextStep);
  }

  function goBack() {
    if (history.length === 0) return;
    setDirection("back");
    setStep(history[history.length - 1]);
    setHistory(history.slice(0, -1));
  }

  const stepProps = {
    instances,
    setInstances,
    onNext: goNext,
    onBack: history.length > 0 ? goBack : undefined,
  };

  return (
    <div className="min-h-dvh px-4 py-8 sm:px-6">
      {closable && (
        <Link
          viewTransition
          to="/settings"
          aria-label={t("setup.close")}
          className="fixed right-4 top-4 z-10 rounded-lg p-2 text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
          style={{ top: "max(1rem, env(safe-area-inset-top))" }}
        >
          <IconClose className="h-5 w-5" />
        </Link>
      )}
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <LogoMark className="wizard-logo mx-auto h-20 w-20" />
        <h1 className="sr-only">{t("setup.title")}</h1>
        {step !== "welcome" && <Progress step={step} />}

        {/* Keyed so each step remounts and replays its entrance animation. */}
        <div key={step} className={`wizard-step wizard-step-${direction}`}>
        {step === "welcome" && <StepWelcome onNext={stepProps.onNext} />}
        {step === "portRange" && <StepPortRange {...stepProps} />}
        {step === "instances" && <StepInstances {...stepProps} />}
        {step === "features" && <StepFeatures {...stepProps} />}
        {step === "database" && <StepDatabase {...stepProps} />}
        {step === "access" && <StepExternalAccess {...stepProps} />}
        {step === "vpn" && <StepVpn {...stepProps} />}
        {step === "health" && <StepHealthCheck {...stepProps} />}
        {step === "done" && <StepDone navigate={navigate} onBack={stepProps.onBack} />}
        </div>
      </div>
    </div>
  );
}
