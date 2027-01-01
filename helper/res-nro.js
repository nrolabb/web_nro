const fs = require('fs');
const path = require('path');

const THUMBNAIL_DIR = path.join(__dirname, '..', 'views', 'res_nro', 'thumbnail');
const IMAGE_EXTS = new Set(['png', 'gif', 'webp', 'jpg', 'jpeg', 'svg']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'ogv']);
const SUPPORTED_EXTS = new Set([...IMAGE_EXTS, ...VIDEO_EXTS]);
const AUTO_DETECT_EXTS = ['mp4', 'webm', 'gif', 'png', 'webp', 'jpg', 'jpeg', 'mov', 'ogv'];

const CATEGORIES = [
  { key: 'all', label: 'Tất cả' },
  { key: 'skin', label: 'Skin' },
  { key: 'aura', label: 'Aura' },
  { key: 'pet', label: 'Pet' },
  { key: 'effect', label: 'Effect' },
  { key: 'khac', label: 'Khác' }
];

const VALID_CATEGORY_KEYS = new Set(['skin', 'aura', 'pet', 'effect', 'khac']);

const CATEGORY_MAP = CATEGORIES.reduce((acc, c) => {
  acc[c.key] = c.label;
  return acc;
}, {});

function normalizeCategory(category) {
  const key = String(category || 'khac').trim().toLowerCase();
  if (key === 'cai-trang') return 'skin';
  if (key === 'hieu-ung') return 'effect';
  return VALID_CATEGORY_KEYS.has(key) ? key : 'khac';
}

let tablesEnsured = false;
let ensurePromise = null;

function listThumbnailFileMap() {
  const map = new Map();
  try {
    const entries = fs.readdirSync(THUMBNAIL_DIR);
    for (const file of entries) {
      map.set(file.toLowerCase(), file);
    }
  } catch (_) {}
  return map;
}

function parseThumbnailInput(thumbnail) {
  const raw = String(thumbnail ?? '').trim();
  if (!raw) return { base: 'default', ext: null };
  const extMatch = raw.match(/\.([a-zA-Z0-9]+)$/);
  if (extMatch && SUPPORTED_EXTS.has(extMatch[1].toLowerCase())) {
    const ext = extMatch[1].toLowerCase();
    const base = raw.slice(0, -extMatch[0].length).replace(/[^a-zA-Z0-9_-]/g, '');
    return { base: base || 'default', ext };
  }
  const base = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  return { base: base || 'default', ext: null };
}

function sanitizeThumbnailId(thumbnail) {
  const { base } = parseThumbnailInput(thumbnail);
  return base;
}

function sanitizeThumbnailValue(thumbnail) {
  const { base, ext } = parseThumbnailInput(thumbnail);
  if (base === 'default') return 'default';
  return ext ? `${base}.${ext}` : base;
}

function resolveThumbnail(thumbnail, fileMap) {
  const { base, ext } = parseThumbnailInput(thumbnail);
  if (base === 'default') {
    return {
      id: 'default',
      url: '/res-nro/thumbnail/default.svg',
      type: 'image',
      ext: 'svg'
    };
  }

  const files = fileMap || listThumbnailFileMap();

  if (ext) {
    const candidateKey = `${base}.${ext}`.toLowerCase();
    const actualFile = files.get(candidateKey) || `${base}.${ext}`;
    return {
      id: base,
      url: `/res-nro/thumbnail/${actualFile}`,
      type: VIDEO_EXTS.has(ext) ? 'video' : 'image',
      ext
    };
  }

  for (const tryExt of AUTO_DETECT_EXTS) {
    const candidateKey = `${base}.${tryExt}`.toLowerCase();
    const actualFile = files.get(candidateKey);
    if (actualFile) {
      return {
        id: base,
        url: `/res-nro/thumbnail/${actualFile}`,
        type: VIDEO_EXTS.has(tryExt) ? 'video' : 'image',
        ext: tryExt
      };
    }
  }

  return {
    id: base,
    url: `/res-nro/thumbnail/${base}.png`,
    type: 'image',
    ext: 'png'
  };
}

function buildThumbnailUrl(thumbnail, fileMap) {
  return resolveThumbnail(thumbnail, fileMap).url;
}

function getCategoryLabel(category) {
  const key = normalizeCategory(category);
  return CATEGORY_MAP[key] || 'Khác';
}

function formatPrice(value) {
  return Number(value || 0).toLocaleString('vi-VN');
}

async function ensureResNroTables(sql) {
  if (tablesEnsured) return;
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    const pool = sql.promise();
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS res_sale (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          name VARCHAR(255) NOT NULL,
          thumbnail VARCHAR(64) NOT NULL,
          link_download TEXT NOT NULL,
          price INT UNSIGNED NOT NULL DEFAULT 0,
          category ENUM('skin', 'aura', 'pet', 'effect', 'khac') NOT NULL DEFAULT 'khac',
          description VARCHAR(500) DEFAULT NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_res_sale_active_category (is_active, category)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS res_cart (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          account_id INT NOT NULL,
          res_id INT UNSIGNED NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_res_cart_account_item (account_id, res_id),
          KEY idx_res_cart_account (account_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS res_purchase (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          account_id INT NOT NULL,
          res_id INT UNSIGNED NOT NULL,
          item_name VARCHAR(255) NOT NULL,
          thumbnail VARCHAR(64) NOT NULL,
          price INT UNSIGNED NOT NULL DEFAULT 0,
          link_download TEXT NOT NULL,
          purchased_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_res_purchase_account_item (account_id, res_id),
          KEY idx_res_purchase_account (account_id, purchased_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      tablesEnsured = true;
    } catch (err) {
      // Nếu DB user chỉ có quyền DML (không có quyền CREATE TABLE), bỏ qua để dùng bảng đã tạo sẵn từ sql/res_nro.sql
      console.warn('[Res NRO] Không thể tự động CREATE TABLE (hãy chạy sql/res_nro.sql nếu chưa có bảng):', err.message);
      tablesEnsured = true;
    } finally {
      ensurePromise = null;
    }
  })();
  return ensurePromise;
}

async function getShopData(sql, accountId) {
  await ensureResNroTables(sql);
  const pool = sql.promise();
  const [rows] = await pool.query(
    `SELECT id, name, thumbnail, price, category, description, created_at
     FROM res_sale
     WHERE is_active = 1
     ORDER BY id DESC`
  );

  let cartIds = new Set();
  let purchasedMap = new Map();

  if (accountId) {
    const [[cartRows], [purchasedRows]] = await Promise.all([
      pool.query('SELECT res_id FROM res_cart WHERE account_id = ?', [accountId]),
      pool.query(
        `SELECT p.res_id, COALESCE(s.link_download, p.link_download) AS link_download
         FROM res_purchase p
         LEFT JOIN res_sale s ON s.id = p.res_id
         WHERE p.account_id = ?`,
        [accountId]
      )
    ]);
    cartIds = new Set(cartRows.map(r => Number(r.res_id)));
    purchasedRows.forEach(r => purchasedMap.set(Number(r.res_id), r.link_download));
  }

  const fileMap = listThumbnailFileMap();
  const items = rows.map(row => {
    const id = Number(row.id);
    const owned = purchasedMap.has(id);
    const thumb = resolveThumbnail(row.thumbnail, fileMap);
    return {
      id,
      name: row.name,
      thumbnail: thumb.id,
      thumbnailUrl: thumb.url,
      thumbnailType: thumb.type,
      thumbnailExt: thumb.ext,
      price: Number(row.price || 0),
      category: normalizeCategory(row.category),
      categoryLabel: getCategoryLabel(row.category),
      description: row.description || '',
      inCart: !owned && cartIds.has(id),
      owned,
      linkDownload: owned ? purchasedMap.get(id) : null
    };
  });

  const activeCartCount = items.filter(i => i.inCart).length;
  return {
    items,
    cartCount: activeCartCount,
    purchasedCount: purchasedMap.size
  };
}

async function getCartAndPurchased(sql, accountId) {
  await ensureResNroTables(sql);
  const pool = sql.promise();

  const [cartRows] = await pool.query(
    `SELECT s.id, s.name, s.thumbnail, s.price, s.category, s.description, c.created_at AS added_at
     FROM res_cart c
     INNER JOIN res_sale s ON s.id = c.res_id AND s.is_active = 1
     LEFT JOIN res_purchase p ON p.account_id = c.account_id AND p.res_id = c.res_id
     WHERE c.account_id = ? AND p.id IS NULL
     ORDER BY c.id DESC`,
    [accountId]
  );

  const [purchasedRows] = await pool.query(
    `SELECT p.id, p.res_id, COALESCE(s.name, p.item_name) AS name,
            COALESCE(s.thumbnail, p.thumbnail) AS thumbnail,
            p.price,
            COALESCE(s.link_download, p.link_download) AS link_download,
            COALESCE(s.category, 'khac') AS category,
            p.purchased_at
     FROM res_purchase p
     LEFT JOIN res_sale s ON s.id = p.res_id
     WHERE p.account_id = ?
     ORDER BY p.purchased_at DESC, p.id DESC`,
    [accountId]
  );

  const fileMap = listThumbnailFileMap();
  const cartItems = cartRows.map(row => {
    const thumb = resolveThumbnail(row.thumbnail, fileMap);
    return {
      id: Number(row.id),
      name: row.name,
      thumbnail: thumb.id,
      thumbnailUrl: thumb.url,
      thumbnailType: thumb.type,
      thumbnailExt: thumb.ext,
      price: Number(row.price || 0),
      category: String(row.category || 'khac').trim().toLowerCase(),
      categoryLabel: getCategoryLabel(row.category),
      description: row.description || '',
      addedAt: row.added_at
    };
  });

  const purchasedItems = purchasedRows.map(row => {
    const thumb = resolveThumbnail(row.thumbnail, fileMap);
    return {
      id: Number(row.id),
      resId: Number(row.res_id),
      name: row.name,
      thumbnail: thumb.id,
      thumbnailUrl: thumb.url,
      thumbnailType: thumb.type,
      thumbnailExt: thumb.ext,
      price: Number(row.price || 0),
      categoryLabel: getCategoryLabel(row.category),
      linkDownload: row.link_download,
      purchasedAt: row.purchased_at
    };
  });

  const totalPrice = cartItems.reduce((sum, item) => sum + item.price, 0);

  return {
    cartItems,
    totalPrice,
    purchasedItems
  };
}

async function addToCart(sql, accountId, resId) {
  await ensureResNroTables(sql);
  const pool = sql.promise();
  const id = Number(resId);
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, status: 400, message: 'ID resource không hợp lệ.' };
  }

  const [[item]] = await pool.query(
    'SELECT id, name, price FROM res_sale WHERE id = ? AND is_active = 1 LIMIT 1',
    [id]
  );
  if (!item) {
    return { ok: false, status: 404, message: 'Resource không tồn tại hoặc đã ngừng bán.' };
  }

  const [[owned]] = await pool.query(
    'SELECT id FROM res_purchase WHERE account_id = ? AND res_id = ? LIMIT 1',
    [accountId, id]
  );
  if (owned) {
    return { ok: false, status: 400, message: 'Bạn đã mua resource này rồi, hãy kiểm tra danh sách đã mua.' };
  }

  const [result] = await pool.query(
    'INSERT IGNORE INTO res_cart (account_id, res_id) VALUES (?, ?)',
    [accountId, id]
  );

  const [[countRow]] = await pool.query(
    `SELECT COUNT(*) AS cnt
     FROM res_cart c
     INNER JOIN res_sale s ON s.id = c.res_id AND s.is_active = 1
     LEFT JOIN res_purchase p ON p.account_id = c.account_id AND p.res_id = c.res_id
     WHERE c.account_id = ? AND p.id IS NULL`,
    [accountId]
  );

  return {
    ok: true,
    alreadyInCart: result.affectedRows === 0,
    cartCount: Number(countRow?.cnt || 0),
    message: result.affectedRows === 0
      ? `"${item.name}" đã có sẵn trong giỏ hàng.`
      : `Đã thêm "${item.name}" vào giỏ hàng.`
  };
}

async function removeFromCart(sql, accountId, { resId, clearAll }) {
  await ensureResNroTables(sql);
  const pool = sql.promise();

  if (clearAll) {
    await pool.query('DELETE FROM res_cart WHERE account_id = ?', [accountId]);
  } else {
    const id = Number(resId);
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, status: 400, message: 'ID resource không hợp lệ.' };
    }
    await pool.query('DELETE FROM res_cart WHERE account_id = ? AND res_id = ?', [accountId, id]);
  }

  const { cartItems, totalPrice } = await getCartAndPurchased(sql, accountId);
  return {
    ok: true,
    cartCount: cartItems.length,
    totalPrice,
    message: clearAll ? 'Đã làm trống giỏ hàng.' : 'Đã xóa khỏi giỏ hàng.'
  };
}

async function checkoutItems(sql, accountId, { mode, resId }) {
  await ensureResNroTables(sql);
  let db;
  try {
    db = await sql.promise().getConnection();
    await db.beginTransaction();

    const [[account]] = await db.query(
      'SELECT id, vnd FROM account WHERE id = ? FOR UPDATE',
      [accountId]
    );
    if (!account) {
      await db.rollback();
      return { ok: false, status: 404, message: 'Không tìm thấy tài khoản.' };
    }

    let targetItems = [];
    if (mode === 'buy_now') {
      const id = Number(resId);
      if (!Number.isInteger(id) || id <= 0) {
        await db.rollback();
        return { ok: false, status: 400, message: 'ID resource không hợp lệ.' };
      }
      const [rows] = await db.query(
        'SELECT id, name, thumbnail, price, link_download, category FROM res_sale WHERE id = ? AND is_active = 1 LIMIT 1',
        [id]
      );
      if (!rows.length) {
        await db.rollback();
        return { ok: false, status: 404, message: 'Resource không tồn tại hoặc đã ngừng bán.' };
      }
      const [[owned]] = await db.query(
        'SELECT id FROM res_purchase WHERE account_id = ? AND res_id = ? LIMIT 1',
        [accountId, id]
      );
      if (owned) {
        await db.rollback();
        return { ok: false, status: 400, message: 'Bạn đã mua resource này trước đó rồi.' };
      }
      targetItems = rows;
    } else {
      const [rows] = await db.query(
        `SELECT s.id, s.name, s.thumbnail, s.price, s.link_download, s.category
         FROM res_cart c
         INNER JOIN res_sale s ON s.id = c.res_id AND s.is_active = 1
         LEFT JOIN res_purchase p ON p.account_id = c.account_id AND p.res_id = c.res_id
         WHERE c.account_id = ? AND p.id IS NULL
         ORDER BY c.id ASC`,
        [accountId]
      );
      if (!rows.length) {
        await db.rollback();
        return { ok: false, status: 400, message: 'Giỏ hàng đang trống hoặc các mục đã được mua.' };
      }
      targetItems = rows;
    }

    const totalPrice = targetItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const currentBalance = Number(account.vnd || 0);

    if (currentBalance < totalPrice) {
      await db.rollback();
      return {
        ok: false,
        status: 400,
        code: 'INSUFFICIENT_BALANCE',
        balance: currentBalance,
        required: totalPrice,
        message: `Số dư tài khoản không đủ! Cần ${formatPrice(totalPrice)} điểm, hiện có ${formatPrice(currentBalance)} điểm.`
      };
    }

    const newBalance = currentBalance - totalPrice;
    const noteNames = targetItems.map(i => i.name).join(', ');
    const noteText = (`Mua Res NRO (${targetItems.length}): ${noteNames}`).slice(0, 240);

    await db.query(
      'UPDATE account SET vnd = vnd - ?, balance_note = ? WHERE id = ?',
      [totalPrice, noteText, accountId]
    );

    const purchasedIds = [];
    for (const item of targetItems) {
      await db.query(
        `INSERT INTO res_purchase (account_id, res_id, item_name, thumbnail, price, link_download)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [accountId, item.id, item.name, sanitizeThumbnailValue(item.thumbnail), Number(item.price || 0), item.link_download]
      );
      purchasedIds.push(item.id);
    }

    if (purchasedIds.length > 0) {
      await db.query(
        `DELETE FROM res_cart WHERE account_id = ? AND res_id IN (${purchasedIds.map(() => '?').join(',')})`,
        [accountId, ...purchasedIds]
      );
    }

    await db.commit();

    const { cartItems, purchasedItems } = await getCartAndPurchased(sql, accountId);
    const fileMap = listThumbnailFileMap();

    return {
      ok: true,
      balance: newBalance,
      totalPaid: totalPrice,
      purchasedCount: targetItems.length,
      cartCount: cartItems.length,
      purchasedItems,
      boughtItems: targetItems.map(item => {
        const thumb = resolveThumbnail(item.thumbnail, fileMap);
        return {
          id: Number(item.id),
          name: item.name,
          thumbnail: thumb.id,
          thumbnailUrl: thumb.url,
          thumbnailType: thumb.type,
          thumbnailExt: thumb.ext,
          price: Number(item.price || 0),
          linkDownload: item.link_download
        };
      }),
      message: targetItems.length === 1
        ? `Mua thành công "${targetItems[0].name}"!`
        : `Thanh toán thành công ${targetItems.length} resource!`
    };
  } catch (err) {
    if (db) {
      try { await db.rollback(); } catch (_) {}
    }
    console.error('[Res NRO Checkout Error]:', err);
    return { ok: false, status: 500, message: 'Có lỗi xảy ra khi thanh toán. Vui lòng thử lại.' };
  } finally {
    if (db) db.release();
  }
}

module.exports = {
  CATEGORIES,
  sanitizeThumbnailId,
  sanitizeThumbnailValue,
  resolveThumbnail,
  buildThumbnailUrl,
  getCategoryLabel,
  formatPrice,
  ensureResNroTables,
  getShopData,
  getCartAndPurchased,
  addToCart,
  removeFromCart,
  checkoutItems
};
