// app.js（ローカル完結版 / localStorage）
// 使い方: このフォルダをそのままブラウザで開くだけで動きます（サーバ不要）
// データは localStorage に保存されます。

(() => {
  'use strict';

  const STORAGE_KEY = 'stamp_manager_v2';
  const CATEGORIES = ['stamp', 'postcard', 'letterpack']; // 切手、ハガキ、レターパック
  const CATEGORY_LABELS = {
    stamp: '切手',
    postcard: 'ハガキ',
    letterpack: 'レターパック'
  };

  // ---------- Storage ----------
  function makeEmptyState() {
    return {
      version: 2,
      offices: [],         // {id, name, createdAt}
      products: {},        // {category: [{id, name, amount, createdAt}]}
      inventory: {},       // {category: {productId: quantity}}
      purchases: [],       // {id, date, officeId, items:{category:{productId:qty,...},...}, totalAmount, createdAt}
      usages: [],          // {id, date, officeId, recipientCompany, memo, items:{category:{productId:qty,...},...}, totalAmount, createdAt}
      updatedAt: new Date().toISOString(),
    };
  }

  function initializeState(state) {
    // デフォルト商品を初期化
    for (const cat of CATEGORIES) {
      if (!state.products[cat]) state.products[cat] = [];
      if (!state.inventory[cat]) state.inventory[cat] = {};
    }

    // v1 からの移行: デフォルト切手を作成（1回のみ）
    if (state.version === 1 || !state.version) {
      const STAMP_DENOMINATIONS = [5, 10, 50, 100, 200];
      const stampCat = 'stamp';

      // 既存の切手データがあれば保持
      if (!state.products[stampCat] || state.products[stampCat].length === 0) {
        state.products[stampCat] = STAMP_DENOMINATIONS.map(d => ({
          id: uid('product'),
          name: `${d}円切手`,
          amount: d,
          createdAt: new Date().toISOString()
        }));
      }

      // 既存のinventoryを移行
      if (state.inventory && typeof state.inventory === 'object' && !state.inventory[stampCat]) {
        state.inventory[stampCat] = state.inventory;
      }

      state.version = 2;
    }

    return state;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return initializeState(makeEmptyState());

      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return initializeState(makeEmptyState());

      s.offices = Array.isArray(s.offices) ? s.offices : [];
      s.products = s.products && typeof s.products === 'object' ? s.products : {};
      s.inventory = s.inventory && typeof s.inventory === 'object' ? s.inventory : {};
      s.purchases = Array.isArray(s.purchases) ? s.purchases : [];
      s.usages = Array.isArray(s.usages) ? s.usages : [];

      return initializeState(s);
    } catch (e) {
      console.error('loadState failed:', e);
      return initializeState(makeEmptyState());
    }
  }

  function saveState(state) {
    state.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }

  // ---------- DOM helpers ----------
  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatYen(n) {
    const x = Number(n ?? 0);
    return `${x.toLocaleString('ja-JP')}円`;
  }

  function itemsToText(category, itemsObj) {
    const state = loadState();
    const products = state.products[category] || [];
    const parts = [];

    for (const productId in itemsObj) {
      const q = Number(itemsObj[productId] ?? 0);
      if (q > 0) {
        const product = products.find(p => p.id === productId);
        const name = product ? product.name : '(削除済み)';
        parts.push(`${name}×${q}`);
      }
    }

    return parts.length ? parts.join('、') : '—';
  }

  function computeItemsTotal(itemsAllCat) {
    const state = loadState();
    let total = 0;

    for (const cat in itemsAllCat) {
      const products = state.products[cat] || [];
      const itemsObj = itemsAllCat[cat];
      for (const productId in itemsObj) {
        const q = Number(itemsObj[productId] ?? 0);
        const product = products.find(p => p.id === productId);
        if (product && product.amount) {
          total += product.amount * q;
        }
      }
    }

    return total;
  }

  function getOfficeName(state, officeId) {
    const o = state.offices.find(x => x.id === officeId);
    return o ? o.name : '(未設定)';
  }

  function getProductName(state, category, productId) {
    const p = (state.products[category] || []).find(x => x.id === productId);
    return p ? p.name : '(削除済み)';
  }

  function getCategoryLabel(category) {
    return CATEGORY_LABELS[category] || category;
  }

  // ---------- UI: modal ----------
  function openModal(title, innerHtml) {
    $('modal-title').textContent = title;
    $('modal-content').innerHTML = innerHtml;
    const modal = $('modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeModal() {
    const modal = $('modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    $('modal-title').textContent = '';
    $('modal-content').innerHTML = '';
  }
  window.closeModal = closeModal;

  // ---------- UI: tabs ----------
  function showTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.add('hidden'));
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.remove('bg-white', 'text-blue-600', 'shadow-sm');
      btn.classList.add('text-gray-600');
    });

    const target = document.getElementById(`${tabName}-tab`);
    if (target) target.classList.remove('hidden');

    const activeBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
    if (activeBtn) {
      activeBtn.classList.add('bg-white', 'text-blue-600', 'shadow-sm');
      activeBtn.classList.remove('text-gray-600');
    }
  }
  window.showTab = showTab;

  // ---------- Render ----------
  function renderOfficeSelects(state) {
    const purchaseOffice = $('purchase-office');
    const usageOffice = $('usage-office');

    const options = ['<option value="">選択してください</option>']
      .concat(state.offices.map(o => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)}</option>`))
      .join('');

    if (purchaseOffice) purchaseOffice.innerHTML = options;
    if (usageOffice) usageOffice.innerHTML = options;
  }

  function renderCategoryTabs() {
    const container = $('category-tabs');
    if (!container) return;

    const tabs = CATEGORIES.map(cat => `
      <button type="button" onclick="switchCategory('${cat}')" 
              class="category-tab px-4 py-2 rounded-md font-medium transition-colors text-gray-600 hover:text-gray-900" 
              data-category="${cat}">
        ${getCategoryLabel(cat)}
      </button>
    `).join('');

    container.innerHTML = tabs;
    switchCategory('stamp');
  }

  function switchCategory(category) {
    document.querySelectorAll('.category-tab').forEach(tab => {
      tab.classList.remove('bg-white', 'text-blue-600', 'shadow-sm');
      tab.classList.add('text-gray-600');
    });

    const activeTab = document.querySelector(`.category-tab[data-category="${category}"]`);
    if (activeTab) {
      activeTab.classList.add('bg-white', 'text-blue-600', 'shadow-sm');
    }

    renderInventoryForCategory(category);
  }
  window.switchCategory = switchCategory;

  function renderInventoryForCategory(category) {
    const state = loadState();
    const products = state.products[category] || [];
    const tbody = $('stamp-inventory');
    if (!tbody) return;

    if (products.length === 0) {
      tbody.innerHTML = `
        <tr><td class="px-4 py-6 text-center text-gray-500" colspan="5">
          商品がありません。「設定」タブから商品を登録してください。
        </td></tr>
      `;
      return;
    }

    tbody.innerHTML = products.map(p => {
      const q = Number(state.inventory[category]?.[p.id] ?? 0);
      return `
        <tr data-inventory-row="${category}-${p.id}">
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(p.name)}</td>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(p.amount ? `${p.amount}円` : '—')}</td>
          <td class="px-4 py-3 whitespace-nowrap font-semibold">${q.toLocaleString('ja-JP')}個</td>
          <td class="px-4 py-3 whitespace-nowrap">
            <button class="text-blue-600 hover:text-blue-800 toggle-edit-btn" onclick="toggleEditMode('${escapeHtml(category)}', '${escapeHtml(p.id)}', this)">
              編集
            </button>
          </td>
          <td class="px-4 py-3 whitespace-nowrap edit-controls hidden">
            <button class="text-green-600 hover:text-green-800 mr-3 px-4 py-2 border border-green-600 rounded" onclick="openAddItemModalForProduct('${escapeHtml(category)}', '${escapeHtml(p.id)}')">
              +
            </button>
            <button class="text-red-600 hover:text-red-800 px-4 py-2 border border-red-600 rounded" onclick="adjustItemStock('${escapeHtml(category)}', '${escapeHtml(p.id)}')">
              −
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderProductsList(state) {
    const tbody = $('products-list');
    if (!tbody) return;

    let rows = '';
    for (const cat of CATEGORIES) {
      const products = state.products[cat] || [];
      for (const p of products) {
        rows += `
          <tr>
            <td class="px-4 py-3 whitespace-nowrap">${getCategoryLabel(cat)}</td>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(p.name)}</td>
            <td class="px-4 py-3 whitespace-nowrap">${p.amount ? escapeHtml(String(p.amount)) + '円' : '—'}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <button class="text-red-600 hover:text-red-800" onclick="deleteProduct('${escapeHtml(cat)}', '${escapeHtml(p.id)}')">
                <i class="fas fa-trash mr-1"></i>削除
              </button>
            </td>
          </tr>
        `;
      }
    }

    tbody.innerHTML = rows || `
      <tr><td class="px-4 py-6 text-center text-gray-500" colspan="4">商品がありません</td></tr>
    `;
  }

  function renderPurchases(state) {
    const tbody = $('purchase-records');
    if (!tbody) return;

    const rows = [...state.purchases]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map(p => {
        const itemDetails = [];
        for (const cat in p.items) {
          const catItems = p.items[cat];
          for (const productId in catItems) {
            const qty = catItems[productId];
            if (qty > 0) {
              const productName = getProductName(state, cat, productId);
              itemDetails.push(`${productName}×${qty}`);
            }
          }
        }
        const itemText = itemDetails.length ? itemDetails.join('、') : '—';

        return `
          <tr>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(p.date ?? '')}</td>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(getOfficeName(state, p.officeId))}</td>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(itemText)}</td>
            <td class="px-4 py-3 whitespace-nowrap font-semibold">${formatYen(p.totalAmount)}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <button class="text-red-600 hover:text-red-800" onclick="deletePurchase('${escapeHtml(p.id)}')">
                <i class="fas fa-trash mr-1"></i>削除
              </button>
            </td>
          </tr>
        `;
      }).join('');

    tbody.innerHTML = rows || `
      <tr><td class="px-4 py-6 text-center text-gray-500" colspan="5">購入記録がありません</td></tr>
    `;
  }

  function currentUsageFilterMonth() {
    return $('filter-month')?.value || '';
  }

  function renderUsages(state) {
    const tbody = $('usage-records');
    if (!tbody) return;

    const month = currentUsageFilterMonth();
    const list = [...state.usages]
      .filter(u => !month || String(u.date ?? '').startsWith(month))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const rows = list.map(u => {
      const itemDetails = [];
      for (const cat in u.items) {
        const catItems = u.items[cat];
        for (const productId in catItems) {
          const qty = catItems[productId];
          if (qty > 0) {
            const productName = getProductName(state, cat, productId);
            itemDetails.push(`${productName}×${qty}`);
          }
        }
      }
      const itemText = itemDetails.length ? itemDetails.join('、') : '—';

      return `
        <tr>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(u.date ?? '')}</td>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(getOfficeName(state, u.officeId))}</td>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(u.recipientCompany ?? '')}</td>
          <td class="px-4 py-3 whitespace-nowrap text-sm">${escapeHtml(u.memo ?? '')}</td>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(itemText)}</td>
          <td class="px-4 py-3 whitespace-nowrap font-semibold">${formatYen(u.totalAmount)}</td>
          <td class="px-4 py-3 whitespace-nowrap">
            <button class="text-red-600 hover:text-red-800" onclick="deleteUsage('${escapeHtml(u.id)}')">
              <i class="fas fa-trash mr-1"></i>削除
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.innerHTML = rows || `
      <tr><td class="px-4 py-6 text-center text-gray-500" colspan="7">使用記録がありません</td></tr>
    `;
  }

  function renderOffices(state) {
    const tbody = $('office-list');
    if (!tbody) return;

    const rows = [...state.offices]
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map(o => `
        <tr>
          <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(o.name)}</td>
          <td class="px-4 py-3 whitespace-nowrap">
            <button class="text-red-600 hover:text-red-800" onclick="deleteOffice('${escapeHtml(o.id)}')">
              <i class="fas fa-trash mr-1"></i>削除
            </button>
          </td>
        </tr>
      `).join('');

    tbody.innerHTML = rows || `
      <tr><td class="px-4 py-6 text-center text-gray-500" colspan="2">事業所がありません</td></tr>
    `;
  }

  function renderAll() {
    const state = loadState();
    renderOfficeSelects(state);
    renderProductsList(state);
    renderPurchases(state);
    renderUsages(state);
    renderOffices(state);
    renderCategoryTabs();
  }

  // ---------- Actions (global) ----------
  function openAddOfficeModal() {
    openModal('事業所の追加', `
      <form id="add-office-form" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">事業所名</label>
          <input id="office-name-input" type="text" required
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            placeholder="例）本社"/>
        </div>
        <div class="flex justify-end space-x-2">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-md border">キャンセル</button>
          <button type="submit" class="px-4 py-2 rounded-md bg-green-600 text-white hover:bg-green-700">追加</button>
        </div>
      </form>
    `);

    const form = document.getElementById('add-office-form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = String(document.getElementById('office-name-input').value || '').trim();
      if (!name) return;

      const state = loadState();
      state.offices.push({ id: uid('office'), name, createdAt: new Date().toISOString() });
      saveState(state);
      closeModal();
      renderAll();
    });
  }
  window.openAddOfficeModal = openAddOfficeModal;

  function openAddProductModal() {
    const categoryOptions = CATEGORIES.map(cat =>
      `<option value="${cat}">${getCategoryLabel(cat)}</option>`
    ).join('');

    openModal('商品の追加', `
      <form id="add-product-form" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">カテゴリ</label>
          <select id="product-category" required
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
            ${categoryOptions}
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">商品名</label>
          <input id="product-name-input" type="text" required
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="例）100円切手、はがき"/>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">金額（円）※任意</label>
          <input id="product-amount-input" type="number" min="0"
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="例）100"/>
        </div>
        <div class="flex justify-end space-x-2">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-md border">キャンセル</button>
          <button type="submit" class="px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700">追加</button>
        </div>
      </form>
    `);

    const form = document.getElementById('add-product-form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const category = String(document.getElementById('product-category').value || '');
      const name = String(document.getElementById('product-name-input').value || '').trim();
      const amount = Number(document.getElementById('product-amount-input').value || 0);

      if (!category || !name) return alert('カテゴリと商品名は必須です。');

      const state = loadState();
      if (!state.products[category]) state.products[category] = [];
      if (!state.inventory[category]) state.inventory[category] = {};

      const productId = uid('product');
      state.products[category].push({
        id: productId,
        name,
        amount: Number.isFinite(amount) && amount > 0 ? amount : null,
        createdAt: new Date().toISOString()
      });
      state.inventory[category][productId] = 0;

      saveState(state);
      closeModal();
      renderAll();
      switchCategory(category);
    });
  }
  window.openAddProductModal = openAddProductModal;

  function toggleEditMode(category, productId, button) {
    const row = document.querySelector(`tr[data-inventory-row="${category}-${productId}"]`);
    if (!row) return;

    const editControls = row.querySelector('.edit-controls');
    const toggleBtn = row.querySelector('.toggle-edit-btn');

    if (editControls.classList.contains('hidden')) {
      editControls.classList.remove('hidden');
      toggleBtn.textContent = '閉じる';
      toggleBtn.classList.add('text-red-600', 'hover:text-red-800');
      toggleBtn.classList.remove('text-blue-600', 'hover:text-blue-800');
    } else {
      editControls.classList.add('hidden');
      toggleBtn.textContent = '編集';
      toggleBtn.classList.remove('text-red-600', 'hover:text-red-800');
      toggleBtn.classList.add('text-blue-600', 'hover:text-blue-800');
    }
  }
  window.toggleEditMode = toggleEditMode;

  function openAddItemModalForProduct(category, productId) {
    const state = loadState();
    const product = (state.products[category] || []).find(p => p.id === productId);
    if (!product) return;

    openModal(`${product.name}を追加`, `
      <form id="add-item-form" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">追加個数</label>
          <input id="add-item-qty" type="number" min="1" value="1" required
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"/>
        </div>
        <div class="flex justify-end space-x-2">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-md border">キャンセル</button>
          <button type="submit" class="px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700">追加</button>
        </div>
      </form>
    `);

    document.getElementById('add-item-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const qty = Number(document.getElementById('add-item-qty').value || 0);
      if (!Number.isFinite(qty) || qty <= 0) return;

      const s = loadState();
      if (!s.inventory[category]) s.inventory[category] = {};
      s.inventory[category][productId] = Number(s.inventory[category][productId] ?? 0) + qty;
      saveState(s);
      closeModal();
      renderAll();
      switchCategory(category);
    });
  }
  window.openAddItemModalForProduct = openAddItemModalForProduct;

  function adjustItemStock(category, productId) {
    const state = loadState();
    const product = (state.products[category] || []).find(p => p.id === productId);
    if (!product) return;

    const current = Number(state.inventory[category]?.[productId] ?? 0);

    openModal(`${product.name}を減らす`, `
      <form id="minus-item-form" class="space-y-4">
        <div class="text-sm text-gray-700">対象：<span class="font-semibold">${escapeHtml(product.name)}</span>（現在 ${current.toLocaleString('ja-JP')}個）</div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">減らす個数</label>
          <input id="minus-item-qty" type="number" min="1" value="1" required
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"/>
        </div>
        <div class="flex justify-end space-x-2">
          <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-md border">キャンセル</button>
          <button type="submit" class="px-4 py-2 rounded-md bg-red-600 text-white hover:bg-red-700">減らす</button>
        </div>
      </form>
    `);

    document.getElementById('minus-item-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const qty = Number(document.getElementById('minus-item-qty').value || 0);
      if (!Number.isFinite(qty) || qty <= 0) return;

      const s = loadState();
      const cur = Number(s.inventory[category]?.[productId] ?? 0);
      if (cur < qty) {
        alert('在庫が不足しています。');
        return;
      }
      s.inventory[category][productId] = cur - qty;
      saveState(s);
      closeModal();
      renderAll();
      switchCategory(category);
    });
  }
  window.adjustItemStock = adjustItemStock;

  function filterUsageRecords() {
    renderAll();
  }
  window.filterUsageRecords = filterUsageRecords;

  function deleteOffice(officeId) {
    const state = loadState();
    const usedByPurchase = state.purchases.some(p => p.officeId === officeId);
    const usedByUsage = state.usages.some(u => u.officeId === officeId);

    if (usedByPurchase || usedByUsage) {
      alert('この事業所は購入記録または使用記録で使用されているため削除できません。');
      return;
    }
    if (!confirm('事業所を削除しますか？')) return;

    state.offices = state.offices.filter(o => o.id !== officeId);
    saveState(state);
    renderAll();
  }
  window.deleteOffice = deleteOffice;

  function deleteProduct(category, productId) {
    const state = loadState();
    const usedByPurchase = state.purchases.some(p => p.items[category] && p.items[category][productId]);
    const usedByUsage = state.usages.some(u => u.items[category] && u.items[category][productId]);

    if (usedByPurchase || usedByUsage) {
      alert('この商品は購入記録または使用記録で使用されているため削除できません。');
      return;
    }
    if (!confirm('商品を削除しますか？')) return;

    state.products[category] = (state.products[category] || []).filter(p => p.id !== productId);
    delete state.inventory[category]?.[productId];
    saveState(state);
    renderAll();
    switchCategory(category);
  }
  window.deleteProduct = deleteProduct;

  function deletePurchase(purchaseId) {
    if (!confirm('購入記録を削除しますか？（在庫も戻ります）')) return;

    const state = loadState();
    const p = state.purchases.find(x => x.id === purchaseId);
    if (!p) return;

    for (const cat in p.items) {
      if (!state.inventory[cat]) state.inventory[cat] = {};
      for (const productId in p.items[cat]) {
        const qty = Number(p.items[cat][productId] ?? 0);
        const cur = Number(state.inventory[cat][productId] ?? 0);
        state.inventory[cat][productId] = Math.max(0, cur - qty);
      }
    }

    state.purchases = state.purchases.filter(x => x.id !== purchaseId);
    saveState(state);
    renderAll();
  }
  window.deletePurchase = deletePurchase;

  function deleteUsage(usageId) {
    if (!confirm('使用記録を削除しますか？（在庫を復元します）')) return;

    const state = loadState();
    const u = state.usages.find(x => x.id === usageId);
    if (!u) return;

    for (const cat in u.items) {
      if (!state.inventory[cat]) state.inventory[cat] = {};
      for (const productId in u.items[cat]) {
        const add = Number(u.items[cat][productId] ?? 0);
        state.inventory[cat][productId] = Number(state.inventory[cat][productId] ?? 0) + add;
      }
    }

    state.usages = state.usages.filter(x => x.id !== usageId);
    saveState(state);
    renderAll();
  }
  window.deleteUsage = deleteUsage;

  // ---------- Form handlers ----------
  async function onSubmitPurchase(e) {
    e.preventDefault();

    const state = loadState();
    const date = String($('purchase-date')?.value || '').trim();
    const officeId = String($('purchase-office')?.value || '').trim();

    if (!date) return alert('購入日付を入力してください。');
    if (!officeId) return alert('事業所を選択してください。');

    const items = {};
    let totalAmount = 0;
    let anyItem = false;

    for (const cat of CATEGORIES) {
      const products = state.products[cat] || [];
      const catItems = {};

      for (const product of products) {
        const inputId = `purchase-item-${cat}-${product.id}`;
        const v = Number($(inputId)?.value || 0);
        const q = Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
        if (q > 0) {
          catItems[product.id] = q;
          totalAmount += (product.amount || 0) * q;
          anyItem = true;
        }
      }

      if (Object.keys(catItems).length > 0) {
        items[cat] = catItems;
        if (!state.inventory[cat]) state.inventory[cat] = {};
        for (const productId in catItems) {
          state.inventory[cat][productId] = Number(state.inventory[cat][productId] ?? 0) + catItems[productId];
        }
      }
    }

    if (!anyItem) return alert('購入する商品を1個以上入力してください。');

    state.purchases.push({
      id: uid('purchase'),
      date,
      officeId,
      items,
      totalAmount,
      createdAt: new Date().toISOString(),
    });

    saveState(state);

    e.target.reset();
    $('purchase-date').value = date;
    renderAll();
  }

  async function onSubmitUsage(e) {
    e.preventDefault();

    const state = loadState();
    const date = String($('usage-date')?.value || '').trim();
    const officeId = String($('usage-office')?.value || '').trim();
    const recipientCompany = String($('recipient-company')?.value || '').trim();
    const memo = String($('usage-memo')?.value || '').trim();

    if (!date) return alert('使用日を入力してください。');
    if (!officeId) return alert('事業所を選択してください。');
    if (!recipientCompany) return alert('送付先を入力してください。');

    const items = {};
    let totalAmount = 0;
    let anyItem = false;

    // マルチカテゴリから使用商品を集計
    for (const cat of CATEGORIES) {
      const products = state.products[cat] || [];
      const catItems = {};

      for (const product of products) {
        const inputId = `usage-item-${cat}-${product.id}`;
        const v = Number($(inputId)?.value || 0);
        const q = Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
        if (q > 0) {
          catItems[product.id] = q;
          totalAmount += (product.amount || 0) * q;
          anyItem = true;
        }
      }

      if (Object.keys(catItems).length > 0) {
        items[cat] = catItems;
      }
    }

    if (!anyItem) return alert('使用する商品を1個以上入力してください。');

    // 在庫不足チェック
    for (const cat in items) {
      if (!state.inventory[cat]) state.inventory[cat] = {};
      const products = state.products[cat] || [];
      for (const productId in items[cat]) {
        const need = Number(items[cat][productId] ?? 0);
        const cur = Number(state.inventory[cat][productId] ?? 0);
        if (need > cur) {
          const productName = (products.find(p => p.id === productId) || {}).name || '商品';
          return alert(`${productName}の在庫が不足しています。（必要 ${need} / 在庫 ${cur}）`);
        }
      }
    }

    // 在庫減算
    for (const cat in items) {
      for (const productId in items[cat]) {
        state.inventory[cat][productId] = Number(state.inventory[cat][productId] ?? 0) - Number(items[cat][productId] ?? 0);
      }
    }

    state.usages.push({
      id: uid('usage'),
      date,
      officeId,
      recipientCompany,
      memo,
      items,
      totalAmount,
      createdAt: new Date().toISOString(),
    });

    saveState(state);

    e.target.reset();
    $('usage-date').value = date;
    renderAll();
    renderUsageItemsForm();
  }

  function renderUsageItemsForm() {
    const state = loadState();
    const formContainer = $('usage-items-container');

    if (!formContainer) return;

    const fields = [];
    for (const cat of CATEGORIES) {
      const products = state.products[cat] || [];
      if (products.length === 0) continue;

      fields.push(`<div class="col-span-full mt-4 mb-2"><h4 class="text-sm font-semibold text-gray-700">${getCategoryLabel(cat)}</h4></div>`);

      for (const p of products) {
        fields.push(`
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">${escapeHtml(p.name)}</label>
            <input type="number" id="usage-item-${cat}-${p.id}" min="0" value="0" 
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"/>
          </div>
        `);
      }
    }

    if (fields.length === 0) {
      formContainer.innerHTML = '<p class="text-gray-500 text-sm col-span-full">商品を登録してください。</p>';
    } else {
      formContainer.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 col-span-full">${fields.join('')}</div>`;
    }
  }
  window.renderUsageItemsForm = renderUsageItemsForm;

  // ---------- Init ----------
  function setDefaultDates() {
    const today = new Date().toISOString().split('T')[0];
    if ($('usage-date') && !$('usage-date').value) $('usage-date').value = today;
    if ($('purchase-date') && !$('purchase-date').value) $('purchase-date').value = today;
  }

  function ensureDefaultOfficeIfEmpty() {
    const state = loadState();
    if (state.offices.length === 0) {
      state.offices.push({ id: uid('office'), name: '本社', createdAt: new Date().toISOString() });
      saveState(state);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setDefaultDates();
    ensureDefaultOfficeIfEmpty();

    $('usage-form')?.addEventListener('submit', onSubmitUsage);
    $('purchase-form')?.addEventListener('submit', onSubmitPurchase);

    // 初期化時にフォームを生成
    setTimeout(() => {
      renderPurchaseItemsForm();
      renderUsageItemsForm();
    }, 100);

    showTab('inventory');
    renderAll();
  });

  function renderPurchaseItemsForm() {
    const state = loadState();
    const formContainer = $('purchase-items-container');

    if (!formContainer) return;

    const fields = [];
    for (const cat of CATEGORIES) {
      const products = state.products[cat] || [];
      if (products.length === 0) continue;

      fields.push(`<div class="col-span-full mt-4 mb-2"><h4 class="text-sm font-semibold text-gray-700">${getCategoryLabel(cat)}</h4></div>`);

      for (const p of products) {
        fields.push(`
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">${escapeHtml(p.name)}</label>
            <input type="number" id="purchase-item-${cat}-${p.id}" min="0" value="0" 
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"/>
          </div>
        `);
      }
    }

    if (fields.length === 0) {
      formContainer.innerHTML = '<p class="text-gray-500 text-sm col-span-full">商品を登録してください。</p>';
    } else {
      formContainer.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 col-span-full">${fields.join('')}</div>`;
    }
  }
  window.renderPurchaseItemsForm = renderPurchaseItemsForm;

  // reports.js から使えるように公開
  window.__STAMP_APP__ = {
    STORAGE_KEY,
    CATEGORIES,
    loadState,
    saveState,
  };
})();
