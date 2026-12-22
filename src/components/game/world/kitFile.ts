let file: Promise<ArrayBuffer> | null = null;

/**
 * Downloads the model kit once. Apart from `kit.ts` so the shell can start it
 * without loading three.js: the kit then arrives alongside the scene's code
 * instead of after it.
 */
export function fetchKit() {
    if (!file) {
        // Bundled, so the file gets a content hash and the site's base path.
        file = fetch(new URL("../assets/kit.glb", import.meta.url)).then((response) => {
            if (!response.ok) throw new Error(`The model kit did not load (${response.status})`);
            return response.arrayBuffer();
        });
        // The canvas reports a failure when it awaits this; until then it is not unhandled.
        file.catch(() => {});
    }
    return file;
}
