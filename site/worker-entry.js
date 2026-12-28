import wasm from "./server.wasm";
import { createWorker } from "./blood-worker.js";
export default createWorker(wasm);
