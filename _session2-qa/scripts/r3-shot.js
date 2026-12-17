'use strict';
const { open, closeBrowser } = require('./r3lib');
(async () => {
  try {
    for (const [w, h] of [[1920, 1080], [1180, 820]]) {
      const { ctx, page } = await open({ width: w, height: h });
      await page.waitForTimeout(900);
      await page.screenshot({ path: `C:/Users/User/AppData/Local/Temp/claude/s/200199292220/scratchpad/qa/r3-start-${w}.png` });
      await ctx.close();
    }
  } finally { await closeBrowser(); }
})();
