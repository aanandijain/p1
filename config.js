/* ============================================================
   app.js — UI logic
   ============================================================ */
(() => {
  'use strict';

  const CFG = window.FIXMATE_CONFIG || { API_URL:'', USE_MOCK:true };

  /* ---------- 1. Service catalogue (edit freely) ---------- */
  const SERVICES = [
    { id:'electrician', icon:'⚡', name:'Electrician',  desc:'Wiring, switches, MCB, fault finding and installations.', price:199, eta:'60 min' },
    { id:'fan',         icon:'🌀', name:'Fan Repair',   desc:'Ceiling, table and exhaust fan repair, balancing and rewinding.', price:149, eta:'45 min' },
    { id:'plumber',     icon:'🚿', name:'Plumbing',     desc:'Leaks, taps, blocked drains, tank and pipeline work.', price:179, eta:'60 min' },
    { id:'ac',          icon:'❄️', name:'AC Service',   desc:'Deep cleaning, gas refill, installation and uninstallation.', price:499, eta:'90 min' },
    { id:'appliance',   icon:'🔧', name:'Appliance Repair', desc:'Washing machine, fridge, microwave and mixer grinders.', price:249, eta:'90 min' },
    { id:'carpenter',   icon:'🪚', name:'Carpenter',    desc:'Door repair, hinges, furniture assembly and fittings.', price:229, eta:'120 min' },
    { id:'painting',    icon:'🎨', name:'Painting',     desc:'Touch-ups, single rooms to full-home repainting.', price:899, eta:'Next day' },
    { id:'cleaning',    icon:'🧽', name:'Deep Cleaning',desc:'Kitchen, bathroom and full-home deep cleaning.', price:799, eta:'Next day' }
  ];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const inr = n => '₹' + n.toLocaleString('en-IN');

  /* ---------- 2. Toast ---------- */
  const toastStack = $('#toastStack');
  function toast(message, type = 'info', ms = 4200) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastStack.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      el.addEventListener('animationend', () => el.remove(), { once: true });
    }, ms);
  }

  /* ---------- 3. Populate every <select> of services ---------- */
  function populateServiceSelects() {
    const options = SERVICES.map(s => `<option value="${s.id}">${s.icon} ${s.name} — from ${inr(s.price)}</option>`).join('');
    ['quickService', 'service'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.insertAdjacentHTML('beforeend', options);
    });
  }

  /* ---------- 4. Render service cards ---------- */
  const grid = $('#serviceGrid');
  const emptyMsg = $('#serviceEmpty');

  function renderServices(list) {
    grid.innerHTML = list.map(s => `
      <button class="service-card reveal" type="button" data-service="${s.id}">
        <span class="service-icon" aria-hidden="true">${s.icon}</span>
        <h3>${s.name}</h3>
        <p>${s.desc}</p>
        <span class="service-meta">
          <span class="service-price">From ${inr(s.price)}</span>
          <span class="service-eta">${s.eta}</span>
        </span>
      </button>
    `).join('');
    emptyMsg.hidden = list.length > 0;
    observeReveals();
  }

  /* ---------- 5. Search filter ---------- */
  const searchInput = $('#serviceSearch');
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) return renderServices(SERVICES);
    renderServices(SERVICES.filter(s =>
      (s.name + ' ' + s.desc + ' ' + s.id).toLowerCase().includes(q)
    ));
  });

  /* ---------- 6. Card click -> prefill booking form ---------- */
  grid.addEventListener('click', e => {
    const card = e.target.closest('[data-service]');
    if (!card) return;
    const id = card.dataset.service;
    $('#service').value = id;
    document.getElementById('book').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#name').focus({ preventScroll: true });
  });

  /* ---------- 7. Hero quick-book ---------- */
  $('#quickBook').addEventListener('submit', e => {
    e.preventDefault();
    const svc = $('#quickService').value;
    const pin = $('#quickPin').value.trim();
    if (!svc) return toast('Choose the service you need.', 'error');
    if (!/^\d{6}$/.test(pin)) return toast('Enter a valid 6-digit PIN code.', 'error');

    $('#service').value = svc;
    document.getElementById('book').scrollIntoView({ behavior: 'smooth' });
    toast(`Great — pros available in ${pin}. Pick a slot below.`, 'success');
  });

  /* ---------- 8. Booking form ---------- */
  const form = $('#bookingForm');
  const submitBtn = $('#submitBtn');
  const dateInput = $('#date');

  // earliest bookable date = today
  const today = new Date();
  dateInput.min = today.toISOString().split('T')[0];

  function validate(data) {
    if (!data.name || data.name.length < 2) return 'Please enter your full name.';
    if (!/^[6-9]\d{9}$/.test(data.phone)) return 'Enter a valid 10-digit mobile number.';
    if (!data.service) return 'Please select a service.';
    if (!data.date) return 'Please choose a date.';
    if (!data.slot) return 'Please choose a time slot.';
    if (!data.address || data.address.length < 10) return 'Please enter a complete address.';
    return null;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const fd = new FormData(form);
    const data = Object.fromEntries(fd.entries());

    // honeypot — bots fill it, humans never see it
    if (data.company) return;

    const error = validate(data);
    if (error) return toast(error, 'error');

    delete data.company;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Booking…';

    try {
      const res = await submitBooking(data);
      if (res.ok) {
        toast('Booking confirmed! We\'ll call you on ' + data.phone + ' shortly.', 'success', 6000);
        form.reset();
        dateInput.min = new Date().toISOString().split('T')[0];
      } else {
        toast(res.error || 'Something went wrong. Please try again.', 'error');
      }
    } catch (err) {
      console.error(err);
      toast('Network error. Please try again.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm booking';
    }
  });

  /* ---------- 9. The one backend call ---------- */
  async function submitBooking(payload) {
    if (CFG.USE_MOCK || !CFG.API_URL) {
      await new Promise(r => setTimeout(r, 800));   // fake latency for demo
      console.log('[MOCK] booking payload →', payload);
      return { ok: true };
    }

    const res = await fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    let json = {};
    try { json = await res.json(); } catch { /* non-JSON response */ }

    if (!res.ok) return { ok: false, error: json.error || `Server error (${res.status})` };
    return { ok: true, id: json.id };
  }

  /* ---------- 10. Scroll reveal ---------- */
  let observer;
  function observeReveals() {
    if (!('IntersectionObserver' in window)) {
      $$('.reveal').forEach(el => el.classList.add('is-visible'));
      return;
    }
    observer = observer || new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          observer.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    $$('.reveal:not(.is-visible)').forEach(el => observer.observe(el));
  }

  /* ---------- 11. Mobile nav ---------- */
  const navToggle = $('#navToggle');
  const nav = $('#nav');
  navToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', e => {
    if (e.target.tagName === 'A') {
      nav.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    }
  });

  /* ---------- 12. Init ---------- */
  populateServiceSelects();
  renderServices(SERVICES);
  $('#year').textContent = new Date().getFullYear();
})();