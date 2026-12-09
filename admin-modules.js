// =========================================================================
// admin-modules.js — Manifest (Native Canvas PDF & Seat Phone),
//                    Walk-in Booking, Bus/Trip Setup & QR Scanner
// =========================================================================

// Load jsPDF directly for native HarfBuzz-shaped Myanmar PDF generation
function ensureJsPdfLoaded() {
  const check = () => Boolean((window.jspdf && window.jspdf.jsPDF) || window.jsPDF);
  return loadScriptWithFallback(
    [
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
      'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
      'https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js'
    ],
    check,
    'jsPDF Library'
  );
}

// =========================================================================
// 1. PASSENGER MANIFEST (VISUAL SEATING PLAN WITH PHONE + NATIVE PDF & CSV)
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

function getManifestDataForTrip(trip) {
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
        name: p.name || b.contactName || '-',
        nrc: p.nrc || b.contactNrc || '-',
        gender: p.gender === 'M' ? 'ကျား' : p.gender === 'F' ? 'မ' : 'သံဃာ',
        phone: b.contactPhone || '-',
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
  return { seatRows, seatPassengerMap, totalSeats };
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

  const { seatRows, seatPassengerMap, totalSeats } = getManifestDataForTrip(trip);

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

function getBusLayoutRowsStructure(trip) {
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

  const hasFrontDoor = (doorSystem === 'FRONT_ONLY' || doorSystem === 'FRONT_MID' || doorSystem === 'FRONT_REAR');
  const hasMidDoor = (doorSystem === 'MID_ONLY' || doorSystem === 'FRONT_MID');
  const hasRearDoor = (doorSystem === 'FRONT_REAR');

  const rows = [];
  let seatCounter = 1, aisleCounter = 1, rowIndex = 0;

  while (seatCounter <= totalSeats && rowIndex < 30) {
    const currentRowNum = rowIndex + 1;
    const rowLetter = String.fromCharCode(65 + (rowIndex % 26)) + (rowIndex >= 26 ? Math.floor(rowIndex / 26) : '');
    const remaining = totalSeats - seatCounter + 1;
    const isLastFullRow = backRowFull && remaining === (seatsPerStandardRow + 1);
    const isMidDoorRow = (hasMidDoor && currentRowNum === midDoorRow);

    const cells = [];
    let colSeatIdx = 1;

    for (let c = 1; c <= totalCols; c++) {
      const isLeftSide = c <= leftCols;
      const isRightSide = c > aisleCol;
      const isAisle = c === aisleCol;

      if (isAisle) {
        if (isLastFullRow && seatCounter <= totalSeats) {
          const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
          cells.push({ type: 'seat', seatNo: sLabel, isAisle: false });
          seatCounter++; colSeatIdx++;
        } else if (hasAisleSeats && !isMidDoorRow && aisleCounter <= aisleSeatCount) {
          cells.push({ type: 'seat', seatNo: `M${aisleCounter}`, isAisle: true });
          aisleCounter++;
        } else {
          cells.push({ type: 'aisle', label: rowLetter });
        }
        continue;
      }

      if (isMidDoorRow && ((doorSide === 'LEFT' && isLeftSide) || (doorSide === 'RIGHT' && isRightSide))) {
        if ((doorSide === 'LEFT' && c === 1) || (doorSide === 'RIGHT' && c === totalCols)) {
          cells.push({ type: 'door', label: 'အလယ်တံခါး' });
        } else if (hasToilet) {
          cells.push({ type: 'wc', label: 'သန့်စင်ခန်း (WC)' });
        } else {
          cells.push({ type: 'stairs', label: 'လှေကား' });
        }
        continue;
      }

      if (seatCounter <= totalSeats) {
        const sLabel = numberingStyle === 'NUMERIC' ? String(seatCounter) : `${rowLetter}${colSeatIdx}`;
        cells.push({ type: 'seat', seatNo: sLabel, isAisle: false });
        seatCounter++; colSeatIdx++;
      } else {
        cells.push({ type: 'empty' });
      }
    }
    rows.push(cells);
    rowIndex++;
  }

  return {
    steering, leftCols, rightCols, aisleCol, totalCols, doorSide,
    hasFrontDoor, hasRearDoor, hasToilet, rows
  };
}

function renderManifestVisualPlan(trip, seatPassengerMap) {
  const visualBox = document.getElementById('manifestVisualSeatPlan');
  const layout = getBusLayoutRowsStructure(trip);

  const colWidths = [];
  for (let c = 1; c <= layout.totalCols; c++) colWidths.push(c === layout.aisleCol ? '0.92fr' : '1fr');
  const gridTemplate = colWidths.join(' ');

  let html = `
    <div class="d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom small fw-bold">
      ${layout.steering === 'LHD'
        ? `<span class="badge bg-dark">ယာဉ်မောင်း (ဘယ်မောင်း)</span>${layout.hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့တံခါးပေါက်</span>` : `<span></span>`}`
        : `${layout.hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့တံခါးပေါက်</span>` : `<span></span>`}<span class="badge bg-dark">ယာဉ်မောင်း (ညာမောင်း)</span>`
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
        <div class="text-primary fw-semibold mt-1" style="font-size:0.63rem;word-break:break-all;">NRC: ${escapeHtml(p.nrc)}</div>
        <div class="text-dark fw-semibold" style="font-size:0.64rem;"><i class="fa-solid fa-phone text-success me-1" style="font-size:0.58rem;"></i>${escapeHtml(p.phone)}</div>
      </div>
    `;
  };

  layout.rows.forEach(rowCells => {
    html += `<div style="display:grid;grid-template-columns:${gridTemplate};gap:6px;margin-bottom:6px;align-items:stretch;">`;
    rowCells.forEach(cell => {
      if (cell.type === 'seat') {
        html += buildSeatCell(cell.seatNo, cell.isAisle);
      } else if (cell.type === 'aisle') {
        html += `<div class="d-flex align-items-center justify-content-center text-muted small fw-bold">${escapeHtml(cell.label)}</div>`;
      } else if (cell.type === 'door' || cell.type === 'stairs') {
        html += `<div class="manifest-door-card">${escapeHtml(cell.label)}</div>`;
      } else if (cell.type === 'wc') {
        html += `<div class="manifest-door-card" style="border-color:#64748b;color:#334155;">${escapeHtml(cell.label)}</div>`;
      } else {
        html += `<div></div>`;
      }
    });
    html += `</div>`;
  });

  if (layout.hasRearDoor) {
    const doorHtml = `<span class="badge bg-info text-dark">အနောက်တံခါးပေါက်</span>`;
    const wcHtml = layout.hasToilet ? `<span class="badge bg-secondary">သန့်စင်ခန်း (WC)</span>` : `<span></span>`;
    html += `<div class="d-flex justify-content-between pt-2 mt-2 border-top">
      ${layout.doorSide === 'LEFT' ? (doorHtml + wcHtml) : (wcHtml + doorHtml)}
    </div>`;
  }

  visualBox.innerHTML = html;
}

// =========================================================================
// NATIVE CANVAS + jsPDF MANIFEST GENERATOR (100% ACCURATE MYANMAR SCRIPT)
// =========================================================================
function fitCanvasText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str || ctx.measureText(str).width <= maxWidth) return str;
  let trimmed = str;
  while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + '…';
}

async function exportManifestPDF() {
  const tripId = document.getElementById('manifestTripSelect').value;
  const trip = tripsMap[tripId];
  if (!trip) return;

  const btn = document.getElementById('btnExportManifestPdf');
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> PDF ထုတ်နေသည်...`;

  try {
    await ensureJsPdfLoaded();
    const JsPDFClass = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    const { seatRows, seatPassengerMap, totalSeats } = getManifestDataForTrip(trip);
    const layout = getBusLayoutRowsStructure(trip);

    // High-Res A4 Portrait Canvas (1240 x 1754 px)
    const W = 1240, H = 1754, M = 56, CW = W - M * 2;
    const pages = [];

    const createNewPage = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      pages.push({ canvas: c, ctx });
      return { canvas: c, ctx };
    };

    let { ctx } = createNewPage();
    let curY = M;

    // 1. Header Banner
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(M, curY, CW, 118);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(M, curY + 114, CW, 6);

    let titleX = M + 26;
    if (preloadedAdminLogo) {
      try {
        const maxW = 84, maxH = 74;
        const ratio = preloadedAdminLogo.width / preloadedAdminLogo.height;
        const dW = ratio > 1 ? maxW : maxH * ratio;
        const dH = ratio > 1 ? maxW / ratio : maxH;
        ctx.drawImage(preloadedAdminLogo, M + 22 + (maxW - dW) / 2, curY + 20 + (maxH - dH) / 2, dW, dH);
        titleX = M + 120;
      } catch (e) {}
    }

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px "Noto Sans Myanmar", sans-serif';
    ctx.fillText('Universal Travels & Tours', titleX, curY + 50);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px sans-serif';
    ctx.fillText('OFFICIAL PASSENGER SEATING MANIFEST', titleX, curY + 84);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Noto Sans Myanmar", sans-serif';
    ctx.fillText(`${trip.tripCode} (${trip.origin} → ${trip.destination})`, M + CW - 24, curY + 48);
    ctx.fillStyle = '#fde68a';
    ctx.font = '18px "Noto Sans Myanmar", sans-serif';
    ctx.fillText(`ရက်စွဲ: ${trip.travelDate}  |  ထွက်ချိန်: ${trip.departureTime}`, M + CW - 24, curY + 84);
    ctx.textAlign = 'left';

    curY += 136;

    // 2. Summary Boxes
    const boxGap = 16;
    const boxW = (CW - boxGap * 2) / 3;
    const stats = [
      { label: 'စုစုပေါင်းခုံ', val: `${totalSeats} ခုံ`, color: '#0f172a' },
      { label: 'ရောင်းပြီး / ဘိုကင်', val: `${seatRows.length} ခုံ`, color: '#ea580c' },
      { label: 'ခုံအလွတ်', val: `${Math.max(0, totalSeats - seatRows.length)} ခုံ`, color: '#16a34a' }
    ];
    stats.forEach((st, idx) => {
      const bx = M + idx * (boxW + boxGap);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx, curY, boxW, 54);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, curY, boxW, 54);
      ctx.fillStyle = '#475569';
      ctx.font = '18px "Noto Sans Myanmar", sans-serif';
      ctx.fillText(`${st.label}:`, bx + 18, curY + 34);
      ctx.fillStyle = st.color;
      ctx.font = 'bold 22px "Noto Sans Myanmar", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(st.val, bx + boxW - 18, curY + 35);
      ctx.textAlign = 'left';
    });

    curY += 74;

    // 3. Visual Seating Plan Section
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px "Noto Sans Myanmar", sans-serif';
    ctx.fillText('ထိုင်ခုံအခင်းအကျင်းအလိုက် ခရီးသည်စာရင်း (Seating Plan)', M, curY + 18);
    curY += 30;

    const cabH = 42;
    const rowH = 104;
    const rowGap = 8;
    const rearH = layout.hasRearDoor ? 40 : 0;
    const planBoxH = cabH + 14 + layout.rows.length * (rowH + rowGap) + rearH + 16;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(M, curY, CW, planBoxH);

    // Driver & Front Door Bar
    const innerX = M + 14;
    const innerW = CW - 28;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(innerX, curY + 10, innerW, cabH);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px "Noto Sans Myanmar", sans-serif';
    if (layout.steering === 'LHD') {
      ctx.fillText('ယာဉ်မောင်း (ဘယ်မောင်း)', innerX + 16, curY + 37);
      if (layout.hasFrontDoor) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0369a1';
        ctx.fillText('အရှေ့တံခါးပေါက်', innerX + innerW - 16, curY + 37);
        ctx.textAlign = 'left';
      }
    } else {
      if (layout.hasFrontDoor) {
        ctx.fillStyle = '#0369a1';
        ctx.fillText('အရှေ့တံခါးပေါက်', innerX + 16, curY + 37);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('ယာဉ်မောင်း (ညာမောင်း)', innerX + innerW - 16, curY + 37);
      ctx.textAlign = 'left';
    }

    let gridY = curY + cabH + 22;
    const colWeights = [];
    for (let c = 1; c <= layout.totalCols; c++) colWeights.push(c === layout.aisleCol ? 0.92 : 1);
    const weightSum = colWeights.reduce((a, b) => a + b, 0);
    const cellGap = 8;
    const availRowW = innerW - cellGap * (layout.totalCols - 1);

    layout.rows.forEach(rowCells => {
      let cellX = innerX;
      rowCells.forEach((cell, cIdx) => {
        const cellW = (availRowW * colWeights[cIdx]) / weightSum;

        if (cell.type === 'seat') {
          const p = seatPassengerMap[cell.seatNo];
          ctx.fillStyle = !p ? '#f8fafc' : (p.paymentStatus === 'paid' ? '#f0fdf4' : '#fff7ed');
          ctx.fillRect(cellX, gridY, cellW, rowH);
          ctx.strokeStyle = !p ? '#cbd5e1' : (p.paymentStatus === 'paid' ? '#16a34a' : '#ea580c');
          ctx.lineWidth = 2;
          ctx.strokeRect(cellX, gridY, cellW, rowH);

          // Seat Number
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 17px sans-serif';
          ctx.fillText(cell.seatNo, cellX + 8, gridY + 21);

          if (!p) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '15px "Noto Sans Myanmar", sans-serif';
            ctx.fillText('အလွတ်', cellX + 8, gridY + 52);
          } else {
            // Gender Tag
            ctx.textAlign = 'right';
            ctx.fillStyle = p.gender === 'ကျား' ? '#1d4ed8' : p.gender === 'မ' ? '#dc2626' : '#b45309';
            ctx.font = 'bold 14px "Noto Sans Myanmar", sans-serif';
            ctx.fillText(p.gender, cellX + cellW - 8, gridY + 20);
            ctx.textAlign = 'left';

            // Divider
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cellX + 6, gridY + 27);
            ctx.lineTo(cellX + cellW - 6, gridY + 27);
            ctx.stroke();

            // Name, NRC, Phone
            const padW = cellW - 14;
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 15px "Noto Sans Myanmar", sans-serif';
            ctx.fillText(fitCanvasText(ctx, p.name, padW), cellX + 7, gridY + 47);

            ctx.fillStyle = '#1d4ed8';
            ctx.font = '13px "Noto Sans Myanmar", sans-serif';
            ctx.fillText(fitCanvasText(ctx, `NRC: ${p.nrc}`, padW), cellX + 7, gridY + 69);

            ctx.fillStyle = '#047857';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText(fitCanvasText(ctx, p.phone, padW), cellX + 7, gridY + 91);
          }
        } else if (cell.type === 'aisle') {
          ctx.fillStyle = '#64748b';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(cell.label, cellX + cellW / 2, gridY + rowH / 2 + 6);
          ctx.textAlign = 'left';
        } else if (cell.type === 'door' || cell.type === 'stairs' || cell.type === 'wc') {
          ctx.fillStyle = '#f0f9ff';
          ctx.fillRect(cellX, gridY, cellW, rowH);
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cellX, gridY, cellW, rowH);
          ctx.fillStyle = '#0369a1';
          ctx.font = 'bold 14px "Noto Sans Myanmar", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(fitCanvasText(ctx, cell.label, cellW - 8), cellX + cellW / 2, gridY + rowH / 2 + 5);
          ctx.textAlign = 'left';
        }

        cellX += cellW + cellGap;
      });
      gridY += rowH + rowGap;
    });

    if (layout.hasRearDoor) {
      ctx.fillStyle = '#0369a1';
      ctx.font = 'bold 15px "Noto Sans Myanmar", sans-serif';
      const doorTxt = 'အနောက်တံခါးပေါက်';
      const wcTxt = layout.hasToilet ? 'သန့်စင်ခန်း (WC)' : '';
      if (layout.doorSide === 'LEFT') {
        ctx.fillText(doorTxt, innerX + 10, gridY + 24);
        ctx.textAlign = 'right';
        ctx.fillText(wcTxt, innerX + innerW - 10, gridY + 24);
        ctx.textAlign = 'left';
      } else {
        ctx.fillText(wcTxt, innerX + 10, gridY + 24);
        ctx.textAlign = 'right';
        ctx.fillText(doorTxt, innerX + innerW - 10, gridY + 24);
        ctx.textAlign = 'left';
      }
    }

    curY += planBoxH + 28;

    // 4. Detailed Passenger Table (Auto-paginated across A4 pages if needed)
    const cols = [
      { label: 'ခုံ', w: 64 },
      { label: 'Ticket No.', w: 125 },
      { label: 'ခရီးသည်အမည်', w: 185 },
      { label: 'မှတ်ပုံတင် (NRC)', w: 185 },
      { label: 'ကျား/မ', w: 72 },
      { label: 'ဖုန်းနံပါတ်', w: 135 },
      { label: 'ဂိတ်ခွဲ', w: 145 },
      { label: 'ငွေ', w: 74 },
      { label: 'Remark', w: 135 }
    ];
    const tblHeaderH = 42;
    const tblRowH = 40;

    const drawTableHeader = (targetCtx, yPos) => {
      targetCtx.fillStyle = '#0f172a';
      targetCtx.font = 'bold 19px "Noto Sans Myanmar", sans-serif';
      targetCtx.fillText('ခုံနံပါတ်အစဉ်လိုက် အသေးစိတ်စာရင်း', M, yPos + 16);
      const headerTop = yPos + 28;
      targetCtx.fillStyle = '#1e293b';
      targetCtx.fillRect(M, headerTop, CW, tblHeaderH);
      targetCtx.fillStyle = '#ffffff';
      targetCtx.font = 'bold 15px "Noto Sans Myanmar", sans-serif';
      let x = M;
      cols.forEach(col => {
        targetCtx.fillText(col.label, x + 8, headerTop + 26);
        x += col.w;
      });
      return headerTop + tblHeaderH;
    };

    if (curY + 120 > H - M) {
      ({ ctx } = createNewPage());
      curY = M;
    }
    curY = drawTableHeader(ctx, curY);

    if (seatRows.length === 0) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(M, curY, CW, 46);
      ctx.fillStyle = '#64748b';
      ctx.font = '16px "Noto Sans Myanmar", sans-serif';
      ctx.fillText('ခရီးသည်စာရင်း မရှိသေးပါ။', M + 16, curY + 29);
    } else {
      seatRows.forEach((r, idx) => {
        if (curY + tblRowH > H - M - 36) {
          ({ ctx } = createNewPage());
          curY = drawTableHeader(ctx, M);
        }

        ctx.fillStyle = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        ctx.fillRect(M, curY, CW, tblRowH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(M, curY, CW, tblRowH);

        const rowVals = [
          r.seatNo,
          r.ticketNo,
          r.name,
          r.nrc,
          r.gender,
          r.phone,
          r.boardingPoint,
          r.paymentStatus === 'paid' ? 'Paid' : 'Pending',
          r.remark || '-'
        ];

        let x = M;
        rowVals.forEach((val, cIdx) => {
          ctx.strokeStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(x, curY);
          ctx.lineTo(x, curY + tblRowH);
          ctx.stroke();

          if (cIdx === 0) {
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 15px sans-serif';
          } else if (cIdx === 1) {
            ctx.fillStyle = '#c2410c';
            ctx.font = 'bold 14px monospace';
          } else if (cIdx === 7) {
            ctx.fillStyle = val === 'Paid' ? '#15803d' : '#b45309';
            ctx.font = 'bold 14px sans-serif';
          } else {
            ctx.fillStyle = '#1e293b';
            ctx.font = '14px "Noto Sans Myanmar", sans-serif';
          }

          ctx.fillText(fitCanvasText(ctx, val, cols[cIdx].w - 14), x + 8, curY + 25);
          x += cols[cIdx].w;
        });

        curY += tblRowH;
      });
    }

    // Build Multi-page A4 PDF
    const pdf = new JsPDFClass({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const nowLabel = new Date().toLocaleString('en-GB');

    pages.forEach((pObj, pIdx) => {
      pObj.ctx.fillStyle = '#64748b';
      pObj.ctx.font = '14px sans-serif';
      pObj.ctx.fillText(`Printed: ${nowLabel}`, M, H - 22);
      pObj.ctx.textAlign = 'right';
      pObj.ctx.fillText(`Page ${pIdx + 1} of ${pages.length}`, W - M, H - 22);
      pObj.ctx.textAlign = 'left';

      if (pIdx > 0) pdf.addPage();
      const imgData = pObj.canvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
    });

    pdf.save(`Manifest-${trip.tripCode}-${trip.travelDate}.pdf`);
  } catch (err) {
    const msg = (err && err.message) ? err.message : 'PDF ထုတ်၍ မရပါ။';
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

  const { seatRows } = getManifestDataForTrip(trip);
  const rows = [["Seat No", "Seat Type", "Ticket No", "Booking No", "Passenger Name", "NRC", "Gender", "Phone", "Boarding Point", "Payment", "Remark"]];

  seatRows.forEach(r => {
    rows.push([
      r.seatNo, r.isAisle ? 'Aisle Seat' : 'Standard', r.ticketNo, r.bookingId,
      `"${(r.name || '').replace(/"/g, '""')}"`,
      `"${(r.nrc || '').replace(/"/g, '""')}"`,
      r.gender, r.phone,
      `"${(r.boardingPoint || '').replace(/"/g, '""')}"`,
      r.paymentStatus,
      `"${(r.remark || '').replace(/"/g, '""')}"`
    ]);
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
// 2. WALK-IN BOOKING (COUNTER DIRECT SEAT RESERVATION)
// =========================================================================
let walkInSelectedSeats = [];
let walkInSeatMetaMap = {};

function generateWalkInCode(prefix = 'UB', length = 5) {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let res = prefix;
  for (let i = 0; i < length; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
}

function openWalkInBookingModal() {
  const activeTripsList = trips.filter(t => (t.status || 'active') === 'active');
  if (activeTripsList.length === 0) {
    alert('လက်ရှိ ပြေးဆွဲဆဲ ခရီးစဉ် (Active Trip) မရှိသေးပါ။ Setup တွင် ခရီးစဉ် အရင်ထည့်သွင်းပေးပါ။');
    return;
  }

  walkInSelectedSeats = [];
  document.getElementById('walkInBookingForm').reset();
  document.getElementById('wiPaymentStatus').value = 'paid';
  document.getElementById('wiPaymentMethod').value = 'Cash (Counter)';

  const sel = document.getElementById('wiTripSelect');
  sel.innerHTML = activeTripsList.map(t =>
    `<option value="${escapeHtml(t.id)}">${escapeHtml(t.tripCode)} — ${escapeHtml(t.origin)} → ${escapeHtml(t.destination)} (${escapeHtml(t.travelDate)} ${escapeHtml(t.departureTime)})</option>`
  ).join('');

  onWalkInTripChange();
  new bootstrap.Modal(document.getElementById('walkInBookingModal')).show();
}

function onWalkInTripChange() {
  walkInSelectedSeats = [];
  const tripId = document.getElementById('wiTripSelect').value;
  const trip = tripsMap[tripId];
  if (!trip) return;

  const bpSel = document.getElementById('wiBoardingPoint');
  const points = (trip.boardingPoints && trip.boardingPoints.length > 0)
    ? trip.boardingPoints
    : [`${trip.origin} ပင်မကားဂိတ်`];
  bpSel.innerHTML = points.map(pt => `<option value="${escapeHtml(pt)}">${escapeHtml(pt)}</option>`).join('');

  renderWalkInSeatMap(trip);
  renderWalkInPassengerInputs();
}

function renderWalkInSeatMap(trip) {
  const box = document.getElementById('wiSeatGridContainer');
  const layout = getBusLayoutRowsStructure(trip);
  const seatsState = trip.seats || {};
  const stdPrice = Number(trip.price || 0);
  const aislePrice = (trip.hasAisleSeats && trip.aislePrice && Number(trip.aislePrice) > 0)
    ? Number(trip.aislePrice)
    : stdPrice;

  walkInSeatMetaMap = {};

  const colWidths = [];
  for (let c = 1; c <= layout.totalCols; c++) colWidths.push(c === layout.aisleCol ? '0.78fr' : '1fr');
  const gridTemplate = colWidths.join(' ');

  let html = `
    <div class="d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom small fw-bold">
      ${layout.steering === 'LHD'
        ? `<span class="badge bg-dark">ဘယ်မောင်း</span>${layout.hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့ပေါက်</span>` : `<span></span>`}`
        : `${layout.hasFrontDoor ? `<span class="badge bg-info text-dark">အရှေ့ပေါက်</span>` : `<span></span>`}<span class="badge bg-dark">ညာမောင်း</span>`
      }
    </div>
  `;

  layout.rows.forEach(rowCells => {
    html += `<div style="display:grid;grid-template-columns:${gridTemplate};gap:5px;margin-bottom:6px;align-items:center;">`;
    rowCells.forEach(cell => {
      if (cell.type === 'seat') {
        const sNo = cell.seatNo;
        const sInfo = seatsState[sNo] || { status: 'available' };
        const st = sInfo.status || 'available';
        const isSel = walkInSelectedSeats.includes(sNo);
        walkInSeatMetaMap[sNo] = { isAisle: cell.isAisle, price: cell.isAisle ? aislePrice : stdPrice };

        const gTag = (st !== 'available' && sInfo.gender)
          ? `<span style="font-size:0.56rem;">${sInfo.gender === 'M' ? 'ကျား' : sInfo.gender === 'F' ? 'မ' : 'သံဃာ'}</span>`
          : '';

        html += `
          <div class="wi-seat-btn ${cell.isAisle ? 'aisle-seat' : ''} ${st} ${isSel ? 'selected' : ''}"
            ${st === 'available' ? `onclick="toggleWalkInSeat('${escapeHtml(sNo)}')"` : ''}>
            <span>${escapeHtml(sNo)}</span>${gTag}
          </div>
        `;
      } else if (cell.type === 'aisle') {
        html += `<div class="text-center text-muted" style="font-size:0.62rem;">${escapeHtml(cell.label)}</div>`;
      } else if (cell.type === 'door' || cell.type === 'stairs') {
        html += `<div class="preview-door">${escapeHtml(cell.label)}</div>`;
      } else if (cell.type === 'wc') {
        html += `<div class="preview-door" style="border-color:#64748b;color:#334155;">WC</div>`;
      } else {
        html += `<div></div>`;
      }
    });
    html += `</div>`;
  });

  box.innerHTML = html;
}

function toggleWalkInSeat(seatNo) {
  const idx = walkInSelectedSeats.indexOf(seatNo);
  if (idx > -1) {
    walkInSelectedSeats.splice(idx, 1);
  } else {
    walkInSelectedSeats.push(seatNo);
  }
  const trip = tripsMap[document.getElementById('wiTripSelect').value];
  if (trip) renderWalkInSeatMap(trip);
  renderWalkInPassengerInputs();
}

function renderWalkInPassengerInputs() {
  const lbl = document.getElementById('wiSelectedSeatsLabel');
  const container = document.getElementById('wiPerSeatContainer');

  if (walkInSelectedSeats.length === 0) {
    lbl.textContent = 'မရွေးရသေးပါ';
    document.getElementById('wiTotalAmountLabel').textContent = '0 MMK';
    container.innerHTML = `<div class="text-muted small border rounded p-3 text-center bg-light">ဘယ်ဘက်ကားပုံမှ ခုံအလွတ်များကို နှိပ်၍ ရွေးချယ်ပါ။</div>`;
    return;
  }

  lbl.textContent = walkInSelectedSeats.join(', ');
  container.innerHTML = walkInSelectedSeats.map(sNo => {
    const meta = walkInSeatMetaMap[sNo] || { isAisle: false, price: 0 };
    return `
      <div class="row g-2 align-items-center bg-light p-2 rounded border">
        <div class="col-3 col-md-2 text-center">
          <span class="badge bg-dark w-100 py-1">ခုံ ${escapeHtml(sNo)}</span>
          ${meta.isAisle ? '<div class="text-danger fw-bold" style="font-size:0.62rem;">အလယ်ခုံ</div>' : ''}
        </div>
        <div class="col-4 col-md-2">
          <select class="form-select form-select-sm wi-seat-gender" data-seat="${escapeHtml(sNo)}">
            <option value="M">ကျား</option>
            <option value="F">မ</option>
            <option value="Monk">သံဃာ</option>
          </select>
        </div>
        <div class="col-5 col-md-3">
          <input type="text" class="form-control form-control-sm wi-seat-name" data-seat="${escapeHtml(sNo)}" placeholder="အမည် (Optional)">
        </div>
        <div class="col-6 col-md-3">
          <input type="text" class="form-control form-control-sm wi-seat-nrc" data-seat="${escapeHtml(sNo)}" placeholder="NRC (Optional)">
        </div>
        <div class="col-6 col-md-2">
          <input type="number" class="form-control form-control-sm fw-bold text-end wi-seat-price" data-seat="${escapeHtml(sNo)}" value="${Number(meta.price)}" oninput="recalcWalkInTotal()">
        </div>
      </div>
    `;
  }).join('');

  recalcWalkInTotal();
}

function recalcWalkInTotal() {
  let sum = 0;
  document.querySelectorAll('.wi-seat-price').forEach(inp => {
    sum += Number(inp.value || 0);
  });
  document.getElementById('wiTotalAmountLabel').textContent = formatMMK(sum);
}

async function submitWalkInBooking(e) {
  e.preventDefault();
  const tripId = document.getElementById('wiTripSelect').value;
  const trip = tripsMap[tripId];
  if (!trip || walkInSelectedSeats.length === 0) {
    alert('ကျေးဇူးပြု၍ ခရီးစဉ်နှင့် ထိုင်ခုံ အနည်းဆုံး (၁) ခုံ ရွေးချယ်ပါ။');
    return;
  }

  const contactName = document.getElementById('wiCustName').value.trim();
  const contactPhone = normalizeDigits(document.getElementById('wiCustPhone').value.trim());
  const contactNrc = document.getElementById('wiCustNrc').value.trim() || '-';
  const boardingPoint = document.getElementById('wiBoardingPoint').value;
  const paymentStatus = document.getElementById('wiPaymentStatus').value;
  const paymentMethod = document.getElementById('wiPaymentMethod').value;
  const remark = document.getElementById('wiRemark').value.trim();

  const btn = document.getElementById('btnSubmitWalkIn');
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> သိမ်းဆည်းနေသည်...`;

  const bookingCode = generateWalkInCode('UB', 5);
  const shortBatch = bookingCode.slice(2, 6);
  let totalAmount = 0;

  const passengers = walkInSelectedSeats.map(sNo => {
    const gEl = document.querySelector(`.wi-seat-gender[data-seat="${CSS.escape(sNo)}"]`);
    const nEl = document.querySelector(`.wi-seat-name[data-seat="${CSS.escape(sNo)}"]`);
    const nrcEl = document.querySelector(`.wi-seat-nrc[data-seat="${CSS.escape(sNo)}"]`);
    const pEl = document.querySelector(`.wi-seat-price[data-seat="${CSS.escape(sNo)}"]`);
    const cleanSeat = String(sNo).replace(/[^A-Za-z0-9]/g, '');
    const meta = walkInSeatMetaMap[sNo] || { isAisle: false, price: Number(trip.price || 0) };
    const fare = Number(pEl ? pEl.value : meta.price);
    totalAmount += fare;

    return {
      seatNo: sNo,
      isAisle: Boolean(meta.isAisle),
      seatPrice: fare,
      gender: gEl ? gEl.value : 'M',
      name: (nEl && nEl.value.trim()) ? nEl.value.trim() : contactName,
      nrc: (nrcEl && nrcEl.value.trim()) ? nrcEl.value.trim() : contactNrc,
      ticketNo: `UT${shortBatch}${cleanSeat}`,
      boarded: false,
      boardedAt: null
    };
  });

  const tripRef = db.collection('trips').doc(tripId);
  const bookingRef = db.collection('bookings').doc(bookingCode);

  try {
    await db.runTransaction(async (tx) => {
      const tDoc = await tx.get(tripRef);
      if (!tDoc.exists) throw new Error('ခရီးစဉ် မရှိတော့ပါ။');

      const currentSeats = { ...(tDoc.data().seats || {}) };
      for (const p of passengers) {
        if (currentSeats[p.seatNo] && currentSeats[p.seatNo].status !== 'available') {
          throw new Error(`ခုံနံပါတ် (${p.seatNo}) ကို အခြားသူ ရွေးချယ်သွားပါပြီ။`);
        }
        currentSeats[p.seatNo] = {
          status: paymentStatus === 'paid' ? 'paid' : 'booked',
          gender: p.gender,
          bookingId: bookingCode,
          ticketNo: p.ticketNo,
          boarded: false
        };
      }

      tx.update(tripRef, { seats: currentSeats });
      tx.set(bookingRef, {
        bookingId: bookingCode,
        tripId,
        tripCode: trip.tripCode,
        origin: trip.origin,
        destination: trip.destination,
        travelDate: trip.travelDate,
        departureTime: trip.departureTime,
        arrivalTime: trip.arrivalTime,
        boardingPoint,
        paymentMethod,
        paymentSlip: null,
        contactName,
        contactPhone,
        contactNrc,
        paymentStatus,
        remark: remark ? `[Walk-in] ${remark}` : '[Walk-in Counter]',
        totalAmount,
        createdAt: new Date().toISOString(),
        isNotified: true,
        passengers
      });
    });

    seenBookingIds.add(bookingCode);
    walkInSelectedSeats = [];
    const wiModal = bootstrap.Modal.getInstance(document.getElementById('walkInBookingModal'));
    if (wiModal) wiModal.hide();

    alert(`Walk-in ဘိုကင် အောင်မြင်ပါသည်!\nBooking No: ${bookingCode}`);
    if (paymentStatus === 'paid') {
      setTimeout(() => openBookingModal(bookingCode), 350);
    }
  } catch (err) {
    alert(err.message || 'Walk-in ဘိုကင်တင်ရာတွင် အမှားရှိနေပါသည်။');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-check-circle me-1"></i> Walk-in ဘိုကင် အတည်ပြုမည်`;
  }
}

// =========================================================================
// 3. BUS TYPE SETUP, LIVE PREVIEW & TRIP SCHEDULES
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
// 4. BOARDING QR SCANNER & MANUAL TICKET VERIFICATION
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
