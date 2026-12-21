
/* =========================================
   STAFF TAB VISIBILITY CONTROL
   ========================================= */

(async function applyStaffTabVisibility() {
  try {
    const response = await fetch('/api/me', {
      credentials: 'same-origin',
      cache: 'no-store'
    });

    if (!response.ok) return;

    const result = await response.json();
    const role = String(result.user?.role || '')
      .trim()
      .toLowerCase();

    // HOD and Management can see every tab.
    if (role !== 'staff') return;

    // Staff can see only these two tabs.
    const allowedTabs = ['executive', 'team'];

    const tabButtons = document.querySelectorAll(
      'nav button[data-tab]'
    );

    tabButtons.forEach(button => {
      const tabName = button.dataset.tab;

      if (!allowedTabs.includes(tabName)) {
        button.style.display = 'none';
      }
    });

    // If the current tab is not allowed, return to Executive.
    const activeTab = document.querySelector(
      'nav button[data-tab].active'
    );

    if (
      activeTab &&
      !allowedTabs.includes(activeTab.dataset.tab)
    ) {
      if (typeof window.switchTab === 'function') {
        window.switchTab('executive');
      }
    }

    console.log('Staff tab visibility applied.');

  } catch (error) {
    console.error('Staff tab visibility error:', error);
  }
})();
