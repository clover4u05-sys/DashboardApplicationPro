
/* =====================================================
   DASHBOARD APPLICATION PRO
   GLOBAL SERVER SYNC SYSTEM
   ===================================================== */

(function () {
  'use strict';

  const API = '/api';

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });

    if (response.status === 401) {
      window.location.href = '/login.html';
      throw new Error('Session expired. Please login again.');
    }

    const result = await response.json();

    if (!response.ok || result.ok === false) {
      throw new Error(result.error || 'Server request failed.');
    }

    return result;
  }

  // LOAD DATA FROM RAILWAY SERVER
  async function load(key) {
    const result = await request(
      `${API}/data/${encodeURIComponent(key)}`
    );

    return {
      data: result.data,
      updatedAt: result.updatedAt,
      updatedBy: result.updatedBy
    };
  }

  // SAVE DATA TO RAILWAY SERVER
  async function save(key, data) {
    return await request(
      `${API}/data/${encodeURIComponent(key)}`,
      {
        method: 'POST',
        body: JSON.stringify({ data })
      }
    );
  }

  // LIVE UPDATE FROM OTHER BROWSERS
  // LIVE UPDATE FROM OTHER BROWSERS
  // POLLING FALLBACK - CHECK SERVER EVERY 3 SECONDS
  function subscribe(key, callback) {
    let lastUpdatedAt = null;
    let stopped = false;
    let checking = false;

    async function checkForUpdates() {
      if (stopped || checking) return;

      checking = true;

      try {
        const result = await load(key);

        if (lastUpdatedAt === null) {
          lastUpdatedAt = result.updatedAt || null;
        } else if (
          result.updatedAt &&
          result.updatedAt !== lastUpdatedAt
        ) {
          lastUpdatedAt = result.updatedAt;
          callback({
            type: 'data-updated',
            key: key,
            updatedAt: result.updatedAt,
            updatedBy: result.updatedBy
          });
        }
      } catch (error) {
        console.warn('Dashboard polling sync failed:', error);
      } finally {
        checking = false;
      }
    }

    checkForUpdates();

    const timer = setInterval(checkForUpdates, 3000);

    return function unsubscribe() {
      stopped = true;
      clearInterval(timer);
    };
  }

  // PUBLIC SYNC FUNCTIONS
  window.DashboardSync = {
    load,
    save,
    subscribe
  };

  console.log('Dashboard Server Sync initialized.');

})();
