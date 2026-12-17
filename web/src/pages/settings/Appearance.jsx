import { useTranslation } from "react-i18next";
import Segmented from "../../components/Segmented.jsx";
import LanguagePicker from "../../components/LanguagePicker.jsx";
import { useTheme } from "../../lib/useTheme.js";
import { Field, Section } from "./parts.jsx";

export default function Appearance() {
  const { t } = useTranslation();
  const [theme, , setTheme] = useTheme();
  return (
    <Section title={t("settings.sections.appearance")}>
      <Field label={t("settings.appearance.theme")} as="div">
        <Segmented
          className="self-start"
          value={theme}
          onChange={setTheme}
          options={[
            { id: "light", label: t("settings.appearance.light") },
            { id: "dark", label: t("settings.appearance.dark") },
          ]}
        />
      </Field>
      <Field label={t("language.label")} as="div">
        <LanguagePicker />
      </Field>
    </Section>
  );
}
