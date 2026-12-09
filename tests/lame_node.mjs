// Charge l'encodeur MP3 de l'app (lamejs, fichier minifié) dans Node, comme le navigateur le fait via <script>.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = {}; ctx.self = ctx; ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../node_modules/lamejs/lame.min.js', import.meta.url), 'utf8'), ctx);
export default ctx.lamejs;
