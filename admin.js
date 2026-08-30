(() => {
  const api = window.LocalBizAPI;
  const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const fmt = iso => new Date(iso).toLocaleString();
  const loginView = document.getElementById('loginView');
  const dashboardView = document.getElementById('dashboardView');

  function statusSelect(type,id,current,values){return `<select data-type="${type}" data-id="${esc(id)}">${values.map(v=>`<option ${v===current?'selected':''}>${v}</option>`).join('')}</select>`;}
  function showLogin(message='') { loginView.classList.remove('hidden'); dashboardView.classList.add('hidden'); document.getElementById('loginStatus').textContent=message; }
  function showDashboard(){ loginView.classList.add('hidden'); dashboardView.classList.remove('hidden'); }

  async function render(){
    try {
      const [leads,bookings]=await Promise.all([api.getLeads(),api.getBookings()]);
      showDashboard();
      document.getElementById('leadCount').textContent=leads.length;
      document.getElementById('bookingCount').textContent=bookings.length;
      document.getElementById('openCount').textContent=leads.filter(x=>!['WON','LOST'].includes(x.status)).length+bookings.filter(x=>!['DONE','CANCELLED'].includes(x.status)).length;
      document.getElementById('leadRows').innerHTML=leads.length?leads.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.need)}</td><td>${fmt(x.createdAt)}</td><td>${statusSelect('lead',x.id,x.status,['NEW','CONTACTED','WON','LOST'])}</td></tr>`).join(''):'<tr><td colspan="4">No leads yet.</td></tr>';
      document.getElementById('bookingRows').innerHTML=bookings.length?bookings.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.phone)}</td><td>${esc(x.date)} ${esc(x.time)}</td><td>${esc(x.service)}</td><td>${statusSelect('booking',x.id,x.status,['PENDING','CONFIRMED','DONE','CANCELLED'])}</td></tr>`).join(''):'<tr><td colspan="5">No bookings yet.</td></tr>';
    } catch(error) {
      if (error.status===401) { api.logout(); showLogin('Session expired. Sign in again.'); }
      else showLogin('Backend unavailable. Start the LocalBizOS server first.');
    }
  }

  document.getElementById('loginForm').addEventListener('submit',async e=>{e.preventDefault();const status=document.getElementById('loginStatus');status.textContent='Signing in…';try{await api.login(document.getElementById('username').value.trim(),document.getElementById('password').value);document.getElementById('password').value='';await render();}catch(error){status.textContent=error.status===429?'Too many attempts. Try again later.':'Invalid credentials or backend unavailable.';}});
  document.addEventListener('change',async e=>{const el=e.target.closest('select[data-type]');if(!el)return;el.disabled=true;try{if(el.dataset.type==='lead')await api.updateLead(el.dataset.id,el.value);else await api.updateBooking(el.dataset.id,el.value);await render();}catch{el.disabled=false;alert('Could not update status.');}});
  document.getElementById('refreshData').addEventListener('click',render);
  document.getElementById('logout').addEventListener('click',()=>{api.logout();showLogin('Signed out.');});
  if(api.isLoggedIn()) render(); else showLogin();
})();