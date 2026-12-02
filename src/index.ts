import { run } from './action.js';
import { setFailed } from './github.js';

run().catch((error: unknown) => {
  setFailed(error instanceof Error ? error.message : String(error));
});
