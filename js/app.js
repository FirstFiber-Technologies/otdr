/*
 * SOR Reader — UI logic
 * MIT License — FirstFiber Technologies
 */
(function () {
  'use strict';

  var state = { trace: null, fileName: '' };

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function fmt(v, digits) {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'number') {
      if (!isFinite(v)) return '—';
      return v.toFixed(digits === undefined ? 3 : digits);
    }
    return String(v);
  }

  function showError(msg) {
    var box = $('error');
    box.textContent = msg;
    box.hidden = false;
    $('results').hidden = true;
  }

  function clearError() {
    $('error').hidden = true;
  }

  function handleFile(file) {
    if (!file) return;
    clearError();
    state.fileName = file.name;
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var trace = window.SORReader.parse(e.target.result);
        state.trace = trace;
        render(trace);
      } catch (err) {
        showError('Could not parse this file: ' + err.message);
      }
    };
    reader.onerror = function () { showError('Could not read the file.'); };
    reader.readAsArrayBuffer(file);
  }

  function render(trace) {
    $('results').hidden = false;
    $('emptyState').hidden = true;
    $('fileName').textContent = state.fileName;
    $('fileMeta').textContent =
      'SR-4731 v' + trace.version.toFixed(2) + ' · ' +
      (trace.format === 2 ? 'v2 format' : 'v1 format') + ' · ' +
      trace.blocks.length + ' blocks';

    renderSummary(trace);
    renderParams(trace);
    renderEvents(trace);
    drawChart(trace);
    $('exportBtn').disabled = false;
    $('exportJsonBtn').disabled = false;
  }

  function card(label, value, sub) {
    var d = el('div', 'card');
    d.appendChild(el('div', 'card-label', label));
    d.appendChild(el('div', 'card-value', value));
    if (sub) d.appendChild(el('div', 'card-sub', sub));
    return d;
  }

  function renderSummary(trace) {
    var f = trace.fxdParams;
    var s = (trace.keyEvents && trace.keyEvents.summary) || {};
    var g = trace.genParams || {};
    var wrap = $('summary');
    wrap.innerHTML = '';

    wrap.appendChild(card('Wavelength', f.wavelength, 'pulse ' + f.pulseWidth));
    wrap.appendChild(card('Range', fmt(f.rangeKm, 2) + ' km', fmt(f.numDataPoints, 0) + ' points'));
    wrap.appendChild(card('IOR', fmt(f.ior, 5), 'resolution ' + fmt(f.resolutionM, 3) + ' m'));
    if (s.totalLoss !== undefined) {
      wrap.appendChild(card('Total loss', fmt(s.totalLoss, 3) + ' dB',
        'ORL ' + fmt(s.orl, 2) + ' dB'));
    }
    if (trace.keyEvents) {
      wrap.appendChild(card('Events', String(trace.keyEvents.count),
        s.lossFinish !== undefined ? 'end ' + fmt(s.lossFinish, 2) + ' km' : ''));
    }
    if (g.cableId) wrap.appendChild(card('Cable ID', g.cableId, g.fiberId || ''));
  }

  function renderParams(trace) {
    var wrap = $('params');
    wrap.innerHTML = '';
    var sections = [
      ['Trace parameters (FxdParams)', trace.fxdParams],
      ['General parameters (GenParams)', trace.genParams],
      ['Supplier parameters (SupParams)', trace.supParams]
    ];
    sections.forEach(function (pair) {
      var title = pair[0], data = pair[1];
      if (!data) return;
      var sec = el('div', 'param-section');
      sec.appendChild(el('h3', null, title));
      var table = el('table', 'param-table');
      Object.keys(data).forEach(function (key) {
        if (key === 'dxKm') return;
        var val = data[key];
        if (val === '' || val === null || val === undefined) return;
        var tr = el('tr');
        tr.appendChild(el('td', 'pk', key));
        tr.appendChild(el('td', 'pv', typeof val === 'number' ? fmt(val, 5) : String(val)));
        table.appendChild(tr);
      });
      sec.appendChild(table);
      wrap.appendChild(sec);
    });
  }

  function renderEvents(trace) {
    var tbody = $('eventsBody');
    tbody.innerHTML = '';
    if (!trace.keyEvents || !trace.keyEvents.events.length) {
      $('eventsSection').hidden = true;
      return;
    }
    $('eventsSection').hidden = false;
    trace.keyEvents.events.forEach(function (ev) {
      var tr = el('tr');
      tr.appendChild(el('td', null, String(ev.index)));
      tr.appendChild(el('td', null, fmt(ev.distance, 3) + ' km'));
      tr.appendChild(el('td', null, fmt(ev.spliceLoss, 3)));
      tr.appendChild(el('td', null, fmt(ev.reflectance, 2)));
      tr.appendChild(el('td', null, fmt(ev.slope, 3)));
      tr.appendChild(el('td', null, ev.type || ev.typeCode || ''));
      tr.appendChild(el('td', null, ev.comments || ''));
      tbody.appendChild(tr);
    });
  }

  function drawChart(trace) {
    var canvas = $('chart');
    var d = trace.dataPts;
    if (!d || !d.count) { $('chartSection').hidden = true; return; }
    $('chartSection').hidden = false;

    var dpr = window.devicePixelRatio || 1;
    var cssW = canvas.clientWidth || 900;
    var cssH = 360;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var pad = { l: 56, r: 16, t: 16, b: 34 };
    var w = cssW - pad.l - pad.r;
    var h = cssH - pad.t - pad.b;

    var xmax = d.x[d.count - 1] || 1;
    var ymin = Infinity, ymax = -Infinity;
    for (var i = 0; i < d.count; i++) {
      var y = d.y[i];
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
    if (!isFinite(ymin) || !isFinite(ymax) || ymax === ymin) { ymin -= 1; ymax += 1; }

    function X(x) { return pad.l + (x / xmax) * w; }
    function Y(y) { return pad.t + (1 - (y - ymin) / (ymax - ymin)) * h; }

    // grid
    ctx.strokeStyle = '#e5e7eb';
    ctx.fillStyle = '#6b7280';
    ctx.font = '11px system-ui, sans-serif';
    ctx.lineWidth = 1;
    var yTicks = 6;
    for (var t = 0; t <= yTicks; t++) {
      var yv = ymin + (ymax - ymin) * (t / yTicks);
      var py = Y(yv);
      ctx.beginPath();
      ctx.moveTo(pad.l, py);
      ctx.lineTo(pad.l + w, py);
      ctx.stroke();
      ctx.fillText(yv.toFixed(2) + ' dB', 4, py + 4);
    }
    var xTicks = 6;
    for (var x = 0; x <= xTicks; x++) {
      var xv = xmax * (x / xTicks);
      var px = X(xv);
      ctx.beginPath();
      ctx.moveTo(px, pad.t);
      ctx.lineTo(px, pad.t + h);
      ctx.stroke();
      ctx.fillText(xv.toFixed(2) + ' km', px - 20, cssH - 12);
    }

    // trace (downsampled)
    ctx.strokeStyle = '#1f3864';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    var step = Math.max(1, Math.floor(d.count / w));
    var started = false;
    for (var j = 0; j < d.count; j += step) {
      var cx = X(d.x[j]);
      var cy = Y(d.y[j]);
      if (!started) { ctx.moveTo(cx, cy); started = true; }
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    // events
    if (trace.keyEvents) {
      ctx.strokeStyle = '#e07a1f';
      ctx.fillStyle = '#e07a1f';
      trace.keyEvents.events.forEach(function (ev) {
        if (!isFinite(ev.distance) || ev.distance > xmax) return;
        var ex = X(ev.distance);
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(ex, pad.t);
        ctx.lineTo(ex, pad.t + h);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }
  }

  function download(name, content, type) {
    var blob = new Blob([content], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }

  function exportCsv() {
    var trace = state.trace;
    if (!trace || !trace.keyEvents) return;
    var lines = ['index,distance_km,splice_loss_db,reflectance_db,slope_db_per_km,type,comments'];
    trace.keyEvents.events.forEach(function (ev) {
      lines.push([
        ev.index, fmt(ev.distance, 3), fmt(ev.spliceLoss, 3), fmt(ev.reflectance, 2),
        fmt(ev.slope, 3), '"' + (ev.type || '').replace(/"/g, '""') + '"',
        '"' + (ev.comments || '').replace(/"/g, '""') + '"'
      ].join(','));
    });
    download((state.fileName || 'trace').replace(/\.sor$/i, '') + '-events.csv',
      lines.join('\n'), 'text/csv');
  }

  function exportJson() {
    var trace = state.trace;
    if (!trace) return;
    download((state.fileName || 'trace').replace(/\.sor$/i, '') + '.json',
      JSON.stringify(trace, null, 2), 'application/json');
  }

  function init() {
    var drop = $('drop');
    var input = $('fileInput');

    ['dragenter', 'dragover'].forEach(function (evt) {
      drop.addEventListener(evt, function (e) {
        e.preventDefault();
        drop.classList.add('dragging');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      drop.addEventListener(evt, function (e) {
        e.preventDefault();
        drop.classList.remove('dragging');
      });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });
    drop.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) handleFile(input.files[0]);
    });

    $('exportBtn').addEventListener('click', exportCsv);
    $('exportJsonBtn').addEventListener('click', exportJson);
    window.addEventListener('resize', function () {
      if (state.trace) drawChart(state.trace);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
