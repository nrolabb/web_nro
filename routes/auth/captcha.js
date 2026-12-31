const rateLimit = require("../../middleware/rate-limit");
const { createCaptcha } = require("../../helper/captcha");

module.exports = {
  name: "auth/captcha",
  method: "get",
  middleware: [rateLimit({ name: "captcha", windowMs: 60 * 1000, max: 30 })],
  run: async ({ res }) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const { captchaId, image } = createCaptcha();
    return res.json({
      error: false,
      captchaId,
      image,
    });
  },
};
