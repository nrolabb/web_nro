(function () {
  const DEFAULT_THUMB = '/res-nro/thumbnail/default.svg';

  function formatVnd(n) {
    return Number(n || 0).toLocaleString('vi-VN');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getBalance() {
    return Number(document.body.dataset.balance || 0);
  }

  function setBalance(val) {
    const num = Number(val || 0);
    document.body.dataset.balance = String(num);
    const headerBal = document.getElementById('res-user-balance');
    if (headerBal) headerBal.textContent = formatVnd(num);
    const summaryBal = document.getElementById('res-summary-balance');
    if (summaryBal) summaryBal.textContent = formatVnd(num) + ' điểm';
    updateBalanceWarning();
  }

  function setCartBadge(count) {
    const badge = document.getElementById('res-cart-badge');
    if (!badge) return;
    const n = Number(count || 0);
    badge.textContent = String(n);
    badge.classList.toggle('is-empty', n <= 0);
  }

  function setOwnedBadge(count) {
    const badge = document.getElementById('res-owned-badge');
    if (!badge) return;
    const n = Number(count || 0);
    badge.textContent = String(n);
    badge.classList.toggle('is-empty', n <= 0);
    const statOwned = document.getElementById('res-stat-owned');
    if (statOwned) statOwned.textContent = String(n);
  }

  function showToast(message, type = 'info') {
    const stack = document.getElementById('res-toast-stack');
    if (!stack) return;
    const iconMap = {
      success: 'fa-circle-check',
      error: 'fa-circle-exclamation',
      info: 'fa-circle-info'
    };
    const toast = document.createElement('div');
    toast.className = `res-toast is-${type}`;
    toast.innerHTML = `<i class="fa-solid ${iconMap[type] || iconMap.info}"></i><span>${escapeHtml(message)}</span>`;
    stack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3600);
  }

  async function postJson(url, payload) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    const data = await resp.json().catch(() => ({ success: false, message: 'Phản hồi không hợp lệ từ máy chủ.' }));
    if (resp.status === 401 || data.code === 'UNAUTHENTICATED') {
      showToast(data.message || 'Vui lòng đăng nhập để tiếp tục.', 'error');
      setTimeout(() => { window.location.href = '/login'; }, 900);
      return null;
    }
    return { ok: resp.ok && data.success, status: resp.status, data };
  }

  function requireLoggedIn() {
    if (document.body.dataset.loggedIn !== '1') {
      showToast('Vui lòng đăng nhập để mua hoặc thêm vào giỏ hàng.', 'info');
      setTimeout(() => { window.location.href = '/login'; }, 800);
      return false;
    }
    return true;
  }

  /* ================= SHOP PAGE ================= */
  function initShopPage() {
    const grid = document.getElementById('res-shop-grid');
    if (!grid) return;

    const searchInput = document.getElementById('res-search-input');
    const sortSelect = document.getElementById('res-sort-select');
    const pills = Array.from(document.querySelectorAll('.res-pill[data-category]'));
    const emptyFilter = document.getElementById('res-filter-empty');
    let activeCategory = 'all';

    function applyFilterAndSort() {
      const keyword = (searchInput?.value || '').trim().toLowerCase();
      const sortMode = sortSelect?.value || 'newest';
      const cards = Array.from(grid.querySelectorAll('.res-card'));

      cards.sort((a, b) => {
        const idA = Number(a.dataset.id || 0);
        const idB = Number(b.dataset.id || 0);
        const priceA = Number(a.dataset.price || 0);
        const priceB = Number(b.dataset.price || 0);
        if (sortMode === 'price-asc') return priceA - priceB;
        if (sortMode === 'price-desc') return priceB - priceA;
        return idB - idA;
      });
      cards.forEach(c => grid.appendChild(c));

      let visibleCount = 0;
      cards.forEach(card => {
        const cat = card.dataset.category || 'khac';
        const name = (card.dataset.name || '').toLowerCase();
        const thumb = (card.dataset.thumb || '').toLowerCase();
        const matchCat = activeCategory === 'all' || cat === activeCategory;
        const matchKw = !keyword || name.includes(keyword) || thumb.includes(keyword);
        const show = matchCat && matchKw;
        card.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      });

      if (emptyFilter) {
        emptyFilter.hidden = visibleCount > 0 || cards.length === 0;
      }
    }

    pills.forEach(pill => {
      pill.addEventListener('click', () => {
        pills.forEach(p => p.classList.remove('is-active'));
        pill.classList.add('is-active');
        activeCategory = pill.dataset.category || 'all';
        applyFilterAndSort();
      });
    });

    if (searchInput) searchInput.addEventListener('input', applyFilterAndSort);
    if (sortSelect) sortSelect.addEventListener('change', applyFilterAndSort);

    // Modal mua ngay
    const modal = document.getElementById('res-buy-modal');
    const modalThumb = document.getElementById('res-modal-thumb');
    const modalName = document.getElementById('res-modal-name');
    const modalPrice = document.getElementById('res-modal-price');
    const modalBalance = document.getElementById('res-modal-balance');
    const modalConfirm = document.getElementById('res-modal-confirm');
    let pendingBuyCard = null;

    function closeModal() {
      if (modal) modal.hidden = true;
      pendingBuyCard = null;
    }

    document.querySelectorAll('[data-modal-close]').forEach(btn => {
      btn.addEventListener('click', closeModal);
    });
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }

    function markCardOwned(card, linkDownload) {
      card.dataset.owned = '1';
      const thumbWrap = card.querySelector('.res-card-thumb');
      const idBadge = thumbWrap?.querySelector('.res-thumb-id');
      if (idBadge) idBadge.remove();
      if (thumbWrap && !thumbWrap.querySelector('.res-thumb-owned')) {
        const ownedBadge = document.createElement('span');
        ownedBadge.className = 'res-thumb-owned';
        ownedBadge.innerHTML = '<i class="fa-solid fa-check"></i> Đã sở hữu';
        thumbWrap.appendChild(ownedBadge);
      }
      const actions = card.querySelector('.res-card-actions');
      if (actions) {
        actions.classList.add('is-single');
        actions.innerHTML = `<a href="${escapeHtml(linkDownload || '#')}" target="_blank" rel="noopener noreferrer" class="res-btn res-btn-download"><i class="fa-solid fa-download"></i> Tải xuống</a>`;
      }
    }

    grid.addEventListener('click', async (e) => {
      const addBtn = e.target.closest('[data-action="add-cart"]');
      if (addBtn) {
        if (!requireLoggedIn()) return;
        const card = addBtn.closest('.res-card');
        if (!card) return;
        if (addBtn.dataset.inCart === '1') {
          window.location.href = '/res-nro/cart';
          return;
        }
        addBtn.disabled = true;
        const res = await postJson('/api/res-nro/cart/add', { resId: Number(card.dataset.id) });
        addBtn.disabled = false;
        if (!res) return;
        if (!res.ok) {
          showToast(res.data.message || 'Không thể thêm vào giỏ.', 'error');
          return;
        }
        setCartBadge(res.data.cartCount);
        addBtn.dataset.inCart = '1';
        addBtn.classList.remove('res-btn-secondary');
        addBtn.classList.add('res-btn-in-cart');
        addBtn.innerHTML = '<i class="fa-solid fa-cart-check"></i> Trong giỏ';
        showToast(res.data.message, 'success');
        return;
      }

      const buyBtn = e.target.closest('[data-action="buy-now"]');
      if (buyBtn) {
        if (!requireLoggedIn()) return;
        const card = buyBtn.closest('.res-card');
        if (!card || !modal) return;
        pendingBuyCard = card;
        if (modalThumb) modalThumb.src = card.dataset.thumbUrl || DEFAULT_THUMB;
        if (modalName) modalName.textContent = card.dataset.name || '';
        if (modalPrice) modalPrice.textContent = formatVnd(card.dataset.price) + ' điểm';
        if (modalBalance) modalBalance.textContent = formatVnd(getBalance()) + ' điểm';
        modal.hidden = false;
      }
    });

    if (modalConfirm) {
      modalConfirm.addEventListener('click', async () => {
        if (!pendingBuyCard) return;
        const card = pendingBuyCard;
        modalConfirm.disabled = true;
        const originalText = modalConfirm.innerHTML;
        modalConfirm.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xử lý...';
        const res = await postJson('/api/res-nro/buy-now', { resId: Number(card.dataset.id) });
        modalConfirm.disabled = false;
        modalConfirm.innerHTML = originalText;
        if (!res) return;
        if (!res.ok) {
          showToast(res.data.message || 'Thanh toán thất bại.', 'error');
          return;
        }
        closeModal();
        setBalance(res.data.balance);
        setCartBadge(res.data.cartCount);
        setOwnedBadge((res.data.purchasedItems || []).length);
        const bought = (res.data.boughtItems || [])[0];
        markCardOwned(card, bought?.linkDownload);
        showToast(res.data.message || 'Mua thành công!', 'success');
      });
    }
  }

  /* ================= CART PAGE ================= */
  function updateBalanceWarning() {
    const summaryEl = document.getElementById('res-cart-summary');
    if (!summaryEl) return;
    const total = Number(summaryEl.dataset.total || 0);
    const balance = getBalance();
    const alertBox = document.getElementById('res-balance-alert');
    const checkoutBtn = document.getElementById('res-checkout-btn');
    const shortageEl = document.getElementById('res-shortage-amount');

    if (total > 0 && balance < total) {
      if (alertBox) alertBox.hidden = false;
      if (shortageEl) shortageEl.textContent = formatVnd(total - balance) + ' điểm';
    } else {
      if (alertBox) alertBox.hidden = true;
    }
    if (checkoutBtn) {
      checkoutBtn.disabled = total <= 0;
    }
  }

  function renderPurchasedList(purchasedItems, highlightIds) {
    const grid = document.getElementById('res-purchased-grid');
    const emptyEl = document.getElementById('res-purchased-empty');
    const countLabel = document.getElementById('res-purchased-count');
    if (!grid) return;

    const list = Array.isArray(purchasedItems) ? purchasedItems : [];
    const newSet = new Set(highlightIds || []);
    setOwnedBadge(list.length);
    if (countLabel) countLabel.textContent = `${list.length} mục`;

    if (list.length === 0) {
      grid.innerHTML = '';
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    grid.innerHTML = list.map(item => {
      const dateStr = item.purchasedAt
        ? new Date(item.purchasedAt).toLocaleString('vi-VN')
        : 'Vừa mua';
      const isNew = newSet.has(Number(item.resId));
      return `
        <article class="res-purchased-card ${isNew ? 'is-new' : ''}">
          <div class="res-cart-item-thumb">
            <img src="${escapeHtml(item.thumbnailUrl)}" alt="${escapeHtml(item.name)}" onerror="this.onerror=null;this.src='${DEFAULT_THUMB}'">
          </div>
          <div class="res-purchased-info">
            <h4 title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h4>
            <small>${escapeHtml(item.categoryLabel || 'Resource')} • ${formatVnd(item.price)} điểm</small>
            <small>Mua lúc: ${escapeHtml(dateStr)}</small>
          </div>
          <a href="${escapeHtml(item.linkDownload || '#')}" target="_blank" rel="noopener noreferrer" class="res-btn res-btn-download">
            <i class="fa-solid fa-download"></i> Tải xuống
          </a>
        </article>
      `;
    }).join('');
  }

  function initCartPage() {
    const cartList = document.getElementById('res-cart-list');
    if (!cartList) return;

    const summaryEl = document.getElementById('res-cart-summary');
    const totalEl = document.getElementById('res-summary-total');
    const countEl = document.getElementById('res-summary-count');
    const clearBtn = document.getElementById('res-clear-cart-btn');
    const checkoutBtn = document.getElementById('res-checkout-btn');
    const emptyCartBox = document.getElementById('res-cart-empty');

    function syncCartSummary(cartCount, totalPrice) {
      setCartBadge(cartCount);
      if (summaryEl) summaryEl.dataset.total = String(Number(totalPrice || 0));
      if (totalEl) totalEl.textContent = formatVnd(totalPrice) + ' điểm';
      if (countEl) countEl.textContent = `${cartCount} sản phẩm`;
      if (clearBtn) clearBtn.hidden = cartCount <= 0;
      if (emptyCartBox) emptyCartBox.hidden = cartCount > 0;
      updateBalanceWarning();
    }

    updateBalanceWarning();

    cartList.addEventListener('click', async (e) => {
      const removeBtn = e.target.closest('[data-action="remove-cart"]');
      if (!removeBtn) return;
      const row = removeBtn.closest('.res-cart-item');
      if (!row) return;
      removeBtn.disabled = true;
      const res = await postJson('/api/res-nro/cart/remove', { resId: Number(row.dataset.id) });
      if (!res) {
        removeBtn.disabled = false;
        return;
      }
      if (!res.ok) {
        removeBtn.disabled = false;
        showToast(res.data.message || 'Không thể xóa sản phẩm.', 'error');
        return;
      }
      row.remove();
      syncCartSummary(res.data.cartCount, res.data.totalPrice);
      showToast(res.data.message || 'Đã xóa khỏi giỏ hàng.', 'info');
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        clearBtn.disabled = true;
        const res = await postJson('/api/res-nro/cart/remove', { clearAll: true });
        clearBtn.disabled = false;
        if (!res) return;
        if (!res.ok) {
          showToast(res.data.message || 'Không thể xóa giỏ hàng.', 'error');
          return;
        }
        cartList.querySelectorAll('.res-cart-item').forEach(el => el.remove());
        syncCartSummary(0, 0);
        showToast(res.data.message || 'Đã làm trống giỏ hàng.', 'info');
      });
    }

    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', async () => {
        const total = Number(summaryEl?.dataset.total || 0);
        if (total <= 0) return;
        checkoutBtn.disabled = true;
        const oldHtml = checkoutBtn.innerHTML;
        checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang thanh toán...';
        const res = await postJson('/api/res-nro/checkout', {});
        checkoutBtn.innerHTML = oldHtml;
        if (!res) {
          checkoutBtn.disabled = false;
          return;
        }
        if (!res.ok) {
          checkoutBtn.disabled = false;
          showToast(res.data.message || 'Thanh toán thất bại.', 'error');
          if (typeof res.data.balance === 'number') setBalance(res.data.balance);
          return;
        }
        cartList.querySelectorAll('.res-cart-item').forEach(el => el.remove());
        syncCartSummary(res.data.cartCount, 0);
        setBalance(res.data.balance);
        const boughtIds = (res.data.boughtItems || []).map(i => Number(i.id));
        renderPurchasedList(res.data.purchasedItems, boughtIds);
        showToast(res.data.message || 'Thanh toán thành công!', 'success');

        const purchasedSection = document.getElementById('purchased-section');
        if (purchasedSection) {
          purchasedSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initShopPage();
    initCartPage();
  });
})();
