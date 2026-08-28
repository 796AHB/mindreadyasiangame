// Bootstrap. Wires auth routing once the DOM is ready.
import { wireAuth } from "./auth.js";
import { applyTheme, getTheme } from "./theme.js";
import { applyStaticI18n } from "./i18n.js";

applyTheme(getTheme());      // redundant-safe with the inline <head> script
applyStaticI18n();            // render splash/gate in the saved language
wireAuth();
