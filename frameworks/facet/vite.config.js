// facet compiles MoonBit -> JS with `moon build --target js --release`
// (see scripts/build.mjs); Vite then bundles and minifies that output with
// the exact same pipeline as the other frameworks.
import { baseConfig } from '../../shared/vite.base.js';

export default baseConfig('facet', []);
