(() => {
  const TOKEN_KEY = 'localbizos-admin-token';
  async function request(path, options = {}) {
    const headers = { 'content-type': 'application/json', ...(options.headers || {}) };
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
    return data;
  }
  window.LocalBizAPI = {
    async createLead(payload) { return request('/api/leads', { method:'POST', body:JSON.stringify(payload) }); },
    async createBooking(payload) { return request('/api/bookings', { method:'POST', body:JSON.stringify(payload) }); },
    async login(username, password) {
      const data = await request('/api/admin/login', { method:'POST', body:JSON.stringify({username,password}) });
      localStorage.setItem(TOKEN_KEY, data.token); return data;
    },
    logout() { localStorage.removeItem(TOKEN_KEY); },
    isLoggedIn() { return Boolean(localStorage.getItem(TOKEN_KEY)); },
    async getLeads() { return request('/api/admin/leads'); },
    async getBookings() { return request('/api/admin/bookings'); },
    async updateLead(id,status) { return request(`/api/admin/leads/${encodeURIComponent(id)}`, { method:'PATCH', body:JSON.stringify({status}) }); },
    async updateBooking(id,status) { return request(`/api/admin/bookings/${encodeURIComponent(id)}`, { method:'PATCH', body:JSON.stringify({status}) }); }
  };
})();
