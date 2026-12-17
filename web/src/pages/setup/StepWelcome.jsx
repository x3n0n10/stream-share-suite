import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, Button } from "../../components/common.jsx";
import { api } from "../../lib/api.js";

const HIGHLIGHTS = ["instances", "caching", "external", "vpn"];

function Tick({ checked, onChange, label, help, delay }) {
  return (
    <label style={{ "--d": delay }} className="wizard-rise flex cursor-pointer gap-3 rounded-lg px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-accent-600 focus:ring-accent-500"
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-sm text-slate-800 dark:text-slate-100">{label}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{help}</span>
      </span>
    </label>
  );
}

export default function StepWelcome({ extras, onNext }) {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState(extras);
  const [ports, setPorts] = useState(null); // { first, last, busy } once checked

  useEffect(() => {
    api.stackPortCheck().then((r) => {
      setPorts(r);
      if (r.busy.length) setTicks((prev) => ({ ...prev, ports: true }));
    }, () => {});
  }, []);

  return (
    <Card className="p-6 text-center">
      <h2 className="wizard-rise text-base font-semibold text-slate-900 dark:text-white">{t("setup.welcome.title")}</h2>
      <p style={{ "--d": "60ms" }} className="wizard-rise mx-auto mt-2 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("setup.welcome.intro")}
      </p>

      <ul className="mx-auto mt-5 flex max-w-md flex-col gap-2 text-left text-sm text-slate-600 dark:text-slate-300">
        {HIGHLIGHTS.map((id, i) => (
          <li key={id} style={{ "--d": `${140 + i * 60}ms` }} className="wizard-rise flex gap-2">
            <span className="mt-0.5 text-accent-500">•</span>
            <span>{t(`setup.welcome.highlights.${id}`)}</span>
          </li>
        ))}
      </ul>

      <div className="mx-auto mt-6 max-w-md text-left">
        <h3 style={{ "--d": "400ms" }} className="wizard-rise text-sm font-semibold text-slate-900 dark:text-white">
          {t("setup.welcome.needTitle")}
        </h3>
        <p style={{ "--d": "420ms" }} className="wizard-rise mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t("setup.welcome.needIntro")}
        </p>
        <div className="-mx-3 mt-2 flex flex-col">
          <Tick
            delay="460ms"
            checked={ticks.ports}
            onChange={(ports) => setTicks((prev) => ({ ...prev, ports }))}
            label={t("setup.welcome.needPorts")}
            help={
              ports?.busy.length
                ? t("setup.welcome.portsBusy", { ports: ports.busy.join(", ") })
                : ports && t("setup.welcome.needPortsHelp", { first: ports.first, last: ports.last })
            }
          />
          <Tick
            delay="500ms"
            checked={ticks.database}
            onChange={(database) => setTicks((prev) => ({ ...prev, database }))}
            label={t("setup.welcome.needDb")}
            help={t("setup.welcome.needDbHelp")}
          />
        </div>
      </div>

      <div style={{ "--d": "560ms" }} className="wizard-rise mt-5 flex items-center justify-center gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
        <Button tone="accent" onClick={() => onNext(ticks)}>
          {t("setup.welcome.start")}
        </Button>
      </div>
    </Card>
  );
}
