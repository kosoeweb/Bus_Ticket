// =========================================================================
// admin-core.js — Firebase, PIN Auth, Cache, Bookings, Slip Attach & JPG
// =========================================================================

const firebaseConfig = {
  apiKey: "AIzaSyBSDvZ8XrVuvD8Pl-Lvfgzddf3ql6huwBw",
  authDomain: "my-apps-3b25d.firebaseapp.com",
  projectId: "my-apps-3b25d",
  storageBucket: "my-apps-3b25d.firebasestorage.app",
  messagingSenderId: "687230598862",
  appId: "1:687230598862:web:34991e11cceaca97cdda9f"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
try {
  db.settings({ experimentalForceLongPolling: true });
} catch (e) {}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Multi-CDN Lazy Script Loader
function loadScriptWithFallback(urls, globalCheckFn, friendlyName) {
  if (globalCheckFn()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (globalCheckFn()) return resolve();
      if (idx >= urls.length) {
        return reject(new Error(`${friendlyName} ကို ခေါ်ယူ၍ မရပါ။ အင်တာနက်လိုင်း စစ်ဆေးပြီး ထပ်မံကြိုးစားပါ။`));
      }
      const s = document.createElement('script');
      s.src = urls[idx++];
      s.async = true;
      s.onload = () => (globalCheckFn() ? resolve() : tryNext());
      s.onerror = () => { s.remove(); tryNext(); };
      document.head.appendChild(s);
    };
    tryNext();
  });
}

function ensureQRiousLoaded() {
  return loadScriptWithFallback(
    [
      'https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js',
      'https://cdn.jsdelivr.net/npm/qrious@4.0.2/dist/qrious.min.js',
      'https://unpkg.com/qrious@4.0.2/dist/qrious.min.js'
    ],
    () => typeof window.QRious !== 'undefined',
    'QR Code Library'
  );
}

function ensurePdfLibLoaded() {
  return loadScriptWithFallback(
    [
      'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
      'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
      'https://unpkg.com/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js'
    ],
    () => typeof window.html2pdf !== 'undefined',
    'PDF Library'
  );
}

function ensureQrScannerLibLoaded() {
  return loadScriptWithFallback(
    [
      'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
      'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'
    ],
    () => typeof window.Html5Qrcode !== 'undefined',
    'QR Scanner Library'
  );
}

async function createQrImageElement(text, size = 240) {
  await ensureQRiousLoaded();
  const qr = new window.QRious({
    value: String(text || ''),
    size,
    background: '#ffffff',
    foreground: '#0f172a',
    level: 'M'
  });
  const dataUrl = qr.toDataURL('image/png');
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(qr.canvas);
    img.src = dataUrl;
  });
}

// Safe Logo Preload via Fetch Blob (Prevents Tainted Canvas)
let preloadedAdminLogo = null;
(async function preloadLogoSafely() {
  try {
    const res = await fetch('logo.png', { cache: 'force-cache' });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { preloadedAdminLogo = img; };
    img.src = url;
  } catch (e) {}
})();

function normalizeDigits(str) {
  const mmDigits = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];
  return String(str || '').replace(/[၀-၉]/g, d => mmDigits.indexOf(d));
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

function triggerPwaInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(() => { deferredInstallPrompt = null; });
  } else if (window.bootstrap) {
    new bootstrap.Modal(document.getElementById('pwaInstallGuideModal')).show();
  }
}

function setDbConnectionStatus(status, errMsg = "") {
  const badge = document.getElementById('dbStatusBadge');
  const errBanner = document.getElementById('dbErrorAlert');
  if (status === 'connected') {
    badge.className = 'badge bg-success';
    badge.innerHTML = `<i class="fa-solid fa-circle-check me-1"></i>DB Online`;
    errBanner.classList.add('d-none');
  } else if (status === 'cached') {
    badge.className = 'badge bg-info text-dark';
    badge.innerHTML = `<i class="fa-solid fa-bolt me-1"></i>Syncing...`;
    errBanner.classList.add('d-none');
  } else {
    badge.className = 'badge bg-danger';
    badge.innerHTML = `<i class="fa-solid fa-circle-xmark me-1"></i>DB Error`;
    errBanner.classList.remove('d-none');
    document.getElementById('dbErrorText').textContent = errMsg;
  }
}

function switchMobileTab(deskBtnId, mobBtnId) {
  const deskBtn = document.getElementById(deskBtnId);
  if (deskBtn) deskBtn.click();
  document.querySelectorAll('.mobile-nav-btn').forEach(b => b.classList.remove('active'));
  const mobBtn = document.getElementById(mobBtnId);
  if (mobBtn) mobBtn.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncMobileNav(deskBtnId) {
  const map = {
    'desk-tab-dashboard': 'mob-nav-dashboard',
    'desk-tab-manifest': 'mob-nav-manifest',
    'desk-tab-setup': 'mob-nav-setup',
    'desk-tab-scanner': 'mob-nav-scanner'
  };
  document.querySelectorAll('.mobile-nav-btn').forEach(b => b.classList.remove('active'));
  const mobBtn = document.getElementById(map[deskBtnId]);
  if (mobBtn) mobBtn.classList.add('active');
}

// =========================================================================
// SHARED APPLICATION STATE
// =========================================================================
let storedAdminPin = "1234";
let pinLoadedPromise = null;
let isPinLoadedFromDb = false;

let busTypes = [];
let trips = [];
let tripsMap = {};
let bookings = [];
let olderBookings = [];
let lastBookingDocSnap = null;
let visibleActiveLimit = 25;
let autoReleaseMinutes = 30;
let autoReleaseTimer = null;
let isReleasingExpired = false;

const seenBookingIds = new Set();
let bookingsSnapshotInitialized = false;
let archivedTripsLoaded = false;
let unsubActiveTrips = null;
let unsubRecentBookings = null;
let isAdminBootstrapped = false;

let currentEditingBooking = null;
let adminJpgFilename = "Ticket.jpg";
let html5QrScanner = null;
let lastScannedCode = "";
let lastScannedTime = 0;
let adminQrImage = "";
let activeAdminTicketPrintData = null;

const ADMIN_CACHE_KEY = 'utt_admin_v10_cache';
const formatMMK = (n) => Number(n || 0).toLocaleString('en-US') + ' MMK';

function saveAdminLocalCache() {
  try {
    const slimBookings = bookings.slice(0, 60).map(b => ({ ...b, paymentSlip: null }));
    localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify({
      ts: Date.now(),
      busTypes,
      trips: trips.filter(t => (t.status || 'active') === 'active'),
      bookings: slimBookings,
      autoReleaseMinutes
    }));
  } catch (e) {}
}

function hydrateAdminFromCache() {
  try {
    const raw = localStorage.getItem(ADMIN_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.busTypes)) {
      busTypes = parsed.busTypes;
      if (typeof renderBusTypesUI === 'function') renderBusTypesUI();
    }
    if (Array.isArray(parsed.trips)) {
      trips = parsed.trips;
      tripsMap = {};
      trips.forEach(t => { tripsMap[t.id] = t; });
      if (typeof renderTripsUI === 'function') renderTripsUI();
      if (typeof populateManifestDropdown === 'function') populateManifestDropdown();
      if (typeof populateScannerTripSelect === 'function') populateScannerTripSelect();
    }
    if (Array.isArray(parsed.bookings)) {
      bookings = parsed.bookings;
      renderAdminBookingsTable();
      updateDashboardKPIs();
    }
    if (typeof parsed.autoReleaseMinutes === 'number') {
      autoReleaseMinutes = parsed.autoReleaseMinutes;
      updateAutoReleaseLabel();
    }
    setDbConnectionStatus('cached');
  } catch (e) {}
}

function updateAutoReleaseLabel() {
  const lbl = document.getElementById('autoReleaseMinsLabel');
  const inp = document.getElementById('setAutoReleaseMins');
  if (lbl) lbl.textContent = autoReleaseMinutes > 0 ? autoReleaseMinutes : 'OFF';
  if (inp) inp.value = autoReleaseMinutes;
}

function resetDashboardPagination() {
  visibleActiveLimit = 25;
}

function showMoreBookingRows() {
  visibleActiveLimit += 25;
  renderAdminBookingsTable();
}

function playAlertBell() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch (e) {}
}

// =========================================================================
// PIN SECURITY & BOOTSTRAP
// =========================================================================
function initAdminSecurity() {
  const pinStatus = document.getElementById('pinDbStatusText');
  if (pinStatus) pinStatus.textContent = 'Database နှင့် ချိတ်ဆက်နေသည်...';

  pinLoadedPromise = db.collection('app_settings').doc('security').get()
    .then(doc => {
      isPinLoadedFromDb = true;
      setDbConnectionStatus('connected');
      if (doc.exists && doc.data().adminPin) {
        storedAdminPin = normalizeDigits(String(doc.data().adminPin).trim());
      }
      if (pinStatus) {
        pinStatus.className = 'text-success mt-2 fw-semibold';
        pinStatus.style.fontSize = '0.74rem';
        pinStatus.textContent = 'Database ချိတ်ဆက်ပြီးပါပြီ';
      }
    })
    .catch(err => {
      setDbConnectionStatus('error', err.message);
      if (pinStatus) {
        pinStatus.className = 'text-danger mt-2 fw-semibold';
        pinStatus.style.fontSize = '0.74rem';
        pinStatus.textContent = 'DB Error: ' + (err.message || 'ချိတ်ဆက်မရပါ');
      }
    });

  if (sessionStorage.getItem('utt_admin_unlocked') === 'true') {
    document.getElementById('pinLockOverlay').style.display = 'none';
    bootstrapAdminData();
  }
  return pinLoadedPromise;
}

async function verifyAdminPin(e) {
  e.preventDefault();
  const btn = document.getElementById('btnPinSubmit');
  const errEl = document.getElementById('pinErrorMsg');
  errEl.classList.add('d-none');

  btn.disabled = true;
  btn.innerHTML = `စစ်ဆေးနေသည်...`;

  try {
    if (pinLoadedPromise && !isPinLoadedFromDb) {
      await Promise.race([
        pinLoadedPromise,
        new Promise(resolve => setTimeout(resolve, 8000))
      ]);
    }
  } catch (err) {}

  const rawVal = document.getElementById('adminPinInput').value.trim();
  const entered = normalizeDigits(rawVal);
  const expected = normalizeDigits(storedAdminPin);

  btn.disabled = false;
  btn.innerHTML = `<i class="fa-solid fa-unlock-keyhole me-2"></i> ဝင်ရောက်မည်`;

  if (entered === expected) {
    sessionStorage.setItem('utt_admin_unlocked', 'true');
    document.getElementById('pinLockOverlay').style.display = 'none';
    errEl.classList.add('d-none');
    document.getElementById('adminPinInput').value = '';
    bootstrapAdminData();
  } else {
    errEl.classList.remove('d-none');
  }
}

function lockAdminSession() {
  sessionStorage.removeItem('utt_admin_unlocked');
  document.getElementById('pinLockOverlay').style.display = 'flex';
  if (unsubActiveTrips) { unsubActiveTrips(); unsubActiveTrips = null; }
  if (unsubRecentBookings) { unsubRecentBookings(); unsubRecentBookings = null; }
  if (autoReleaseTimer) { clearInterval(autoReleaseTimer); autoReleaseTimer = null; }
  if (typeof stopCameraScanner === 'function') stopCameraScanner();
  isAdminBootstrapped = false;
  bookingsSnapshotInitialized = false;
}

async function updateAdminPin(e) {
  e.preventDefault();
  const oldP = normalizeDigits(document.getElementById('oldPinInput').value.trim());
  const newP = normalizeDigits(document.getElementById('newPinInput').value.trim());
  if (oldP !== normalizeDigits(storedAdminPin)) {
    alert('လက်ရှိ PIN နံပါတ် မှားယွင်းနေပါသည်။');
    return;
  }
  await db.collection('app_settings').doc('security').set({ adminPin: newP }, { merge: true });
  storedAdminPin = newP;
  const mdl = bootstrap.Modal.getInstance(document.getElementById('changePinModal'));
  if (mdl) mdl.hide();
  document.getElementById('oldPinInput').value = '';
  document.getElementById('newPinInput').value = '';
  alert('Admin PIN အသစ် ပြောင်းလဲသိမ်းဆည်းပြီးပါပြီ။');
}

window.addEventListener('DOMContentLoaded', () => {
  if (window.location.protocol === 'file:') {
    setDbConnectionStatus('error', 'ဖိုင်ကို ဖုန်းထဲမှ တိုက်ရိုက် (file://) ဖွင့်ထားပါသည်။ GitHub Pages HTTPS Link မှတစ်ဆင့် ဖွင့်ပေးပါ။');
    return;
  }
  if (typeof renderLiveBusPreview === 'function') renderLiveBusPreview();
  initAdminSecurity();

  const archTripCollapse = document.getElementById('collapseCompletedTripsSetup');
  if (archTripCollapse) {
    archTripCollapse.addEventListener('show.bs.collapse', () => {
      if (!archivedTripsLoaded && typeof loadCompletedTripsOnDemand === 'function') {
        loadCompletedTripsOnDemand();
      }
    });
  }
});

async function bootstrapAdminData() {
  if (isAdminBootstrapped) return;
  isAdminBootstrapped = true;
  bookingsSnapshotInitialized = false;

  hydrateAdminFromCache();

  try {
    const [payDoc, btSnap] = await Promise.all([
      db.collection('app_settings').doc('payment_accounts').get(),
      db.collection('bus_types').get()
    ]);

    if (payDoc.exists) {
      const d = payDoc.data();
      document.getElementById('setAccName').value = d.accName || d.kpayName || '';
      document.getElementById('setAccPhone').value = d.accPhone || d.kpayPhone || '';
      document.getElementById('setPaymentNote').value = d.paymentNote || '';
      adminQrImage = d.accQr || d.kpayQr || "";
      autoReleaseMinutes = (typeof d.autoReleaseMinutes === 'number') ? d.autoReleaseMinutes : 30;
      updateAutoReleaseLabel();
      updateAdminQrPreview();
    }

    busTypes = [];
    btSnap.forEach(d => busTypes.push({ id: d.id, ...d.data() }));
    if (typeof renderBusTypesUI === 'function') renderBusTypesUI();
    saveAdminLocalCache();
  } catch (err) {
    setDbConnectionStatus('error', err.message);
  }

  unsubActiveTrips = db.collection('trips').where('status', '==', 'active').onSnapshot(snap => {
    setDbConnectionStatus('connected');
    const activeList = [];
    snap.forEach(d => activeList.push({ id: d.id, ...d.data() }));
    activeList.sort((a, b) => (a.travelDate || '').localeCompare(b.travelDate || ''));

    const existingCompleted = trips.filter(t => (t.status || 'active') !== 'active');
    trips = [...activeList, ...existingCompleted];
    tripsMap = {};
    trips.forEach(t => { tripsMap[t.id] = t; });

    if (typeof renderTripsUI === 'function') renderTripsUI();
    renderAdminBookingsTable();
    if (typeof populateManifestDropdown === 'function') populateManifestDropdown();
    if (typeof populateScannerTripSelect === 'function') populateScannerTripSelect();
    updateDashboardKPIs();
    saveAdminLocalCache();
  }, err => setDbConnectionStatus('error', err.message));

  unsubRecentBookings = db.collection('bookings').orderBy('createdAt', 'desc').limit(60).onSnapshot(snap => {
    setDbConnectionStatus('connected');
    const liveBookings = [];
    const liveIds = new Set();

    snap.forEach(doc => {
      const b = { id: doc.id, ...doc.data() };
      liveBookings.push(b);
      liveIds.add(b.id);

      if (bookingsSnapshotInitialized && !seenBookingIds.has(b.id) && b.paymentStatus === 'pending') {
        triggerNewBookingPopup(b);
      }
      seenBookingIds.add(b.id);
    });

    if (snap.docs.length > 0 && !lastBookingDocSnap) {
      lastBookingDocSnap = snap.docs[snap.docs.length - 1];
    }

    bookingsSnapshotInitialized = true;
    const mergedOlder = olderBookings.filter(ob => !liveIds.has(ob.id));
    bookings = [...liveBookings, ...mergedOlder];

    renderAdminBookingsTable();
    if (typeof renderPassengerManifest === 'function') renderPassengerManifest();
    if (typeof populateScannerTicketDropdown === 'function') populateScannerTicketDropdown();
    updateDashboardKPIs();
    saveAdminLocalCache();
  }, err => setDbConnectionStatus('error', err.message));

  if (autoReleaseTimer) clearInterval(autoReleaseTimer);
  setTimeout(() => checkAndReleaseExpiredPendingBookings(false), 6000);
  autoReleaseTimer = setInterval(() => checkAndReleaseExpiredPendingBookings(false), 60000);
}

async function loadMoreBookingsFromServer() {
  const btn = document.getElementById('btnLoadOlderFromDb');
  if (!lastBookingDocSnap) {
    alert('နောက်ထပ် ဘိုကင်ဟောင်းများ မရှိတော့ပါ။');
    return;
  }
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> ခေါ်ယူနေသည်...`;
  try {
    const snap = await db.collection('bookings')
      .orderBy('createdAt', 'desc')
      .startAfter(lastBookingDocSnap)
      .limit(50)
      .get();

    if (snap.empty) {
      lastBookingDocSnap = null;
      btn.classList.add('d-none');
      alert('ဘိုကင်ဟောင်းအားလုံး ခေါ်ယူပြီးပါပြီ။');
      return;
    }

    lastBookingDocSnap = snap.docs[snap.docs.length - 1];
    const existingIds = new Set(bookings.map(b => b.id));
    snap.forEach(doc => {
      if (!existingIds.has(doc.id)) {
        const item = { id: doc.id, ...doc.data() };
        olderBookings.push(item);
        bookings.push(item);
      }
    });
    visibleActiveLimit += 50;
    renderAdminBookingsTable();
    updateDashboardKPIs();
  } catch (err) {
    alert('Error: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-cloud-arrow-down me-1"></i> Server မှ ဘိုကင်ဟောင်းများ ထပ်ခေါ်ရန်`;
  }
}

async function checkAndReleaseExpiredPendingBookings(isManual = false) {
  if (isReleasingExpired) return;
  if (autoReleaseMinutes <= 0) {
    if (isManual) alert('Auto-Release ကို 0 မိနစ် (ပိတ်ထား) သတ်မှတ်ထားပါသည်။ Setup တွင် မိနစ်ပြင်ဆင်နိုင်ပါသည်။');
    return;
  }

  const now = Date.now();
  const cutoffMs = autoReleaseMinutes * 60 * 1000;
  const expiredList = bookings.filter(b => {
    if (b.paymentStatus !== 'pending') return false;
    if (b.paymentSlip) return false;
    const createdMs = Date.parse(b.createdAt || '');
    if (isNaN(createdMs)) return false;
    return (now - createdMs) > cutoffMs;
  });

  if (expiredList.length === 0) {
    if (isManual) alert(`ပြေစာမတင်ဘဲ (${autoReleaseMinutes}) မိနစ်ကျော်နေသော Pending ဘိုကင် မရှိပါ။`);
    return;
  }

  isReleasingExpired = true;
  let releasedCount = 0;
  try {
    for (const b of expiredList) {
      const bRef = db.collection('bookings').doc(b.bookingId);
      const tRef = db.collection('trips').doc(b.tripId);
      await db.runTransaction(async (tx) => {
        const bDoc = await tx.get(bRef);
        if (!bDoc.exists) return;
        const liveB = bDoc.data();
        if (liveB.paymentStatus !== 'pending' || liveB.paymentSlip) return;

        const tDoc = await tx.get(tRef);
        if (tDoc.exists) {
          const seats = { ...(tDoc.data().seats || {}) };
          (liveB.passengers || []).forEach(p => {
            if (seats[p.seatNo] && seats[p.seatNo].bookingId === b.bookingId) {
              seats[p.seatNo] = { status: 'available' };
            }
          });
          tx.update(tRef, { seats });
        }

        const prevRemark = liveB.remark ? (liveB.remark + ' | ') : '';
        tx.update(bRef, {
          paymentStatus: 'cancelled',
          remark: `${prevRemark}[Auto-Released: ${autoReleaseMinutes}m အတွင်း ပြေစာမတင်သဖြင့် ခုံပြန်ဖွင့်ပြီး]`
        });
        releasedCount++;
      });
    }
    if (isManual) {
      alert(`အချိန်ကျော် Pending ဘိုကင် (${releasedCount}) ခုကို ပယ်ဖျက်ပြီး ခုံနေရာများ ပြန်ဖွင့်ပေးပြီးပါပြီ။`);
    }
  } catch (e) {
    if (isManual) alert('Auto-Release Error: ' + e.message);
  } finally {
    isReleasingExpired = false;
  }
}

async function reconcileOrphanedSeats(showAlert = true) {
  const validBookingMap = {};
  bookings.forEach(b => {
    if (b.paymentStatus !== 'cancelled') validBookingMap[b.bookingId] = b;
  });

  let fixedTripsCount = 0;
  const activeTripsList = trips.filter(t => (t.status || 'active') === 'active');

  for (const trip of activeTripsList) {
    const seats = trip.seats || {};
    let hasChanges = false;
    const updatedSeats = { ...seats };

    for (const [seatNo, sData] of Object.entries(updatedSeats)) {
      if (sData && (sData.status === 'booked' || sData.status === 'paid')) {
        const bId = sData.bookingId;
        if (!bId || !validBookingMap[bId]) {
          updatedSeats[seatNo] = { status: 'available' };
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      await db.collection('trips').doc(trip.id).update({ seats: updatedSeats });
      trip.seats = updatedSeats;
      fixedTripsCount++;
    }
  }

  if (showAlert) {
    alert(fixedTripsCount > 0
      ? `Database မှ ဖျက်လိုက်သော ဘိုကင်ခုံများကို ခရီးစဉ် (${fixedTripsCount}) ခုတွင် ပြန်လည်ဖွင့်ပေးပြီးပါပြီ။`
      : 'ခုံနေရာအားလုံး Database နှင့် ကိုက်ညီမှုရှိပါသည်။');
  }
}

function triggerNewBookingPopup(b) {
  playAlertBell();
  const seatList = (b.passengers || []).map(p => p.seatNo).join(', ');
  const toastId = 'toast-' + String(b.bookingId).replace(/[^A-Za-z0-9_-]/g, '');
  const html = `
    <div id="${escapeHtml(toastId)}" class="toast show border-0 shadow-lg mb-2" role="alert" style="background:#0f172a;color:#fff;">
      <div class="toast-header bg-warning text-dark fw-bold">
        <i class="fa-solid fa-bell me-2"></i> ဘိုကင်အသစ် (${escapeHtml(b.bookingId)})
        <button type="button" class="btn-close ms-auto" onclick="removeToastEl('${escapeHtml(toastId)}')"></button>
      </div>
      <div class="toast-body small">
        <div><strong>${escapeHtml(b.contactName)}</strong> (${escapeHtml(b.contactPhone)})</div>
        <div class="text-warning">ခရီးစဉ်: ${escapeHtml(b.tripCode)} | ခုံ: <strong>${escapeHtml(seatList)}</strong></div>
        <div class="mt-2 text-end">
          <button class="btn btn-orange btn-sm" onclick="openBookingModal('${escapeHtml(b.bookingId)}'); removeToastEl('${escapeHtml(toastId)}');">
            အတည်ပြုရန်
          </button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('liveToastContainer').insertAdjacentHTML('beforeend', html);
}

function removeToastEl(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function isTripCompleted(trip) {
  if (!trip) return false;
  return trip.status === 'completed' || trip.status === 'cancelled';
}

function updateDashboardKPIs() {
  const activeTripsCount = trips.filter(t => (t.status || 'active') === 'active').length;
  document.getElementById('statTotalTrips').textContent = activeTripsCount;

  const pendingCount = bookings.filter(b => b.paymentStatus === 'pending').length;
  document.getElementById('statPendingBookings').textContent = pendingCount;
  document.getElementById('pendingBadgeCount').textContent = pendingCount;
  document.getElementById('mobPendingBadge').textContent = pendingCount;

  const totalRev = bookings
    .filter(b => b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + Number(b.totalAmount || 0), 0);
  document.getElementById('statTotalRevenue').textContent = formatMMK(totalRev);

  let boarded = 0;
  bookings.forEach(b => {
    (b.passengers || []).forEach(p => { if (p.boarded) boarded++; });
  });
  document.getElementById('statBoardedCount').textContent = `${boarded} ဦး`;
}

// =========================================================================
// PAYMENT ACCOUNT & QR SETUP
// =========================================================================
function updateAdminQrPreview() {
  const box = document.getElementById('previewAccQrBox');
  const img = document.getElementById('previewAccQrImg');
  if (adminQrImage) {
    img.src = adminQrImage;
    box.classList.remove('d-none');
  } else {
    img.src = '';
    box.classList.add('d-none');
  }
}

function handleAdminQrUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const maxSize = 420;
      const scale = img.width > maxSize ? (maxSize / img.width) : 1;
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      adminQrImage = canvas.toDataURL('image/jpeg', 0.85);
      updateAdminQrPreview();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function removeAdminQr() {
  adminQrImage = "";
  document.getElementById('fileAccQr').value = "";
  updateAdminQrPreview();
}

async function savePaymentAccounts(e) {
  e.preventDefault();
  const accName = document.getElementById('setAccName').value.trim();
  const accPhone = normalizeDigits(document.getElementById('setAccPhone').value.trim());
  const paymentNote = document.getElementById('setPaymentNote').value.trim();
  const mins = Math.max(0, Number(document.getElementById('setAutoReleaseMins').value || 0));

  await db.collection('app_settings').doc('payment_accounts').set({
    accName,
    accPhone,
    accQr: adminQrImage || "",
    paymentNote,
    autoReleaseMinutes: mins
  }, { merge: true });

  autoReleaseMinutes = mins;
  updateAutoReleaseLabel();
  saveAdminLocalCache();
  alert('ငွေလွှဲအကောင့်၊ QR Code နှင့် Auto-Release သတ်မှတ်ချက် သိမ်းဆည်းပြီးပါပြီ။');
}

// =========================================================================
// BOOKINGS TABLE & BOOKING EDIT MODAL (WITH SLIP ATTACH / EDIT / REMOVE)
// =========================================================================
function renderAdminBookingsTable() {
  const tripFilter = document.getElementById('adminFilterTrip').value;
  const statusFilter = document.getElementById('adminFilterStatus').value;
  const searchQ = normalizeDigits((document.getElementById('adminSearchBooking')?.value || '').trim()).toLowerCase();

  const activeRows = [];
  const archivedRows = [];

  bookings.forEach(b => {
    const matchTrip = tripFilter === 'ALL' || b.tripCode === tripFilter;
    const matchStatus = statusFilter === 'ALL' || b.paymentStatus === statusFilter;
    if (!matchTrip || !matchStatus) return;

    if (searchQ) {
      const hay = [
        b.bookingId, b.contactName, b.contactPhone, b.tripCode,
        ...(b.passengers || []).map(p => `${p.name} ${p.nrc} ${p.ticketNo} ${p.seatNo}`)
      ].join(' ').toLowerCase();
      if (!hay.includes(searchQ)) return;
    }

    const linkedTrip = tripsMap[b.tripId];
    const archived = isTripCompleted(linkedTrip) || b.paymentStatus === 'cancelled';
    if (archived) archivedRows.push(b);
    else activeRows.push(b);
  });

  const slicedActive = activeRows.slice(0, visibleActiveLimit);
  const activeTbody = document.getElementById('adminActiveBookingsTbody');
  activeTbody.innerHTML = slicedActive.length === 0
    ? `<tr><td colspan="7" class="text-center py-4 text-muted">လက်ရှိ ဘိုကင်စာရင်း မရှိသေးပါ။</td></tr>`
    : slicedActive.map(b => buildBookingRowHTML(b, false)).join('');

  const btnMore = document.getElementById('btnShowMoreRows');
  if (btnMore) btnMore.classList.toggle('d-none', activeRows.length <= visibleActiveLimit);

  document.getElementById('archivedBookingsCountBadge').textContent = archivedRows.length;
  const archTbody = document.getElementById('adminArchivedBookingsTbody');
  archTbody.innerHTML = archivedRows.length === 0
    ? `<tr><td colspan="7" class="text-center py-3 text-muted">ပြီးဆုံး/ပယ်ဖျက် ဘိုကင်မရှိပါ။</td></tr>`
    : archivedRows.slice(0, 50).map(b => buildBookingRowHTML(b, true)).join('');
}

function buildBookingRowHTML(b, isDimmed) {
  const seatsTags = (b.passengers || []).map(p => {
    const tNo = p.ticketNo || '';
    const brd = p.boarded ? `<i class="fa-solid fa-circle-check text-success ms-1"></i>` : '';
    const aisleMark = p.isAisle ? ' [အလယ်]' : '';
    return `<span class="badge bg-light text-dark border me-1 mb-1">${escapeHtml(p.seatNo)}${escapeHtml(aisleMark)} • ${escapeHtml(tNo)}${brd}</span>`;
  }).join('');

  const stBadge = b.paymentStatus === 'paid'
    ? `<span class="badge bg-success">Paid</span>`
    : b.paymentStatus === 'cancelled'
    ? `<span class="badge bg-danger">Cancelled</span>`
    : `<span class="badge bg-warning text-dark">Pending</span>`;

  const slipBadge = b.paymentSlip
    ? `<span class="badge bg-info text-dark d-block mt-1">ပြေစာပါသည်</span>`
    : '';

  const remarkPreview = b.remark
    ? `<div class="text-primary mt-1" style="font-size:0.7rem;"><i class="fa-solid fa-comment-dots me-1"></i>${escapeHtml(b.remark)}</div>`
    : '';

  return `
    <tr class="${isDimmed ? 'completed-dimmed' : ''}">
      <td class="fw-bold font-monospace">${escapeHtml(b.bookingId)}</td>
      <td>
        <span class="badge bg-dark">${escapeHtml(b.tripCode)}</span>
        <div class="text-muted" style="font-size:0.72rem;">${escapeHtml(b.travelDate)}</div>
        <div class="text-danger" style="font-size:0.72rem;">${escapeHtml(b.boardingPoint || '-')}</div>
      </td>
      <td>
        <div class="fw-semibold">${escapeHtml(b.contactName)}</div>
        <a href="tel:${escapeHtml(b.contactPhone)}" class="text-decoration-none">${escapeHtml(b.contactPhone)}</a>
        ${remarkPreview}
      </td>
      <td>${seatsTags}</td>
      <td>
        <div class="fw-bold text-danger">${formatMMK(b.totalAmount)}</div>
        ${slipBadge}
      </td>
      <td>${stBadge}</td>
      <td class="text-end">
        <button class="btn btn-sm btn-orange" onclick="openBookingModal('${escapeHtml(b.bookingId)}')">
          <i class="fa-solid fa-pen"></i>
        </button>
      </td>
    </tr>
  `;
}

function openBookingModal(bookingId) {
  const b = bookings.find(x => x.bookingId === bookingId);
  if (!b) return;
  currentEditingBooking = JSON.parse(JSON.stringify(b));

  document.getElementById('mdlBookingIdTitle').textContent = `${b.bookingId} (${b.tripCode})`;
  document.getElementById('mdlContactName').value = b.contactName || '';
  document.getElementById('mdlContactPhone').value = b.contactPhone || '';
  document.getElementById('mdlPaymentStatus').value = b.paymentStatus || 'pending';
  document.getElementById('mdlBoardingPoint').value = b.boardingPoint || '';
  document.getElementById('mdlPaymentMethod').value = b.paymentMethod || 'Online Payment';
  document.getElementById('mdlRemark').value = b.remark || '';

  const slipInput = document.getElementById('mdlSlipUploadInput');
  if (slipInput) slipInput.value = '';

  const slipBox = document.getElementById('mdlSlipPreviewBox');
  const slipImg = document.getElementById('mdlSlipImage');
  const btnRemove = document.getElementById('btnRemoveMdlSlip');

  if (b.paymentSlip) {
    slipImg.src = b.paymentSlip;
    slipBox.classList.remove('d-none');
    btnRemove.classList.remove('d-none');
  } else {
    slipImg.src = '';
    slipBox.classList.add('d-none');
    btnRemove.classList.add('d-none');
  }

  renderModalPassengers();
  new bootstrap.Modal(document.getElementById('bookingManageModal')).show();
}

function handleAdminBookingSlipUpload(event) {
  const file = event.target.files[0];
  if (!file || !currentEditingBooking) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const maxW = 480;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const compressedBase64 = canvas.toDataURL('image/jpeg', 0.58);
      currentEditingBooking.paymentSlip = compressedBase64;
      document.getElementById('mdlSlipImage').src = compressedBase64;
      document.getElementById('mdlSlipPreviewBox').classList.remove('d-none');
      document.getElementById('btnRemoveMdlSlip').classList.remove('d-none');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearAdminBookingSlip() {
  if (!currentEditingBooking) return;
  currentEditingBooking.paymentSlip = null;
  document.getElementById('mdlSlipUploadInput').value = '';
  document.getElementById('mdlSlipImage').src = '';
  document.getElementById('mdlSlipPreviewBox').classList.add('d-none');
  document.getElementById('btnRemoveMdlSlip').classList.add('d-none');
}

function renderModalPassengers() {
  const container = document.getElementById('mdlPassengersList');
  const isPaid = document.getElementById('mdlPaymentStatus').value === 'paid';

  container.innerHTML = (currentEditingBooking.passengers || []).map((p, idx) => {
    const tNo = p.ticketNo || '';
    const aisleLabel = p.isAisle ? '<div class="text-warning fw-bold" style="font-size:0.65rem;">အလယ်ခုံ</div>' : '';
    return `
    <div class="card border shadow-sm">
      <div class="card-body p-2">
        <div class="row g-2 align-items-center">
          <div class="col-4 col-md-2 text-center">
            <span class="badge bg-dark w-100 py-1">ခုံ ${escapeHtml(p.seatNo)}</span>
            ${aisleLabel}
            <div class="small fw-bold text-danger font-monospace">${escapeHtml(tNo)}</div>
          </div>
          <div class="col-8 col-md-3">
            <input type="text" class="form-control form-control-sm" value="${escapeHtml(p.name || '')}" placeholder="အမည်"
              onchange="currentEditingBooking.passengers[${idx}].name = this.value">
          </div>
          <div class="col-6 col-md-3">
            <input type="text" class="form-control form-control-sm" value="${escapeHtml(p.nrc || '')}" placeholder="မှတ်ပုံတင်"
              onchange="currentEditingBooking.passengers[${idx}].nrc = this.value">
          </div>
          <div class="col-3 col-md-2">
            <select class="form-select form-select-sm" onchange="currentEditingBooking.passengers[${idx}].gender = this.value">
              <option value="M" ${p.gender === 'M' ? 'selected' : ''}>ကျား</option>
              <option value="F" ${p.gender === 'F' ? 'selected' : ''}>မ</option>
              <option value="Monk" ${p.gender === 'Monk' ? 'selected' : ''}>သံဃာ</option>
            </select>
          </div>
          <div class="col-3 col-md-2 text-end">
            <button type="button" class="btn btn-sm ${isPaid ? 'btn-success' : 'btn-outline-secondary'} w-100"
              onclick="openSingleSeatTicketJPG(${idx})">
              <i class="fa-solid fa-image"></i> JPG
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
  }).join('');
}

async function saveBookingUpdates() {
  if (!currentEditingBooking) return;
  const newStatus = document.getElementById('mdlPaymentStatus').value;
  const contactName = document.getElementById('mdlContactName').value.trim();
  const contactPhone = normalizeDigits(document.getElementById('mdlContactPhone').value.trim());
  const boardingPoint = document.getElementById('mdlBoardingPoint').value.trim();
  const remark = document.getElementById('mdlRemark').value.trim();

  const bRef = db.collection('bookings').doc(currentEditingBooking.bookingId);
  const tRef = db.collection('trips').doc(currentEditingBooking.tripId);

  try {
    await db.runTransaction(async (tx) => {
      const tDoc = await tx.get(tRef);
      if (tDoc.exists) {
        const seats = { ...(tDoc.data().seats || {}) };
        currentEditingBooking.passengers.forEach(p => {
          if (newStatus === 'cancelled') {
            seats[p.seatNo] = { status: 'available' };
          } else {
            seats[p.seatNo] = {
              status: newStatus === 'paid' ? 'paid' : 'booked',
              gender: p.gender,
              bookingId: currentEditingBooking.bookingId,
              ticketNo: p.ticketNo || '',
              boarded: Boolean(p.boarded)
            };
          }
        });
        tx.update(tRef, { seats });
      }

      tx.update(bRef, {
        contactName,
        contactPhone,
        boardingPoint,
        remark,
        paymentStatus: newStatus,
        paymentSlip: currentEditingBooking.paymentSlip || null,
        isNotified: true,
        passengers: currentEditingBooking.passengers
      });
    });

    currentEditingBooking.paymentStatus = newStatus;
    currentEditingBooking.remark = remark;
    renderModalPassengers();
    alert('သိမ်းဆည်းပြီးပါပြီ။');
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

async function deleteCurrentBooking() {
  if (!currentEditingBooking) return;
  if (!confirm(`Booking No. (${currentEditingBooking.bookingId}) ကို အပြီးဖျက်ပစ်ပြီး ခုံနေရာများ ပြန်ဖွင့်ရန် သေချာပါသလား?`)) return;

  const bRef = db.collection('bookings').doc(currentEditingBooking.bookingId);
  const tRef = db.collection('trips').doc(currentEditingBooking.tripId);

  try {
    await db.runTransaction(async (tx) => {
      const tDoc = await tx.get(tRef);
      if (tDoc.exists) {
        const seats = { ...(tDoc.data().seats || {}) };
        (currentEditingBooking.passengers || []).forEach(p => {
          seats[p.seatNo] = { status: 'available' };
        });
        tx.update(tRef, { seats });
      }
      tx.delete(bRef);
    });
    seenBookingIds.delete(currentEditingBooking.bookingId);
    bootstrap.Modal.getInstance(document.getElementById('bookingManageModal')).hide();
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

// =========================================================================
// SINGLE SEAT JPG E-TICKET PREVIEW & DOWNLOAD
// =========================================================================
async function openSingleSeatTicketJPG(passengerIndex) {
  const b = currentEditingBooking;
  const p = b.passengers[passengerIndex];
  const tNo = p.ticketNo || b.bookingId;
  adminJpgFilename = `Ticket-${tNo}.jpg`;
  activeAdminTicketPrintData = { booking: b, passenger: p, tNo };

  const box = document.getElementById('adminTicketRenderBox');
  box.innerHTML = `
    <div class="ticket-header d-flex justify-content-between align-items-center">
      <div class="d-flex align-items-center gap-2">
        <img src="logo.png" style="height:38px;width:auto;object-fit:contain;background:transparent;" onerror="this.style.display='none'">
        <div>
          <h6 class="mb-0 fw-bold text-warning">Universal Travels & Tours</h6>
          <small class="text-white-50">OFFICIAL BUS E-TICKET</small>
        </div>
      </div>
      <div class="text-end">
        <span class="badge ${b.paymentStatus === 'paid' ? 'bg-success' : 'bg-warning text-dark'}">
          ${escapeHtml(String(b.paymentStatus || '').toUpperCase())}
        </span>
        <div class="small text-white-50 mt-1">Booking: <strong>${escapeHtml(b.bookingId)}</strong></div>
      </div>
    </div>

    <div class="p-3">
      <div class="ticket-no-banner d-flex justify-content-between align-items-center mb-3">
        <div>
          <div class="text-uppercase fw-bold text-secondary" style="font-size:0.7rem;">TICKET NO. (လက်မှတ်နံပါတ်)</div>
          <div class="ticket-no-big">${escapeHtml(tNo)}</div>
        </div>
        <div class="text-end">
          <div class="text-uppercase fw-bold text-secondary" style="font-size:0.7rem;">SEAT NO. (ခုံနံပါတ်)</div>
          <div class="fs-2 fw-bold text-dark lh-1">${escapeHtml(p.seatNo)}</div>
          ${p.isAisle ? '<span class="badge bg-warning text-dark mt-1" style="font-size:0.65rem;">အလယ်ခုံ</span>' : ''}
        </div>
      </div>

      <div class="row g-2 mb-3 pb-2 border-bottom">
        <div class="col-8">
          <div class="small text-muted">ခရီးစဉ် (Route)</div>
          <div class="fw-bold fs-6">${escapeHtml(b.origin)} → ${escapeHtml(b.destination)}</div>
          <div class="small text-secondary mt-1">ရက်စွဲ: <strong>${escapeHtml(b.travelDate)}</strong> | ခရီးစဉ်ကုတ်: <strong>${escapeHtml(b.tripCode)}</strong></div>
          <div class="small text-secondary">ထွက်ချိန်: <strong>${escapeHtml(b.departureTime)}</strong> (ရောက်ချိန်: ${escapeHtml(b.arrivalTime)})</div>
          <div class="small text-danger fw-semibold mt-1"><i class="fa-solid fa-location-dot me-1"></i>တက်ရောက်မည့်ဂိတ်: ${escapeHtml(b.boardingPoint || '-')}</div>
        </div>
        <div class="col-4 text-end d-flex flex-column justify-content-center align-items-end">
          <span class="badge bg-dark fs-6 px-3 py-2">${p.gender === 'M' ? 'ကျား (Male)' : p.gender === 'F' ? 'မ (Female)' : 'သံဃာတော်'}</span>
        </div>
      </div>

      <div class="row g-2 align-items-center">
        <div class="col-7">
          <div class="mb-1"><small class="text-muted d-block">ခရီးသည်အမည်:</small><strong class="fs-6">${escapeHtml(p.name)}</strong></div>
          <div class="mb-1"><small class="text-muted d-block">မှတ်ပုံတင် (NRC):</small><strong>${escapeHtml(p.nrc || b.contactNrc || '-')}</strong></div>
          <div class="mb-1"><small class="text-muted d-block">ဆက်သွယ်ရန်ဖုန်း:</small><strong>${escapeHtml(b.contactPhone)}</strong></div>
        </div>
        <div class="col-5 text-center">
          <div id="adminQrCanvas" class="d-inline-block p-2 border rounded bg-white">
            <div class="spinner-border spinner-border-sm text-warning"></div>
          </div>
          <div class="fw-bold text-dark mt-1" style="font-size:0.75rem;">${escapeHtml(tNo)}</div>
        </div>
      </div>
    </div>
  `;

  new bootstrap.Modal(document.getElementById('adminTicketModal')).show();

  try {
    await ensureQRiousLoaded();
    const qrEl = document.getElementById('adminQrCanvas');
    const qr = new window.QRious({ value: tNo, size: 160, background: '#ffffff', foreground: '#0f172a', level: 'M' });
    qrEl.innerHTML = `<img src="${qr.toDataURL('image/png')}" alt="QR Code" style="width:110px;height:110px;display:block;margin:0 auto;">`;
  } catch (e) {}
}

async function downloadAdminTicketJPG() {
  if (!activeAdminTicketPrintData) return;
  const btn = document.getElementById('btnAdminDownloadJpg');
  btn.disabled = true;
  try {
    const { booking, passenger, tNo } = activeAdminTicketPrintData;
    const qrImg = await createQrImageElement(tNo, 240);
    const canvas = buildAdminTicketCanvas(booking, passenger, tNo, qrImg);

    canvas.toBlob((blob) => {
      if (!blob) {
        alert('JPG ဖိုင်ဖန်တီး၍ မရပါ။');
        return;
      }
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = adminJpgFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    }, 'image/jpeg', 0.95);
  } catch (err) {
    alert('JPG ဒေါင်းလုဒ်ဆွဲရာတွင် အခက်အခဲရှိပါသည်: ' + (err.message || err));
  } finally {
    btn.disabled = false;
  }
}

function buildAdminTicketCanvas(booking, passenger, tNo, qrImg = null) {
  const W = 800, H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(8, 8, W - 16, 130);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(8, 134, W - 16, 8);

  let textStartX = 36;
  if (preloadedAdminLogo) {
    try {
      const maxW = 100, maxH = 85;
      const imgRatio = preloadedAdminLogo.width / preloadedAdminLogo.height;
      let drawW = maxW, drawH = maxH;
      if (imgRatio > 1) drawH = maxW / imgRatio;
      else drawW = maxH * imgRatio;
      const drawX = 36 + (maxW - drawW) / 2;
      const drawY = 28 + (maxH - drawH) / 2;
      ctx.drawImage(preloadedAdminLogo, drawX, drawY, drawW, drawH);
      textStartX = 146;
    } catch (e) {}
  }

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 28px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('Universal Travels & Tours', textStartX, 62);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '16px sans-serif';
  ctx.fillText('OFFICIAL BUS E-TICKET', textStartX, 98);

  const isPaid = booking.paymentStatus === 'paid';
  ctx.fillStyle = isPaid ? '#22c55e' : '#f59e0b';
  ctx.fillRect(W - 210, 32, 174, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(String(booking.paymentStatus || '').toUpperCase(), W - 170, 57);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`Booking: ${booking.bookingId}`, W - 210, 102);

  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(36, 170, W - 72, 130);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(36, 170, W - 72, 130);
  ctx.setLineDash([]);

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 16px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('TICKET NO. (လက်မှတ်နံပါတ်)', 60, 206);
  ctx.fillStyle = '#c2410c';
  ctx.font = 'bold 48px monospace';
  ctx.fillText(tNo, 60, 268);

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 16px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(passenger.isAisle ? 'SEAT (အလယ်ခုံ)' : 'SEAT NO.', W - 210, 206);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(String(passenger.seatNo), W - 190, 272);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('ခရီးစဉ် (Route)', 36, 350);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(`${booking.origin}  →  ${booking.destination}`, 36, 392);

  ctx.fillStyle = '#334155';
  ctx.font = '22px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(`ရက်စွဲ: ${booking.travelDate}   |   ခရီးစဉ်ကုတ်: ${booking.tripCode}`, 36, 438);
  ctx.fillText(`ထွက်ချိန်: ${booking.departureTime}   (ရောက်ချိန်: ${booking.arrivalTime})`, 36, 478);

  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 22px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(`တက်ရောက်မည့်ဂိတ်: ${booking.boardingPoint || '-'}`, 36, 522);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 555);
  ctx.lineTo(W - 36, 555);
  ctx.stroke();

  const genderText = passenger.gender === 'M' ? 'ကျား (Male)' : passenger.gender === 'F' ? 'မ (Female)' : 'သံဃာတော်';
  ctx.fillStyle = '#64748b';
  ctx.font = '18px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('ခရီးသည်အမည်:', 36, 600);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(passenger.name || '-', 36, 636);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('မှတ်ပုံတင် (NRC):', 36, 690);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(passenger.nrc || booking.contactNrc || '-', 36, 724);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('ဖုန်းနံပါတ် / အမျိုးအစား:', 36, 778);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px "Noto Sans Myanmar", sans-serif';
  ctx.fillText(`${booking.contactPhone}  (${genderText})`, 36, 812);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(W - 290, 580, 250, 250);
  if (qrImg) {
    try { ctx.drawImage(qrImg, W - 285, 585, 240, 240); } catch (e) {}
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(tNo, W - 235, 862);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(8, H - 68, W - 16, 60);
  ctx.fillStyle = '#475569';
  ctx.font = '17px "Noto Sans Myanmar", sans-serif';
  ctx.fillText('ကားမထွက်မီ (၃၀) မိနစ်ကြိုတင်၍ သက်ဆိုင်ရာဂိတ်သို့ ရောက်ရှိပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။', 48, H - 30);

  return canvas;
}
