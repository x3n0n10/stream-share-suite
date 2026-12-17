import { createContext, useContext, useEffect, useState } from "react";

export const ThemeContext = createContext(["dark", () => {}]);
// Read the app-wide theme (state lives in App via useThemeState).
export const useTheme = () => useContext(ThemeContext);

export function useThemeState() {
  const [theme, setTheme] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored === "light" || stored === "dark") return stored;
    return "dark";
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
    // Browser bars follow the app theme, not the OS one.
    // Runs after the .dark toggle above, so the token already holds this theme's value.
    const ground = getComputedStyle(document.documentElement).getPropertyValue("--ground-solid").trim();
    if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));
  return [theme, toggle, setTheme];
}
