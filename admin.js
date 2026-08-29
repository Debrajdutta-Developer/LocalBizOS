(() => {
  const store = window.LocalBizStore;
  const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const fmt = iso => new Date(iso).toLocaleString();

  function statusSelect(type, id, current, values) {
    return `<select data-type="${type}" data-id="${esc(id)}">${values.map(v => `<option ${v===current?'selected':''}>${v}</option>`).join('')}</select>`;
  }

  function render() {
    const leads = store.getLeads();
    const bookings = store.getBookings();
    document.getElementById('leadCount').textContent = leads.length;
    document.getElementById('bookingCount').textContent = bookings.length;
    document.getElementById('openCount').textContent = leads.filter(x => !['WON','LOST'].includes(x.status)).length + bookings.filter(x => !['DONE','CANCELLED'].includes(x.status)).length;
    document.getElementById('leadRows').innerHTML = leads.length ? leads.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.need)}</td><td>${fmt(x.createdAt)}</td><td>${statusSelect('lead',x.id,x.status,['NEW','CONTACTED','WON','LOST'])}</td></tr>`).join('') : '<tr><td colspan="4">No leads yet.</td></tr>';
    document.getElementById('bookingRows').innerHTML = bookings.length ? bookings.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.phone)}</td><td>${esc(x.date)} ${esc(x.time)}</td><td>${esc(x.service)}</td><td>${statusSelect('booking',x.id,x.status,['PENDING','CONFIRMED','DONE','CANCELLED'])}</td></tr>`).join('') : '<tr><td colspan="5">No bookings yet.</td></tr>';
  }

  document.addEventListener('change', e => {
    const el = e.target.closest('select[data-type]');
    if (!el) return;
    if (el.dataset.type === 'lead') store.updateLead(el.dataset.id, { status: el.value });
    else store.updateBooking(el.dataset.id, { status: el.value });
    render();
  });

  document.getElementById('clearData').addEventListener('click', () => {
    if (confirm('Clear all LocalBizOS demo leads and bookings from this browser?')) { store.clearDemoData(); render(); }
  });

  render();
})();
