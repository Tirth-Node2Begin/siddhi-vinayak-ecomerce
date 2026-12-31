export type CrmTheme = "light" | "dark";

export const THEME_KEY = "sv_crm_theme";

/** Runs in <head> before the first paint, so a dark screen doesn't flash white. */
export const themeScript = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch{}`;

/** Remembers the choice on this device. The class itself is changed by the switch. */
export function saveTheme(theme: CrmTheme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // private window or storage turned off: the theme still changes, it just isn't remembered
  }
}
