(() => {
  const cfg = window.LOCALBIZ_CONFIG;
  const store = window.LocalBizStore;
  const api = window.LocalBizAPI;
  let lang = localStorage.getItem('localbiz-lang') || 'en';

  const strings = {
    en:{navServices:'Services',navBooking:'Book',navReviews:'Reviews',navContact:'Contact',eyebrow:'Premium local business experience',heroEm:'made easier to discover, trust and contact.',heroText:'A beautiful mobile-first storefront with services, offers, reviews and instant WhatsApp enquiries.',whatsappCta:'Chat on WhatsApp',bookCta:'Book now',trust1:'Fast response',trust2:'Mobile friendly',trust3:'Easy booking',openNow:'Open today',ratingLabel:'customer rating',replyLabel:'typical reply',todayOffer:"TODAY'S OFFER",offerText:'Free dessert on orders above ₹699',servicesEyebrow:'What we offer',servicesTitle:'Choose what you need.',bookingEyebrow:'Appointments',bookingTitle:'Reserve a time in seconds.',bookingText:'Your request is securely saved and can also be sent to the business on WhatsApp.',phoneLabel:'Phone',dateLabel:'Date',timeLabel:'Time',serviceLabel:'Service',bookWhatsapp:'Save & send on WhatsApp',whyEyebrow:'Why customers choose us',whyTitle:'Local trust. Modern convenience.',whyText:'Clear pricing, quick replies and a simple experience from discovery to enquiry.',feature1:'WhatsApp-first enquiries',feature2:'Transparent service details',feature3:'Bengali + English support',reviewsEyebrow:'Customer stories',reviewsTitle:'Good service gets remembered.',contactEyebrow:'Ready to enquire?',contactTitle:'Tell us what you need.',nameLabel:'Your name',needLabel:'What do you need?',sendWhatsapp:'Save & send via WhatsApp'},
    bn:{navServices:'সেবা',navBooking:'বুকিং',navReviews:'রিভিউ',navContact:'যোগাযোগ',eyebrow:'আপনার এলাকার ব্যবসার প্রিমিয়াম ডিজিটাল অভিজ্ঞতা',heroEm:'খুঁজে পাওয়া, বিশ্বাস করা আর যোগাযোগ করা এখন আরও সহজ।',heroText:'সেবা, অফার, রিভিউ এবং তাৎক্ষণিক WhatsApp enquiry সহ সুন্দর mobile-first storefront।',whatsappCta:'WhatsApp-এ কথা বলুন',bookCta:'এখনই বুক করুন',trust1:'দ্রুত উত্তর',trust2:'মোবাইল ফ্রেন্ডলি',trust3:'সহজ বুকিং',openNow:'আজ খোলা',ratingLabel:'কাস্টমার রেটিং',replyLabel:'সাধারণ উত্তর সময়',todayOffer:'আজকের অফার',offerText:'₹৬৯৯-এর বেশি অর্ডারে ফ্রি ডেজার্ট',servicesEyebrow:'আমাদের সেবা',servicesTitle:'আপনার প্রয়োজন বেছে নিন।',bookingEyebrow:'অ্যাপয়েন্টমেন্ট',bookingTitle:'কয়েক সেকেন্ডেই সময় বুক করুন।',bookingText:'অনুরোধটি নিরাপদে সেভ হবে এবং WhatsApp-এ ব্যবসায় পাঠানো যাবে।',phoneLabel:'ফোন',dateLabel:'তারিখ',timeLabel:'সময়',serviceLabel:'সেবা',bookWhatsapp:'সেভ করে WhatsApp-এ পাঠান',whyEyebrow:'কেন আমাদের বেছে নেবেন',whyTitle:'স্থানীয় বিশ্বাস। আধুনিক সুবিধা।',whyText:'পরিষ্কার মূল্য, দ্রুত উত্তর এবং enquiry পর্যন্ত সহজ অভিজ্ঞতা।',feature1:'WhatsApp-first enquiry',feature2:'পরিষ্কার service details',feature3:'বাংলা + English support',reviewsEyebrow:'কাস্টমারের অভিজ্ঞতা',reviewsTitle:'ভালো পরিষেবা মানুষ মনে রাখে।',contactEyebrow:'যোগাযোগ করতে চান?',contactTitle:'আপনার কী প্রয়োজন বলুন।',nameLabel:'আপনার নাম',needLabel:'আপনার কী প্রয়োজন?',sendWhatsapp:'সেভ করে WhatsApp-এ পাঠান'}
  };
  const waLink = message => `https://wa.me/${cfg.business.whatsappNumber}?text=${encodeURIComponent(message)}`;
  const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting) entry.target.classList.add('visible'); }), {threshold:.12});

  function render(){
    document.documentElement.lang=lang==='bn'?'bn':'en';
    document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=strings[lang][el.dataset.i18n]||el.textContent});
    document.querySelectorAll('[data-business-name]').forEach(el=>el.textContent=cfg.business.name);
    document.querySelectorAll('[data-business-hours]').forEach(el=>el.textContent=cfg.business.hours);
    document.querySelectorAll('[data-business-address]').forEach(el=>el.textContent=cfg.business.address);
    document.querySelectorAll('[data-business-phone]').forEach(el=>el.textContent=cfg.business.phoneDisplay);
    document.getElementById('serviceGrid').innerHTML=cfg.services.map((s,i)=>`<article class="service-card reveal" style="--delay:${i*70}ms"><span class="service-icon">${s.icon}</span><h3>${s.title[lang]}</h3><p>${s.description[lang]}</p><strong>${s.price}</strong></article>`).join('');
    document.getElementById('reviewGrid').innerHTML=cfg.reviews.map(r=>`<blockquote class="review-card reveal"><div class="stars">★★★★★</div><p>“${r.text[lang]}”</p><cite>${r.name}</cite></blockquote>`).join('');
    document.getElementById('bookingService').innerHTML=cfg.services.map(s=>`<option value="${s.title.en}">${s.title[lang]} — ${s.price}</option>`).join('');
    const msg=lang==='bn'?`নমস্কার, ${cfg.business.name} সম্পর্কে জানতে চাই।`:`Hi, I'd like to enquire about ${cfg.business.name}.`;
    document.getElementById('whatsappHero').href=waLink(msg); document.getElementById('floatingWhatsapp').href=waLink(msg); document.getElementById('langToggle').textContent=lang==='en'?'বাংলা':'English';
    document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));
  }

  async function saveLead(data){
    try { await api.createLead(data); return 'synced'; }
    catch { store.addLead(data); return 'local'; }
  }
  async function saveBooking(data){
    try { await api.createBooking(data); return 'synced'; }
    catch { store.addBooking(data); return 'local'; }
  }

  document.getElementById('langToggle').addEventListener('click',()=>{lang=lang==='en'?'bn':'en';localStorage.setItem('localbiz-lang',lang);render();});
  document.getElementById('leadForm').addEventListener('submit',async e=>{
    e.preventDefault(); const name=document.getElementById('leadName').value.trim(); const need=document.getElementById('leadNeed').value.trim();
    const mode=await saveLead({name,need}); document.getElementById('leadStatus').textContent=mode==='synced'?(lang==='bn'?'Lead server-এ সেভ হয়েছে। WhatsApp খুলছে…':'Lead synced to server. Opening WhatsApp…'):(lang==='bn'?'Server offline—এই browser-এ backup সেভ হয়েছে।':'Server offline—saved as a local backup.');
    const msg=lang==='bn'?`নমস্কার, আমি ${name}। আমার প্রয়োজন: ${need}`:`Hi, I'm ${name}. I need: ${need}`; window.open(waLink(msg),'_blank','noopener'); e.currentTarget.reset();
  });
  document.getElementById('bookingForm').addEventListener('submit',async e=>{
    e.preventDefault(); const data={name:document.getElementById('bookingName').value.trim(),phone:document.getElementById('bookingPhone').value.trim(),date:document.getElementById('bookingDate').value,time:document.getElementById('bookingTime').value,service:document.getElementById('bookingService').value};
    const mode=await saveBooking(data); document.getElementById('bookingStatus').textContent=mode==='synced'?(lang==='bn'?'Booking server-এ সেভ হয়েছে। WhatsApp খুলছে…':'Booking synced to server. Opening WhatsApp…'):(lang==='bn'?'Server offline—এই browser-এ backup সেভ হয়েছে।':'Server offline—saved as a local backup.');
    const msg=`Booking request for ${cfg.business.name}\nName: ${data.name}\nPhone: ${data.phone}\nService: ${data.service}\nDate: ${data.date}\nTime: ${data.time}`; window.open(waLink(msg),'_blank','noopener'); e.currentTarget.reset(); render();
  });
  document.getElementById('bookingDate').min=new Date().toISOString().slice(0,10); document.getElementById('year').textContent=new Date().getFullYear(); render();
  if('serviceWorker' in navigator&&location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();