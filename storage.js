(() => {
  const KEYS = { leads: 'localbiz-leads-v2', bookings: 'localbiz-bookings-v2' };
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const add = (key, item) => { const items = read(key); items.unshift(item); write(key, items); return item; };
  window.LocalBizStore = {
    getLeads: () => read(KEYS.leads),
    getBookings: () => read(KEYS.bookings),
    addLead: data => add(KEYS.leads, { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, status: 'NEW', createdAt: new Date().toISOString(), ...data }),
    addBooking: data => add(KEYS.bookings, { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, status: 'PENDING', createdAt: new Date().toISOString(), ...data }),
    updateLead: (id, patch) => { const items = read(KEYS.leads).map(x => x.id === id ? { ...x, ...patch } : x); write(KEYS.leads, items); },
    updateBooking: (id, patch) => { const items = read(KEYS.bookings).map(x => x.id === id ? { ...x, ...patch } : x); write(KEYS.bookings, items); },
    clearDemoData: () => { localStorage.removeItem(KEYS.leads); localStorage.removeItem(KEYS.bookings); }
  };
})();
