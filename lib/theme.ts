/**
 * Modo claro / oscuro. La preferencia («system», «light» o «dark») se guarda en
 * este navegador (localStorage `fc-theme`); «system» sigue al sistema. El
 * script THEME_SCRIPT la aplica antes de pintar (sin destello) poniendo
 * `data-theme` en <html>; ThemePicker (Ajustes) la cambia.
 */
export type ThemePref = "system" | "light" | "dark";

export const THEME_KEY = "fc-theme";

export const THEME_SCRIPT = `(function(){try{var m=matchMedia("(prefers-color-scheme: dark)");var a=function(){var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t!=="light"&&m.matches);document.documentElement.dataset.theme=d?"dark":"light"};a();m.addEventListener("change",a);window.__fcApplyTheme=a}catch(e){}})()`;
