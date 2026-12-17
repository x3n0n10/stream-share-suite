import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FIELD } from "./common.jsx";
import { api } from "../lib/api.js";
import { useLatestSearch } from "../lib/useLatestSearch.js";

// The health-check wizard's channel search, in the shape the picker uses.
async function searchHealthCheckChannels(instanceKey, query) {
  const { results } = await api.healthCheckChannels(instanceKey, query);
  return (results || []).map((r) => ({ id: r.StreamID, name: r.Name, category: r.Category }));
}

// A stream-ID text field that also offers search-as-you-type suggestions
// from an instance's own channel index (see the health-check spec) — shared
// by the setup wizard's health-check step and the Stack page's instance edit
// form, so the debounce/stale-response guard/dismiss logic lives in exactly
// one place rather than being duplicated (and re-bugged) per call site.
//
// Stays a fully working plain text field with no dropdown when instanceKey
// is missing (e.g. the "add instance" form, before the instance exists) or
// the search itself fails — api.healthCheckChannels never throws in a way
// that should block typing, it just means no suggestions.
//
// A picked suggestion fills the field with "<StreamID>.ts", matching the
// extension stream-share's own examples use for a probe channel id.
//
// Other pickers reuse the same field through three optional props:
//   search(query)  -> Promise<[{ id, name, category? }]>, instead of the
//                     health-check channel search
//   pickValue(m)   -> the text a pick puts in the field (default "<id>.ts")
//   onPick(m)      -> called after a pick, so the caller can keep the id
//   readOnly       -> show the value locked (no typing, no suggestions)
export default function ChannelSearchInput({
  instanceKey,
  value,
  onChange,
  placeholder,
  autoFocus,
  search,
  pickValue,
  onPick,
  readOnly,
  hideCaption,
}) {
  const { t } = useTranslation();
  const [pickedCaption, setPickedCaption] = useState("");
  const { results: suggestions, run, clear } = useLatestSearch(
    async (query) => {
      try {
        return await (search ? search(query) : searchHealthCheckChannels(instanceKey, query));
      } catch (err) {
        console.warn(`Channel search failed for ${instanceKey}:`, err.message);
        return [];
      }
    },
    { delay: 300, min: 1 },
  );

  function handleChange(next) {
    onChange(next);
    setPickedCaption("");
    run(instanceKey ? next : ""); // "" clears suggestions
  }

  function pick(match) {
    clear();
    onChange(pickValue ? pickValue(match) : `${match.id}.ts`);
    setPickedCaption(match.category ? `${match.category} — ${match.name}` : match.name);
    onPick?.(match);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <input
          className={readOnly ? `${FIELD} opacity-70` : FIELD}
          type="text"
          readOnly={readOnly}
          value={value ?? ""}
          onChange={(e) => handleChange(e.target.value)}
          // preventDefault on the suggestion button's mousedown (below) stops
          // this blur from ever firing on a pick, so closing here can be
          // immediate — no timing hack needed for "click a suggestion" to
          // still work (compare ProviderCombobox.jsx, same pattern).
          onBlur={clear}
          onKeyDown={(e) => {
            if (e.key === "Escape") clear();
          }}
          placeholder={placeholder}
          autoComplete="off"
          autoFocus={autoFocus}
        />
        {suggestions.length > 0 && (
          <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {suggestions.map((match, i) => (
              <li key={`${match.id}-${i}`}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(match)}
                  className="flex w-full flex-col items-start gap-0.5 px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="text-slate-900 dark:text-white">
                    {match.category ? `${match.category} — ` : ""}
                    {match.name}
                  </span>
                  <span className="text-xs text-slate-400">{match.id}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {pickedCaption && !hideCaption && (
        <span className="text-xs text-slate-500 dark:text-slate-400">{t("channelSearch.selected", { caption: pickedCaption })}</span>
      )}
    </div>
  );
}
