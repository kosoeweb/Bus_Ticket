// =========================================================================
// admin-modules.js — Manifest (Seating Plan NRC & PDF), Setup & QR Scanner
// =========================================================================

// =========================================================================
// 1. PASSENGER MANIFEST (VISUAL SEATING PLAN + NRC + PDF & CSV EXPORT)
// =========================================================================
function populateManifestDropdown() {
  const sel = document.getElementById('manifestTripSelect');
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = trips.map(t =>
    `<option value="${escapeHtml(t.id)}">${escapeHtml(t.tripCode)} — ${escapeHtml(t.origin)} → ${escapeHtml(t.destination)} (${escapeHtml(t.travelDate)})</option>`
  ).join('');
  if (cur && tripsMap[cur]) sel.value = cur;
  renderPassengerManifest();
}

function renderPassengerManifest() {
  const tripId = document.getElementById('manifestTripSelect')?.value;
  const trip = tripsMap[tripId];
  const tbody = document.getElementById('manifestTableBody');
  const metaEl = document.getElementById('manifestHeaderMeta');
  const summaryEl = document.getElementById('manifestSummaryBadges');
  const visualBox = document.getElementById('manifestVisualSeatPlan');

  if (!tbody || !visualBox) return;

  if (!trip) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">ခရီးစဉ် မရှိသေးပါ။</td></tr>`;
    visualBox.innerHTML = `<div class="text-center text-muted py-3 small">ခရီးစဉ် မရှိသေးပါ။</div>`;
    return;
  }

  metaEl.innerHTML = `
    <div class="fw-bold">ခရီးစဉ်: ${escapeHtml(trip.tripCode)} (${escapeHtml(trip.origin)} → ${escapeHtml(trip.destination)})</div>
    <div>ရက်စွဲ: <strong>${escapeHtml(trip.travelDate)}</strong> | ထွက်ချိန်: <strong>${escapeHtml(trip.departureTime)}</strong></div>
  `;

  const tripBookings = bookings.filter(b => b.tripId === trip.id && b.paymentStatus !== 'cancelled');
  const seatRows = [];
  const seatPassengerMap = {};

  tripBookings.forEach(b => {
    (b.passengers || []).forEach(p => {
      const item = {
        seatNo: p.seatNo,
        isAisle: Boolean(p.isAisle),
        ticketNo: p.ticketNo || '-',
        bookingId: b.bookingId,
        name: p.name,
        nrc: p.nrc || b.contactNrc || '-',
        gender: p.gender === 'M' ? 'ကျား' : p.gender === 'F' ? 'မ' : 'သံဃာ',
        phone: b.contactPhone,
        boardingPoint: b.boardingPoint || '-',
        paymentStatus: b.paymentStatus,
        remark: b.remark || ''
      };
      seatRows.push(item);
      seatPassengerMap[p.seatNo] = item;
    });
  });

  seatRows.sort((a, b) => String(a.seatNo).localeCompare(String(b.seatNo), undefined, { numeric: true }));
  const totalSeats = Number(trip.totalSeats || 40) + (trip.hasAisleSeats ? Number(trip.aisleSeatCount || 0) : 0);

  summaryEl.innerHTML = `
    <div class="col-4"><div class="p-2 border rounded bg-light text-center">စုစုပေါင်းခုံ: <strong>${totalSeats}</strong></div></div>
    <div class="col-4"><div class="p-2 border rounded bg-light text-center">ရောင်းပြီး: <strong>${seatRows.length}</strong></div></div>
    <div class="col-4"><div class="p-2 border rounded bg-light text-center">ခုံအလွတ်: <strong>${Math.max(0, totalSeats - seatRows.length)}</strong></div></div>
  `;

  renderManifestVisualPlan(trip, seatPassengerMap);

  if (seatRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">ခရီးသည်စာရင်း မရှိသေးပါ။</td></tr>`;
    return;
  }

  tbody.innerHTML = seatRows.map(r => `
    <tr>
      <td class="fw-bold text-center">${escapeHtml(r.seatNo)}${r.isAisle ? ' <span class="badge bg-warning text-dark">အလယ်</span>' : ''}</td>
      <td class="fw-bold font-monospace text-danger">${escapeHtml(r.ticketNo)}</td>
      <td class="fw-semibold">${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.nrc)}</td>
      <td>${escapeHtml(r.gender)}</td>
      <td>${escapeHtml(r.phone)}</td>
      <td>${escapeHtml(r.boardingPoint)}</td>
      <td>${r.paymentStatus === 'paid' ? '<span class="text-success fw-bold">Paid</span>' : 'Pending'}</td>
      <td>${escapeHtml(r.remark || '-')}</td>
    </tr>
  `).join('');
}

function renderManifestVisualPlan(trip, seatPassengerMap) {
  const visualBox = document.getElementById('manifestVisualSeatPlan');
  const bt = busTypes.find(x => x.id === trip.busTypeId) || {};

  const steering = trip.steering ?? bt.steering ?? 'LHD';
  const layoutPattern = trip.layoutPattern ?? bt.layoutPattern ?? '2-2';
  const totalSeats = Number(trip.totalSeats ?? bt.totalSeats ?? 36);
  const numberingStyle = trip.numberingStyle ?? bt.numberingStyle ?? 'ALPHA';
  const doorSystem = trip.doorSystem ?? bt.doorSystem ?? 'FRONT_ONLY';
  const midDoorRow = Number(trip.midDoorRow ?? bt.midDoorRow ?? 5);
  const hasToilet = Boolean(trip.hasToilet ?? bt.hasToilet);
  const backRowFull = Boolean(trip.backRowFull ?? bt.backRowFull);
  const hasAisleSeats = Boolean(trip.hasAisleSeats ?? bt.hasAisleSeats);
  const aisleSeatCount = hasAisleSeats ? Number(trip.aisleSeatCount ?? bt.aisleSeatCount ?? 0) : 0;

  let leftCols = 2, rightCols = 2;
  if (layoutPattern === '2-1') { leftCols = 2; rightCols = 1; }
  else if (layoutPattern === '1-2') { leftCols = 1; rightCols = 2; }
  else if (layoutPattern === '1-1') { leftCols = 1; rightCols = 1; }

  const seatsPerStandardRow = leftCols + rightCols;
  const aisleCol = leftCols + 1;
  const totalCols = leftCols + 1 + rightCols;
  const doorSide = steering === 'LHD' ? 'RIGHT' : 'LEFT';

  const colWidths = [];
  for (let c = 1; c <= totalCols; c++) colWidths.push(c === aisleCol ? '0.9fr' : '1fr');
  const gridTemplate = colWidths.join(' ');

  const hasFrontDoor = (doorSystem === 'FRONT_ONLY' || doorSystem === 'FRONT_MID' || doorSystem === 'FRONT_REAR');
  const hasMidDoor = (doorSystem === 'MID_ONLY' || doorSystem === 'FRONT_MID');
  const hasRearDoor = (doorSystem === 'FRONT_REAR');

  let html = `
    <div class="d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom small fw-bold">
      ${steering === 'LHD'
        ? `<span class="badge bg-dark">ယာဉ်မောင်း (ဘယ်မောင်း)</span>${hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့တံခါးပေါက်</span>` : `<span></span>`}`
        : `${hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့တံခါးပေါက်</span>` : `<span></span>`}<span class="badge bg-dark">ယာဉ်မောင်း (ညာမောင်း)</span>`
      }
    </div>
  `;

  const buildSeatCell = (seatNo, isAisle = false) => {
    const p = seatPassengerMap[seatNo];
    if (!p) {
      return `
        <div class="manifest-seat-card ${isAisle ? 'aisle-card' : ''}">
          <div class="d-flex justify-content-between">
            <strong class="text-secondary">${escapeHtml(seatNo)}</strong>
            <span class="text-muted" style="font-size:0.65rem;">အလွတ်</span>
          </div>
          <div class="text-muted" style="font-size:0.65rem;">-</div>
        </div>
      `;
    }
    const statusCls = p.paymentStatus === 'paid' ? 'paid-seat' : 'occupied';
    const gBadgeCls = p.gender === 'ကျား' ? 'bg-primary' : p.gender === 'မ' ? 'bg-danger' : 'bg-warning text-dark';
    return `
      <div class="manifest-seat-card ${statusCls} ${isAisle ? 'aisle-card' : ''}">
        <div class="d-flex justify-content-between align-items-center border-bottom pb-1 mb-1">
          <strong class="text-dark">${escapeHtml(seatNo)}</strong>
          <span class="badge ${gBadgeCls}" style="font-size:0.6rem;">${escapeHtml(p.gender)}</span>
        </div>
        <div class="fw-bold text-dark" style="word-break:break-word;">${escapeHtml(p.name)}</div>
        <div class="text-primary fw-semibold mt-1" style="font-size:0.64rem;word-break:break-all;">NRC: ${escapeHtml(p.nrc)}</div>
      </div>
    `;
  };

  let seatCounter = 1, aisleCounter = 1, rowIndex = 0;
  while (seatCounter <= totalSeats && rowIndex < 30) {
    const currentRowNum = rowIndex + 1;
    const rowLetter = String.fromCharCode(65 + (rowIndex % 26)) + (rowIndex >= 26 ? Math.floor(rowIndex / 26) : '');
    const remaining = totalSeats - seatCounter + 1;
    const isLastFullRow = backRowFull && remaining === (seatsPerStandardRow + 1);
    const isMidDoorRow = (hasMidDoor && currentRowNum === midDoorRow);

    html += `<div style="display:grid;grid-template-columns:${gridTemplate};gap:6px;margin-bottom:6px;align-items:stretch;">`;

    let colSeatIdx = 1;
    for (let c = 1; c <= totalCols; c++) {
      const isLeftSide = c <= leftCols;
      const isRightSide = c > aisleCol;
      const isAisle = c === aisleCol;

      if (isAisle) {
        if (isLastFullRow && seatCounter <= totalSeats) {
          const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
          html += buildSeatCell(sLabel, false);
          seatCounter++; colSeatIdx++;
        } else if (hasAisleSeats && !isMidDoorRow && aisleCounter <= aisleSeatCount) {
          html += buildSeatCell(`M${aisleCounter}`, true);
          aisleCounter++;
        } else {
          html += `<div class="d-flex align-items-center justify-content-center text-muted small fw-bold">${escapeHtml(rowLetter)}</div>`;
        }
        continue;
      }

      if (isMidDoorRow && ((doorSide === 'LEFT' && isLeftSide) || (doorSide === 'RIGHT' && isRightSide))) {
        if ((doorSide === 'LEFT' && c === 1) || (doorSide === 'RIGHT' && c === totalCols)) {
          html += `<div class="manifest-door-card">အလယ်တံခါး</div>`;
        } else if (hasToilet) {
          html += `<div class="manifest-door-card" style="border-color:#64748b;color:#334155;">သန့်စင်ခန်း (WC)</div>`;
        } else {
          html += `<div class="manifest-door-card">လှေကား</div>`;
        }
        continue;
      }

      if (seatCounter <= totalSeats) {
        const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
        html += buildSeatCell(sLabel, false);
        seatCounter++; colSeatIdx++;
      } else {
        html += `<div></div>`;
      }
    }
    html += `</div>`;
    rowIndex++;
  }

  if (hasRearDoor) {
    const doorHtml = `<span class="badge bg-info text-dark">အနောက်တံခါးပေါက်</span>`;
    const wcHtml = hasToilet ? `<span class="badge bg-secondary">သန့်စင်ခန်း (WC)</span>` : `<span></span>`;
    html += `<div class="d-flex justify-content-between pt-2 mt-2 border-top">
      ${doorSide === 'LEFT' ? (doorHtml + wcHtml) : (wcHtml + doorHtml)}
    </div>`;
  }

  visualBox.innerHTML = html;
}

async function exportManifestPDF() {
  const tripId = document.getElementById('manifestTripSelect').value;
  const trip = tripsMap[tripId];
  if (!trip) return;

  const btn = document.getElementById('btnExportManifestPdf');
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> PDF ထုတ်နေသည်...`;

  try {
    await ensurePdfLibLoaded();
    const element = document.getElementById('manifestPrintArea');
    const opt = {
      margin: [8, 8, 8, 8],
      filename: `Manifest-${trip.tripCode}-${trip.travelDate}.pdf`,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, allowTaint: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    await window.html2pdf().set(opt).from(element).save();
  } catch (err) {
    const msg = (err && err.message) ? err.message : 'PDF Library ခေါ်ယူ၍ မရပါ။ Print ခလုတ်မှတစ်ဆင့် Save as PDF လုပ်နိုင်ပါသည်။';
    alert('PDF ထုတ်ရာတွင် အခက်အခဲရှိပါသည်: ' + msg);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-file-pdf me-1"></i> PDF ဒေါင်းလုဒ်ဆွဲရန်`;
  }
}

function exportManifestCSV() {
  const tripId = document.getElementById('manifestTripSelect').value;
  const trip = tripsMap[tripId];
  if (!trip) return;

  const tripBookings = bookings.filter(b => b.tripId === trip.id && b.paymentStatus !== 'cancelled');
  const rows = [["Seat No", "Seat Type", "Ticket No", "Booking No", "Passenger Name", "NRC", "Gender", "Phone", "Boarding Point", "Payment", "Remark"]];

  tripBookings.forEach(b => {
    (b.passengers || []).forEach(p => {
      rows.push([
        p.seatNo, p.isAisle ? 'Aisle Seat' : 'Standard', p.ticketNo || '', b.bookingId,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${(p.nrc || b.contactNrc || '').replace(/"/g, '""')}"`,
        p.gender, b.contactPhone,
        `"${(b.boardingPoint || '').replace(/"/g, '""')}"`,
        b.paymentStatus,
        `"${(b.remark || '').replace(/"/g, '""')}"`
      ]);
    });
  });

  const csvContent = "\uFEFF" + rows.map(e => e.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `Manifest-${trip.tripCode}-${trip.travelDate}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// =========================================================================
// 2. BUS TYPE SETUP, LIVE PREVIEW & TRIP SCHEDULES
// =========================================================================
function toggleAisleSeatInput() {
  const checked = document.getElementById('btHasAisleSeats').checked;
  document.getElementById('btAisleCountWrapper').classList.toggle('d-none', !checked);
}

function renderLiveBusPreview() {
  const box = document.getElementById('setupLivePreviewBox');
  if (!box) return;

  const steering = document.getElementById('btSteering').value;
  const layoutPattern = document.getElementById('btLayout').value;
  const totalSeats = Number(document.getElementById('btTotalSeats').value || 36);
  const numberingStyle = document.getElementById('btNumbering').value;
  const doorSystem = document.getElementById('btDoorSystem').value;
  const midDoorRow = Number(document.getElementById('btMidDoorRow').value || 5);
  const hasToilet = document.getElementById('btHasToilet').checked;
  const backRowFull = document.getElementById('btBackRowFull').checked;
  const hasAisleSeats = document.getElementById('btHasAisleSeats').checked;
  const aisleSeatCount = hasAisleSeats ? Number(document.getElementById('btAisleSeatCount').value || 0) : 0;

  let leftCols = 2, rightCols = 2;
  if (layoutPattern === '2-1') { leftCols = 2; rightCols = 1; }
  else if (layoutPattern === '1-2') { leftCols = 1; rightCols = 2; }
  else if (layoutPattern === '1-1') { leftCols = 1; rightCols = 1; }

  const seatsPerStandardRow = leftCols + rightCols;
  const aisleCol = leftCols + 1;
  const totalCols = leftCols + 1 + rightCols;
  const doorSide = steering === 'LHD' ? 'RIGHT' : 'LEFT';

  const colWidths = [];
  for (let c = 1; c <= totalCols; c++) colWidths.push(c === aisleCol ? '0.78fr' : '1fr');
  const gridTemplate = colWidths.join(' ');

  const hasFrontDoor = (doorSystem === 'FRONT_ONLY' || doorSystem === 'FRONT_MID' || doorSystem === 'FRONT_REAR');
  const hasMidDoor = (doorSystem === 'MID_ONLY' || doorSystem === 'FRONT_MID');
  const hasRearDoor = (doorSystem === 'FRONT_REAR');

  const frontHeaderHtml = steering === 'LHD'
    ? `<span class="badge bg-dark">ယာဉ်မောင်း (ဘယ်)</span>${hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့ပေါက်</span>` : `<span class="badge bg-light text-muted border">တံခါးမပါ</span>`}`
    : `${hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့ပေါက်</span>` : `<span class="badge bg-light text-muted border">တံခါးမပါ</span>`}<span class="badge bg-dark">ယာဉ်မောင်း (ညာ)</span>`;

  let html = `
    <div class="preview-windshield"></div>
    <div class="d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom small">${frontHeaderHtml}</div>
  `;

  let seatCounter = 1, aisleCounter = 1, rowIndex = 0;
  while (seatCounter <= totalSeats && rowIndex < 30) {
    const currentRowNum = rowIndex + 1;
    const rowLetter = String.fromCharCode(65 + (rowIndex % 26)) + (rowIndex >= 26 ? Math.floor(rowIndex / 26) : '');
    const remaining = totalSeats - seatCounter + 1;
    const isLastFullRow = backRowFull && remaining === (seatsPerStandardRow + 1);
    const isMidDoorRow = (hasMidDoor && currentRowNum === midDoorRow);

    html += `<div style="display:grid;grid-template-columns:${gridTemplate};gap:4px;margin-bottom:5px;align-items:center;">`;
    let colSeatIdx = 1;
    for (let c = 1; c <= totalCols; c++) {
      const isLeftSide = c <= leftCols;
      const isRightSide = c > aisleCol;
      const isAisle = c === aisleCol;

      if (isAisle) {
        if (isLastFullRow && seatCounter <= totalSeats) {
          const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
          html += `<div class="preview-seat">${escapeHtml(sLabel)}</div>`;
          seatCounter++; colSeatIdx++;
        } else if (hasAisleSeats && !isMidDoorRow && aisleCounter <= aisleSeatCount) {
          html += `<div class="preview-seat-aisle">M${aisleCounter}</div>`;
          aisleCounter++;
        } else {
          html += `<div class="text-center text-muted" style="font-size:0.6rem;">${escapeHtml(rowLetter)}</div>`;
        }
        continue;
      }

      if (isMidDoorRow && ((doorSide === 'LEFT' && isLeftSide) || (doorSide === 'RIGHT' && isRightSide))) {
        if ((doorSide === 'LEFT' && c === 1) || (doorSide === 'RIGHT' && c === totalCols)) {
          html += `<div class="preview-door">အလယ်ပေါက်</div>`;
        } else if (hasToilet) {
          html += `<div class="preview-door" style="border-color:#64748b;color:#334155;">WC</div>`;
        } else {
          html += `<div class="preview-door">လှေကား</div>`;
        }
        continue;
      }

      if (seatCounter <= totalSeats) {
        const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
        html += `<div class="preview-seat">${escapeHtml(sLabel)}</div>`;
        seatCounter++; colSeatIdx++;
      } else {
        html += `<div></div>`;
      }
    }
    html += `</div>`;
    rowIndex++;
  }

  if (hasRearDoor) {
    const doorHtml = `<span class="badge bg-info text-dark">အနောက်ပေါက်</span>`;
    const wcHtml = hasToilet ? `<span class="badge bg-secondary">WC</span>` : `<span></span>`;
    html += `<div class="d-flex justify-content-between pt-2 mt-1 border-top">${doorSide === 'LEFT' ? (doorHtml + wcHtml) : (wcHtml + doorHtml)}</div>`;
  }

  box.innerHTML = html;
}

async function saveBusType(e) {
  e.preventDefault();
  const editId = document.getElementById('btEditId').value.trim();
  const hasAisleSeats = document.getElementById('btHasAisleSeats').checked;
  const btPayload = {
    typeName: document.getElementById('btName').value.trim(),
    steering: document.getElementById('btSteering').value,
    layoutPattern: document.getElementById('btLayout').value,
    totalSeats: Number(document.getElementById('btTotalSeats').value),
    numberingStyle: document.getElementById('btNumbering').value,
    doorSystem: document.getElementById('btDoorSystem').value,
    midDoorRow: Number(document.getElementById('btMidDoorRow').value || 5),
    hasToilet: document.getElementById('btHasToilet').checked,
    backRowFull: document.getElementById('btBackRowFull').checked,
    hasAisleSeats,
    aisleSeatCount: hasAisleSeats ? Number(document.getElementById('btAisleSeatCount').value || 0) : 0
  };

  if (editId) {
    await db.collection('bus_types').doc(editId).update(btPayload);
    const idx = busTypes.findIndex(x => x.id === editId);
    if (idx > -1) busTypes[idx] = { id: editId, ...btPayload };

    const linkedTrips = trips.filter(t => t.busTypeId === editId && (t.status || 'active') === 'active');
    for (const lt of linkedTrips) {
      const syncFields = {
        busTypeName: btPayload.typeName,
        steering: btPayload.steering,
        layoutPattern: btPayload.layoutPattern,
        totalSeats: btPayload.totalSeats,
        numberingStyle: btPayload.numberingStyle,
        doorSystem: btPayload.doorSystem,
        midDoorRow: btPayload.midDoorRow,
        hasToilet: btPayload.hasToilet,
        backRowFull: btPayload.backRowFull,
        hasAisleSeats: btPayload.hasAisleSeats,
        aisleSeatCount: btPayload.aisleSeatCount
      };
      await db.collection('trips').doc(lt.id).update(syncFields);
      Object.assign(lt, syncFields);
    }
    alert('ကားအမျိုးအစား ပြင်ဆင်သိမ်းဆည်းပြီးပါပြီ။');
  } else {
    const docRef = await db.collection('bus_types').add(btPayload);
    busTypes.push({ id: docRef.id, ...btPayload });
  }

  cancelEditBusType();
  renderBusTypesUI();
  saveAdminLocalCache();
}

function editBusTypeItem(btId) {
  const bt = busTypes.find(x => x.id === btId);
  if (!bt) return;
  document.getElementById('btEditId').value = bt.id;
  document.getElementById('btName').value = bt.typeName || '';
  document.getElementById('btSteering').value = bt.steering || 'LHD';
  document.getElementById('btLayout').value = bt.layoutPattern || '2-2';
  document.getElementById('btTotalSeats').value = bt.totalSeats || 36;
  document.getElementById('btNumbering').value = bt.numberingStyle || 'ALPHA';
  document.getElementById('btDoorSystem').value = bt.doorSystem || 'FRONT_ONLY';
  document.getElementById('btMidDoorRow').value = bt.midDoorRow || 5;
  document.getElementById('btHasToilet').checked = Boolean(bt.hasToilet);
  document.getElementById('btBackRowFull').checked = Boolean(bt.backRowFull);
  document.getElementById('btHasAisleSeats').checked = Boolean(bt.hasAisleSeats);
  document.getElementById('btAisleSeatCount').value = bt.aisleSeatCount || 6;

  toggleAisleSeatInput();
  renderLiveBusPreview();

  document.getElementById('btEditModeBadge').classList.remove('d-none');
  document.getElementById('btnSaveBusType').innerHTML = `<i class="fa-solid fa-check me-1"></i> ပြင်ဆင်ချက် သိမ်းဆည်းမည်`;
  document.getElementById('btnCancelBusEdit').classList.remove('d-none');
  document.getElementById('busTypeForm').scrollIntoView({ behavior: 'smooth' });
}

function cancelEditBusType() {
  document.getElementById('btEditId').value = '';
  document.getElementById('busTypeForm').reset();
  document.getElementById('btTotalSeats').value = 36;
  document.getElementById('btMidDoorRow').value = 5;
  document.getElementById('btAisleSeatCount').value = 6;
  toggleAisleSeatInput();
  renderLiveBusPreview();

  document.getElementById('btEditModeBadge').classList.add('d-none');
  document.getElementById('btnSaveBusType').innerHTML = `<i class="fa-solid fa-floppy-disk me-1"></i> ကားအမျိုးအစား သိမ်းဆည်းမည်`;
  document.getElementById('btnCancelBusEdit').classList.add('d-none');
}

async function deleteBusTypeItem(btId) {
  if (!confirm('ဤကားအမျိုးအစားကို ဖျက်ပစ်ရန် သေချာပါသလား?')) return;
  await db.collection('bus_types').doc(btId).delete();
  busTypes = busTypes.filter(x => x.id !== btId);
  if (document.getElementById('btEditId').value === btId) cancelEditBusType();
  renderBusTypesUI();
  saveAdminLocalCache();
}

function renderBusTypesUI() {
  const listEl = document.getElementById('savedBusTypesList');
  const selectEl = document.getElementById('trBusTypeSelect');
  if (!listEl || !selectEl) return;

  if (busTypes.length === 0) {
    listEl.innerHTML = `<div class="small text-muted">ကားအမျိုးအစား မသတ်မှတ်ရသေးပါ။</div>`;
    selectEl.innerHTML = `<option value="">-- ကားအမျိုးအစား ရွေးပါ --</option>`;
    return;
  }

  listEl.innerHTML = busTypes.map(bt => {
    const aisleInfo = bt.hasAisleSeats ? ` + အလယ်ခုံ (${bt.aisleSeatCount})` : '';
    return `
      <div class="d-flex justify-content-between align-items-center bg-light p-2 rounded border small">
        <div>
          <strong>${escapeHtml(bt.typeName)}</strong>
          <span class="text-muted">(${escapeHtml(bt.steering)} • ${escapeHtml(bt.layoutPattern)} • ${Number(bt.totalSeats)} ခုံ${escapeHtml(aisleInfo)})</span>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-sm btn-outline-dark py-0 px-2" onclick="editBusTypeItem('${escapeHtml(bt.id)}')"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-sm btn-outline-danger py-0 px-2" onclick="deleteBusTypeItem('${escapeHtml(bt.id)}')"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `;
  }).join('');

  selectEl.innerHTML = busTypes.map(bt => {
    const aisleInfo = bt.hasAisleSeats ? ` + အလယ် ${bt.aisleSeatCount}` : '';
    return `<option value="${escapeHtml(bt.id)}">${escapeHtml(bt.typeName)} (${escapeHtml(bt.steering)} - ${Number(bt.totalSeats)} ခုံ${escapeHtml(aisleInfo)})</option>`;
  }).join('');
  onTripBusTypeChange();
}

function onTripBusTypeChange() {
  const busTypeId = document.getElementById('trBusTypeSelect').value;
  const bt = busTypes.find(x => x.id === busTypeId);
  const aislePriceBox = document.getElementById('trAislePriceBox');
  if (!aislePriceBox) return;
  if (bt && bt.hasAisleSeats) {
    aislePriceBox.classList.remove('d-none');
  } else {
    aislePriceBox.classList.add('d-none');
    document.getElementById('trAislePrice').value = '';
  }
}

async function saveTripSchedule(e) {
  e.preventDefault();
  const busTypeId = document.getElementById('trBusTypeSelect').value;
  const bt = busTypes.find(x => x.id === busTypeId);
  if (!bt) { alert('ကားအမျိုးအစား ရွေးချယ်ပေးပါ။'); return; }

  const cleanCode = document.getElementById('trCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const rawPoints = document.getElementById('trBoardingPoints').value.split(',').map(s => s.trim()).filter(Boolean);
  const stdPrice = Number(document.getElementById('trPrice').value);
  const rawAislePrice = Number(document.getElementById('trAislePrice').value || 0);
  const finalAislePrice = (bt.hasAisleSeats && rawAislePrice > 0) ? rawAislePrice : stdPrice;

  await db.collection('trips').add({
    tripCode: cleanCode,
    origin: document.getElementById('trOrigin').value.trim(),
    destination: document.getElementById('trDest').value.trim(),
    travelDate: document.getElementById('trDate').value,
    departureTime: document.getElementById('trDepTime').value.trim(),
    arrivalTime: document.getElementById('trArrTime').value.trim(),
    busTypeId: bt.id,
    busTypeName: bt.typeName,
    steering: bt.steering,
    layoutPattern: bt.layoutPattern,
    totalSeats: bt.totalSeats,
    numberingStyle: bt.numberingStyle || 'ALPHA',
    doorSystem: bt.doorSystem || 'FRONT_ONLY',
    midDoorRow: bt.midDoorRow || 5,
    hasToilet: Boolean(bt.hasToilet),
    backRowFull: Boolean(bt.backRowFull),
    hasAisleSeats: Boolean(bt.hasAisleSeats),
    aisleSeatCount: bt.hasAisleSeats ? Number(bt.aisleSeatCount || 0) : 0,
    price: stdPrice,
    aislePrice: finalAislePrice,
    boardingPoints: rawPoints,
    status: 'active',
    seats: {}
  });
  document.getElementById('tripSetupForm').reset();
  onTripBusTypeChange();
}

async function loadCompletedTripsOnDemand() {
  if (archivedTripsLoaded) return;
  try {
    const snap = await db.collection('trips').where('status', 'in', ['completed', 'cancelled']).limit(50).get();
    archivedTripsLoaded = true;
    snap.forEach(d => {
      const obj = { id: d.id, ...d.data() };
      if (!tripsMap[obj.id]) {
        trips.push(obj);
        tripsMap[obj.id] = obj;
      }
    });
    renderTripsUI();
    populateManifestDropdown();
  } catch (e) {}
}

function renderTripsUI() {
  const activeTbody = document.getElementById('savedActiveTripsTbody');
  const compTbody = document.getElementById('savedCompletedTripsTbody');
  const filterSel = document.getElementById('adminFilterTrip');
  if (!activeTbody || !compTbody || !filterSel) return;

  const currentVal = filterSel.value;
  filterSel.innerHTML = `<option value="ALL">ခရီးစဉ်အားလုံး</option>` +
    trips.map(t => `<option value="${escapeHtml(t.tripCode)}">${escapeHtml(t.tripCode)} (${escapeHtml(t.origin)}-${escapeHtml(t.destination)})</option>`).join('');
  filterSel.value = currentVal || 'ALL';

  const activeList = trips.filter(t => (t.status || 'active') === 'active');
  const compList = trips.filter(t => (t.status || 'active') !== 'active');

  document.getElementById('completedTripsCountLabel').textContent = archivedTripsLoaded ? compList.length : 'နှိပ်၍ကြည့်ရန်';

  activeTbody.innerHTML = activeList.length === 0
    ? `<tr><td colspan="6" class="text-center text-muted py-2">ပြေးဆွဲဆဲ ခရီးစဉ်မရှိပါ။</td></tr>`
    : activeList.map(t => buildTripRowHTML(t, false)).join('');

  compTbody.innerHTML = compList.length === 0
    ? `<tr><td colspan="6" class="text-center text-muted py-2">ပြီးဆုံး ခရီးစဉ်မရှိပါ။</td></tr>`
    : compList.map(t => buildTripRowHTML(t, true)).join('');
}

function buildTripRowHTML(t, isDimmed) {
  const st = t.status || 'active';
  const badge = st === 'active'
    ? `<span class="badge bg-success">Active</span>`
    : st === 'completed'
    ? `<span class="badge bg-secondary">Done</span>`
    : `<span class="badge bg-danger">Closed</span>`;

  const hasDiffAisle = t.hasAisleSeats && t.aislePrice && Number(t.aislePrice) !== Number(t.price);
  const priceDisplay = hasDiffAisle
    ? `${Number(t.price).toLocaleString()} <div class="text-danger" style="font-size:0.68rem;">အလယ်: ${Number(t.aislePrice).toLocaleString()}</div>`
    : `${Number(t.price).toLocaleString()}`;

  return `
    <tr class="${isDimmed ? 'completed-dimmed' : ''}">
      <td class="fw-bold font-monospace">${escapeHtml(t.tripCode)}</td>
      <td>${escapeHtml(t.origin)}→${escapeHtml(t.destination)}</td>
      <td>${escapeHtml(t.travelDate)}</td>
      <td class="fw-bold">${priceDisplay}</td>
      <td>${badge}</td>
      <td class="text-end">
        <button class="btn btn-sm btn-outline-dark py-0 px-2" onclick="openEditTripModal('${escapeHtml(t.id)}')">
          <i class="fa-solid fa-pen"></i>
        </button>
      </td>
    </tr>
  `;
}

function openEditTripModal(tripId) {
  const t = tripsMap[tripId];
  if (!t) return;
  document.getElementById('editTrId').value = t.id;
  document.getElementById('editTrCode').value = t.tripCode || '';
  document.getElementById('editTrStatus').value = t.status || 'active';
  document.getElementById('editTrOrigin').value = t.origin || '';
  document.getElementById('editTrDest').value = t.destination || '';
  document.getElementById('editTrDate').value = t.travelDate || '';
  document.getElementById('editTrDep').value = t.departureTime || '';
  document.getElementById('editTrArr').value = t.arrivalTime || '';
  document.getElementById('editTrPrice').value = t.price || 0;
  document.getElementById('editTrAislePrice').value = t.aislePrice || t.price || 0;
  document.getElementById('editTrBoardingPoints').value = (t.boardingPoints || []).join(', ');
  new bootstrap.Modal(document.getElementById('editTripModal')).show();
}

async function saveEditedTrip() {
  const id = document.getElementById('editTrId').value;
  if (!id) return;
  const newStatus = document.getElementById('editTrStatus').value;
  const stdPrice = Number(document.getElementById('editTrPrice').value);
  const rawAislePrice = Number(document.getElementById('editTrAislePrice').value || 0);
  const rawPoints = document.getElementById('editTrBoardingPoints').value.split(',').map(s => s.trim()).filter(Boolean);
  const updatedFields = {
    tripCode: document.getElementById('editTrCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''),
    status: newStatus,
    origin: document.getElementById('editTrOrigin').value.trim(),
    destination: document.getElementById('editTrDest').value.trim(),
    travelDate: document.getElementById('editTrDate').value,
    departureTime: document.getElementById('editTrDep').value.trim(),
    arrivalTime: document.getElementById('editTrArr').value.trim(),
    price: stdPrice,
    aislePrice: rawAislePrice > 0 ? rawAislePrice : stdPrice,
    boardingPoints: rawPoints
  };
  await db.collection('trips').doc(id).update(updatedFields);
  if (tripsMap[id]) {
    Object.assign(tripsMap[id], updatedFields);
    renderTripsUI();
    renderAdminBookingsTable();
  }
  bootstrap.Modal.getInstance(document.getElementById('editTripModal')).hide();
}

async function deleteTripFromModal() {
  const id = document.getElementById('editTrId').value;
  if (!id || !confirm('ဤခရီးစဉ်ကို ဖျက်ပစ်ရန် သေချာပါသလား?')) return;
  await db.collection('trips').doc(id).delete();
  trips = trips.filter(t => t.id !== id);
  delete tripsMap[id];
  renderTripsUI();
  bootstrap.Modal.getInstance(document.getElementById('editTripModal')).hide();
}

// =========================================================================
// 3. BOARDING QR SCANNER & MANUAL TICKET VERIFICATION
// =========================================================================
function populateScannerTripSelect() {
  const sel = document.getElementById('scannerTripSelect');
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = trips.map(t =>
    `<option value="${escapeHtml(t.id)}">${escapeHtml(t.tripCode)} — ${escapeHtml(t.origin)} → ${escapeHtml(t.destination)} (${escapeHtml(t.travelDate)})</option>`
  ).join('');
  if (cur && tripsMap[cur]) sel.value = cur;
  populateScannerTicketDropdown();
}

function populateScannerTicketDropdown() {
  const tripId = document.getElementById('scannerTripSelect')?.value;
  const ticketSel = document.getElementById('scannerTicketSelect');
  if (!ticketSel) return;

  const tripBookings = bookings.filter(b => b.tripId === tripId && b.paymentStatus !== 'cancelled');
  const options = [];

  tripBookings.forEach(b => {
    (b.passengers || []).forEach(p => {
      const tNo = p.ticketNo || '';
      const brdStatus = p.boarded ? ' [တက်ပြီး]' : '';
      options.push({
        seatNo: p.seatNo,
        ticketNo: tNo,
        label: `ခုံ ${p.seatNo} — ${tNo} — ${p.name} (${String(b.paymentStatus || '').toUpperCase()})${brdStatus}`
      });
    });
  });

  options.sort((a, b) => String(a.seatNo).localeCompare(String(b.seatNo), undefined, { numeric: true }));
  ticketSel.innerHTML = options.length === 0
    ? `<option value="">-- လက်မှတ်မရှိသေးပါ --</option>`
    : options.map(o => `<option value="${escapeHtml(o.ticketNo)}">${escapeHtml(o.label)}</option>`).join('');
}

function verifySelectedDropdownTicket() {
  const tNo = document.getElementById('scannerTicketSelect').value;
  if (tNo) handleTicketVerification(tNo);
}

function verifyManualToken() {
  const token = document.getElementById('manualTokenInput').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (token) handleTicketVerification(token);
}

async function startCameraScanner() {
  try {
    await ensureQrScannerLibLoaded();
  } catch (e) {
    alert(e.message || 'QR Scanner library ခေါ်ယူ၍ မရပါ။');
    return;
  }
  if (html5QrScanner) return;
  html5QrScanner = new window.Html5Qrcode("qrReaderBox");
  html5QrScanner.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: { width: 240, height: 240 } },
    (decodedText) => {
      const now = Date.now();
      if (decodedText === lastScannedCode && (now - lastScannedTime) < 3000) return;
      lastScannedCode = decodedText;
      lastScannedTime = now;
      handleTicketVerification(decodedText);
    },
    () => {}
  ).catch(err => {
    html5QrScanner = null;
    alert("Camera ဖွင့်မရပါ: " + err);
  });
}

function stopCameraScanner() {
  if (html5QrScanner) {
    const scannerRef = html5QrScanner;
    html5QrScanner = null;
    scannerRef.stop().then(() => scannerRef.clear()).catch(() => {});
  }
}

function showQrResultPopup(type, title, bodyHtml) {
  const hdr = document.getElementById('qrPopupHeader');
  hdr.className = `modal-header text-white ${type === 'success' ? 'bg-success' : type === 'warning' ? 'bg-warning text-dark' : 'bg-danger'}`;
  document.getElementById('qrPopupTitle').innerHTML = escapeHtml(title);
  document.getElementById('qrPopupBody').innerHTML = bodyHtml;
  bootstrap.Modal.getOrCreateInstance(document.getElementById('qrScanPopupModal')).show();
}

async function handleTicketVerification(rawInput) {
  let lookupToken = rawInput.trim();
  try {
    const parsed = JSON.parse(rawInput);
    if (parsed.token) lookupToken = parsed.token;
  } catch (e) {}

  const resBox = document.getElementById('scanResultContainer');
  resBox.innerHTML = `<div class="text-center"><div class="spinner-border text-warning"></div></div>`;

  let targetBooking = null;
  let passIndex = -1;

  for (const b of bookings) {
    const idx = (b.passengers || []).findIndex(p => p.ticketNo && p.ticketNo.toUpperCase() === lookupToken.toUpperCase());
    if (idx > -1) { targetBooking = b; passIndex = idx; break; }
  }

  if (!targetBooking || passIndex === -1) {
    const errHtml = `<i class="fa-solid fa-circle-xmark text-danger display-3 mb-2"></i><h5 class="fw-bold text-danger">လက်မှတ် မမှန်ကန်ပါ</h5><div class="font-monospace fw-bold">${escapeHtml(lookupToken)}</div>`;
    resBox.innerHTML = `<div class="alert alert-danger p-3 text-center">${errHtml}</div>`;
    showQrResultPopup('danger', 'လက်မှတ် မမှန်ကန်ပါ!', errHtml);
    return;
  }

  const passenger = targetBooking.passengers[passIndex];
  const tNo = passenger.ticketNo;

  if (targetBooking.paymentStatus !== 'paid') {
    const warnHtml = `<i class="fa-solid fa-circle-exclamation text-warning display-3 mb-2"></i><h5 class="fw-bold">ငွေမရှင်းရသေးပါ!</h5><div class="fw-bold text-danger">${escapeHtml(tNo)} (ခုံ: ${escapeHtml(passenger.seatNo)})</div><div>${escapeHtml(passenger.name)}</div>`;
    resBox.innerHTML = `<div class="alert alert-warning p-3 text-center">${warnHtml}</div>`;
    showQrResultPopup('warning', 'ငွေမရှင်းရသေးပါ!', warnHtml);
    return;
  }

  if (passenger.boarded) {
    const dupHtml = `<i class="fa-solid fa-ban text-danger display-3 mb-2"></i><h5 class="fw-bold text-danger">တက်ရောက်ပြီးသား လက်မှတ်ဖြစ်ပါသည်!</h5><div class="fw-bold">${escapeHtml(tNo)} — ခုံ: ${escapeHtml(passenger.seatNo)}</div><div>${escapeHtml(passenger.name)}</div><div class="badge bg-danger mt-2">${escapeHtml(passenger.boardedAt)}</div>`;
    resBox.innerHTML = `<div class="alert alert-danger p-3 text-center">${dupHtml}</div>`;
    showQrResultPopup('danger', 'Already Boarded!', dupHtml);
    return;
  }

  const nowStr = new Date().toLocaleString('en-GB');
  const updatedPassengers = targetBooking.passengers.map((item, i) =>
    i === passIndex ? { ...item, boarded: true, boardedAt: nowStr } : item
  );

  await db.collection('bookings').doc(targetBooking.bookingId).update({
    passengers: updatedPassengers
  });
  targetBooking.passengers = updatedPassengers;

  playAlertBell();
  const okHtml = `
    <i class="fa-solid fa-circle-check text-success display-3 mb-2"></i>
    <div class="fs-4 fw-bold text-danger font-monospace">TICKET: ${escapeHtml(tNo)}</div>
    <div class="display-6 fw-bold text-dark my-1">ခုံ: ${escapeHtml(passenger.seatNo)}</div>
    <div class="fs-5 fw-bold text-primary">${escapeHtml(passenger.name)}</div>
    <div class="small text-secondary">${escapeHtml(passenger.nrc || targetBooking.contactNrc || '-')} | ${escapeHtml(targetBooking.tripCode)}</div>
    <div class="small text-danger fw-semibold mt-1">${escapeHtml(targetBooking.boardingPoint || '-')}</div>
    <div class="badge bg-success mt-3 px-3 py-2">${escapeHtml(nowStr)}</div>
  `;
  resBox.innerHTML = `<div class="alert alert-success p-3 text-center">${okHtml}</div>`;
  showQrResultPopup('success', 'ကားပေါ်တက်ရောက်ခွင့် အတည်ပြုပြီး', okHtml);
}
