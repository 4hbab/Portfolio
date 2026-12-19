import { publicPath } from "@/lib/site";

/**
 * The visitor's choice between the 3D tour and the classic page, remembered
 * so "skip to classic" sticks. The tour lives at the site root and the classic
 * page at /classic/.
 */
export const VIEW_KEY = "portfolio:view";
export const SOUND_KEY = "portfolio:sound";

export const classicHref = publicPath("/classic/");
export const gameHref = publicPath("/");

export function rememberView(view: "classic" | "game") {
    try {
        localStorage.setItem(VIEW_KEY, view);
    } catch {
        // Storage can be unavailable (private mode, blocked cookies); the link still works.
    }
}

/**
 * Inline, before first paint on the tour page: a visitor who chose the
 * classic view goes straight there instead of seeing the title screen flash.
 * `?play` always opens the tour.
 */
export const classicRedirectScript = `try{if(localStorage.getItem(${JSON.stringify(VIEW_KEY)})==="classic"&&!/[?&]play\\b/.test(location.search)){location.replace(${JSON.stringify(classicHref)})}}catch(e){}`;
