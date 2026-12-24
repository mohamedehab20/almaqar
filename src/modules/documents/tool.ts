/**
 * PDF-OS: a browser-only PDF editor (read, annotate, sign, merge, compress, convert, OCR in English).
 * Its files are copied as-is into public/tools/pdf-os (app.js is minified; licences.txt must stay with it).
 * The proxy skips /tools/ so its .wasm, .mjs and .json files are served untouched.
 * Not available here: its "Ask" feature (needs Claude); its look settings are kept in the browser only.
 */
export const PDF_OS_URL = "/tools/pdf-os/index.html";
