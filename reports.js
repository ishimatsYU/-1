// reports.js（ローカル完結版 / localStorage）
// 集計元は app.js が管理する localStorage データです。

(() => {
  'use strict';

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

  function ensureApp() {
    const app = window.__STAMP_APP__;
    if (!app) throw new Error('app.js が読み込まれていません。');
    return app;
  }

  function aggregateByOffice(usages) {
    const map = new Map();
    for (const u of usages) {
      const id = String(u.officeId ?? '');
      const v = Number(u.totalAmount ?? 0);
      map.set(id, (map.get(id) ?? 0) + (Number.isFinite(v) ? v : 0));
    }
    return map;
  }

  function openDetailModal(content) {
    $('detail-modal-content').innerHTML = content;
    const modal = $('detail-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  window.closeDetailModal = function() {
    const modal = $('detail-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    $('detail-modal-content').innerHTML = '';
  };

  function generateMonthlyReport() {
    const month = $('monthly-report-month')?.value;
    if (!month) return alert('月を選択してください。');

    try {
      const app = ensureApp();
      const state = app.loadState();

      const usages = state.usages.filter(u => String(u.date ?? '').startsWith(month));
      const byOffice = aggregateByOffice(usages);
      const total = usages.reduce((s, u) => s + Number(u.totalAmount ?? 0), 0);

      const rows = [...byOffice.entries()]
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([officeId, amount]) => {
          const name = state.offices.find(o => o.id === officeId)?.name ?? '(未設定)';
          const officeUsages = usages.filter(u => u.officeId === officeId);
          
          const detailHtml = `
            <div class="space-y-3">
              <h4 class="font-semibold text-gray-800">${escapeHtml(name)}</h4>
              <div class="overflow-x-auto">
                <table class="min-w-full text-sm divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">日付</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">送付先</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">メモ</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">金額</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white divide-y divide-gray-200">
                    ${officeUsages.map(u => `
                      <tr>
                        <td class="px-3 py-2">${escapeHtml(u.date ?? '')}</td>
                        <td class="px-3 py-2">${escapeHtml(u.recipientCompany ?? '')}</td>
                        <td class="px-3 py-2 text-xs">${escapeHtml(u.memo ?? '—')}</td>
                        <td class="px-3 py-2 font-semibold">${formatYen(u.totalAmount)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `;

          return `<tr>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(name)}</td>
            <td class="px-4 py-3 whitespace-nowrap font-semibold">${formatYen(amount)}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <button class="bg-blue-500 text-white px-3 py-1 rounded text-xs hover:bg-blue-600" onclick="openDetailModal(\`${escapeHtml(detailHtml)}\`)">
                詳細
              </button>
            </td>
          </tr>`;
        }).join('');

      $('monthly-report').innerHTML = `
        <div class="mb-3 text-sm text-gray-700">
          対象月：<span class="font-semibold">${escapeHtml(month)}</span>　
          合計：<span class="font-semibold">${formatYen(total)}</span>　
          件数：<span class="font-semibold">${usages.length}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">事業所</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">使用額</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase"></th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              ${rows || `<tr><td class="px-4 py-6 text-center text-gray-500" colspan="3">データがありません</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      console.error(e);
      alert(`月次集計に失敗しました\n${e.message}`);
    }
  }
  window.generateMonthlyReport = generateMonthlyReport;

  function generateYearlyReport() {
    const year = String($('yearly-report-year')?.value || '').trim();
    if (!year) return alert('年を入力してください。');

    try {
      const app = ensureApp();
      const state = app.loadState();

      const usages = state.usages.filter(u => String(u.date ?? '').startsWith(`${year}-`));
      const byOffice = aggregateByOffice(usages);
      const total = usages.reduce((s, u) => s + Number(u.totalAmount ?? 0), 0);

      const rows = [...byOffice.entries()]
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([officeId, amount]) => {
          const name = state.offices.find(o => o.id === officeId)?.name ?? '(未設定)';
          const officeUsages = usages.filter(u => u.officeId === officeId);
          
          const detailHtml = `
            <div class="space-y-3">
              <h4 class="font-semibold text-gray-800">${escapeHtml(name)}</h4>
              <div class="overflow-x-auto">
                <table class="min-w-full text-sm divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">日付</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">送付先</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">メモ</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">金額</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white divide-y divide-gray-200">
                    ${officeUsages.map(u => `
                      <tr>
                        <td class="px-3 py-2">${escapeHtml(u.date ?? '')}</td>
                        <td class="px-3 py-2">${escapeHtml(u.recipientCompany ?? '')}</td>
                        <td class="px-3 py-2 text-xs">${escapeHtml(u.memo ?? '—')}</td>
                        <td class="px-3 py-2 font-semibold">${formatYen(u.totalAmount)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `;

          return `<tr>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(name)}</td>
            <td class="px-4 py-3 whitespace-nowrap font-semibold">${formatYen(amount)}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <button class="bg-blue-500 text-white px-3 py-1 rounded text-xs hover:bg-blue-600" onclick="openDetailModal(\`${escapeHtml(detailHtml)}\`)">
                詳細
              </button>
            </td>
          </tr>`;
        }).join('');

      $('yearly-report').innerHTML = `
        <div class="mb-3 text-sm text-gray-700">
          対象年：<span class="font-semibold">${escapeHtml(year)}</span>　
          合計：<span class="font-semibold">${formatYen(total)}</span>　
          件数：<span class="font-semibold">${usages.length}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">事業所</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">使用額</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase"></th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              ${rows || `<tr><td class="px-4 py-6 text-center text-gray-500" colspan="3">データがありません</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      console.error(e);
      alert(`年次集計に失敗しました\n${e.message}`);
    }
  }
  window.generateYearlyReport = generateYearlyReport;

  function generateHalfYearlyReport() {
    const year = String($('halfyearly-report-year')?.value || '').trim();
    const half = String($('halfyearly-report-half')?.value || '').trim();

    if (!year || !half) return alert('年と期間を選択してください。');

    try {
      const app = ensureApp();
      const state = app.loadState();

      let usages = [];
      if (half === 'first') {
        // 上半期：4月〜9月
        usages = state.usages.filter(u => {
          const dateStr = String(u.date ?? '');
          if (!dateStr.startsWith(year)) return false;
          const month = dateStr.substring(5, 7);
          return month >= '04' && month <= '09';
        });
      } else if (half === 'second') {
        // 下半期：10月〜3月（年をまたぐ）
        usages = state.usages.filter(u => {
          const dateStr = String(u.date ?? '');
          // 同じ年の10月〜12月
          if (dateStr.startsWith(year)) {
            const month = dateStr.substring(5, 7);
            return month >= '10' && month <= '12';
          }
          // 次の年の1月〜3月
          const nextYear = String(Number(year) + 1);
          if (dateStr.startsWith(nextYear)) {
            const month = dateStr.substring(5, 7);
            return month >= '01' && month <= '03';
          }
          return false;
        });
      }

      const byOffice = aggregateByOffice(usages);
      const total = usages.reduce((s, u) => s + Number(u.totalAmount ?? 0), 0);

      const halfLabel = half === 'first' ? '上半期（4月〜9月）' : '下半期（10月〜3月）';

      const rows = [...byOffice.entries()]
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([officeId, amount]) => {
          const name = state.offices.find(o => o.id === officeId)?.name ?? '(未設定)';
          const officeUsages = usages.filter(u => u.officeId === officeId);
          
          const detailHtml = `
            <div class="space-y-3">
              <h4 class="font-semibold text-gray-800">${escapeHtml(name)}</h4>
              <div class="overflow-x-auto">
                <table class="min-w-full text-sm divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">日付</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">送付先</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">メモ</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">金額</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white divide-y divide-gray-200">
                    ${officeUsages.map(u => `
                      <tr>
                        <td class="px-3 py-2">${escapeHtml(u.date ?? '')}</td>
                        <td class="px-3 py-2">${escapeHtml(u.recipientCompany ?? '')}</td>
                        <td class="px-3 py-2 text-xs">${escapeHtml(u.memo ?? '—')}</td>
                        <td class="px-3 py-2 font-semibold">${formatYen(u.totalAmount)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `;

          return `<tr>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(name)}</td>
            <td class="px-4 py-3 whitespace-nowrap font-semibold">${formatYen(amount)}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <button class="bg-blue-500 text-white px-3 py-1 rounded text-xs hover:bg-blue-600" onclick="openDetailModal(\`${escapeHtml(detailHtml)}\`)">
                詳細
              </button>
            </td>
          </tr>`;
        }).join('');

      $('halfyearly-report').innerHTML = `
        <div class="mb-3 text-sm text-gray-700">
          対象期間：<span class="font-semibold">${year}年 ${halfLabel}</span>　
          合計：<span class="font-semibold">${formatYen(total)}</span>　
          件数：<span class="font-semibold">${usages.length}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">事業所</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">使用額</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase"></th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              ${rows || `<tr><td class="px-4 py-6 text-center text-gray-500" colspan="3">データがありません</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } catch (e) {
      console.error(e);
      alert(`半期集計に失敗しました\n${e.message}`);
    }
  }
  window.generateHalfYearlyReport = generateHalfYearlyReport;

  window.openDetailModal = openDetailModal;
})();
