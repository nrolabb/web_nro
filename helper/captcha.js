const crypto = require("crypto");

// Loại bỏ các ký tự dễ nhìn nhầm: 0, O, 1, I, l
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;
const TTL_MS = 5 * 60 * 1000; // 5 phút
const MAX_STORE_SIZE = 5000;

const COLORS = ["#ffcc00", "#ff9f1c", "#38bdf8", "#f8fafc", "#fde047", "#fb923c", "#67e8f9"];

const captchaStore = new Map();

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of captchaStore) {
    if (entry.expiresAt <= now) {
      captchaStore.delete(id);
    }
  }
}, 60_000);
cleanupTimer.unref();

function randomCode(length = CODE_LENGTH) {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CHARSET[crypto.randomInt(CHARSET.length)];
  }
  return code;
}

function buildCaptchaSvg(code) {
  const width = 160;
  const height = 48;

  const noiseCurves = [];
  for (let i = 0; i < 5; i++) {
    const x1 = crypto.randomInt(0, 30);
    const y1 = crypto.randomInt(4, height - 4);
    const cx = crypto.randomInt(40, width - 40);
    const cy = crypto.randomInt(0, height);
    const x2 = crypto.randomInt(width - 30, width);
    const y2 = crypto.randomInt(4, height - 4);
    const color = COLORS[crypto.randomInt(COLORS.length)];
    noiseCurves.push(
      `<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" stroke="${color}" stroke-opacity="0.28" stroke-width="1.4" fill="none" />`
    );
  }

  const noiseDots = [];
  for (let i = 0; i < 32; i++) {
    const cx = crypto.randomInt(4, width - 4);
    const cy = crypto.randomInt(4, height - 4);
    const r = (crypto.randomInt(8, 18) / 10).toFixed(1);
    const color = COLORS[crypto.randomInt(COLORS.length)];
    noiseDots.push(
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="0.35" />`
    );
  }

  const chars = [];
  const step = Math.floor((width - 28) / code.length);
  for (let i = 0; i < code.length; i++) {
    const x = 18 + i * step + crypto.randomInt(-3, 4);
    const y = 31 + crypto.randomInt(-4, 5);
    const rotate = crypto.randomInt(-20, 21);
    const fontSize = crypto.randomInt(23, 28);
    const color = COLORS[crypto.randomInt(COLORS.length)];
    chars.push(
      `<text x="0" y="0" transform="translate(${x}, ${y}) rotate(${rotate})" fill="${color}" font-size="${fontSize}" font-weight="800" font-family="Consolas, 'Courier New', monospace" letter-spacing="1">${code[i]}</text>`
    );
  }

  const overlayLines = [];
  for (let i = 0; i < 2; i++) {
    const y1 = crypto.randomInt(8, height - 8);
    const y2 = crypto.randomInt(8, height - 8);
    const color = COLORS[crypto.randomInt(COLORS.length)];
    overlayLines.push(
      `<line x1="6" y1="${y1}" x2="${width - 6}" y2="${y2}" stroke="${color}" stroke-opacity="0.35" stroke-width="1.2" />`
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient></defs>`,
    `<rect width="100%" height="100%" rx="10" fill="url(#bg)"/>`,
    ...noiseCurves,
    ...noiseDots,
    ...chars,
    ...overlayLines,
    `</svg>`,
  ].join("");
}

function evictIfNeeded() {
  if (captchaStore.size < MAX_STORE_SIZE) return;
  const now = Date.now();
  for (const [id, entry] of captchaStore) {
    if (entry.expiresAt <= now) {
      captchaStore.delete(id);
    }
  }
  while (captchaStore.size >= MAX_STORE_SIZE) {
    const oldestKey = captchaStore.keys().next().value;
    if (!oldestKey) break;
    captchaStore.delete(oldestKey);
  }
}

function createCaptcha() {
  evictIfNeeded();
  const captchaId = crypto.randomBytes(16).toString("hex");
  const code = randomCode();
  captchaStore.set(captchaId, {
    code,
    expiresAt: Date.now() + TTL_MS,
  });

  const svg = buildCaptchaSvg(code);
  const image = `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  return { captchaId, image };
}

function verifyCaptcha(captchaId, userInput) {
  if (typeof captchaId !== "string" || !/^[a-f0-9]{32}$/.test(captchaId)) {
    return {
      valid: false,
      reason: "invalid",
      message: "Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng nhập mã mới!",
    };
  }

  const entry = captchaStore.get(captchaId);
  if (!entry) {
    return {
      valid: false,
      reason: "expired",
      message: "Mã xác thực đã hết hạn hoặc đã được sử dụng. Vui lòng nhập mã mới!",
    };
  }

  // Dùng một lần để chống thử lại nhiều lần / replay
  captchaStore.delete(captchaId);

  if (Date.now() > entry.expiresAt) {
    return {
      valid: false,
      reason: "expired",
      message: "Mã xác thực đã hết hạn. Vui lòng nhập mã mới!",
    };
  }

  const answer = typeof userInput === "string" ? userInput.trim().toUpperCase() : "";
  if (answer.length !== entry.code.length) {
    return {
      valid: false,
      reason: "mismatch",
      message: "Mã xác thực không chính xác. Vui lòng thử lại!",
    };
  }

  const expectedBuf = Buffer.from(entry.code, "utf8");
  const actualBuf = Buffer.from(answer, "utf8");
  if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return {
      valid: false,
      reason: "mismatch",
      message: "Mã xác thực không chính xác. Vui lòng thử lại!",
    };
  }

  return { valid: true };
}

module.exports = {
  createCaptcha,
  verifyCaptcha,
};
