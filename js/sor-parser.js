/*
 * SOR Reader — OTDR trace (.sor) parser
 * Telcordia SR-4731 (Bellcore) v1 & v2
 *
 * Runs entirely in the browser. No data is uploaded anywhere.
 * MIT License — FirstFiber Technologies
 */
(function (global) {
  'use strict';

  var SOL = 0.299792458; // km per microsecond

  function Reader(dv, pos) {
    this.dv = dv;
    this.pos = pos || 0;
  }
  Reader.prototype.remaining = function () {
    return this.dv.byteLength - this.pos;
  };
  Reader.prototype.u8 = function () {
    var v = this.dv.getUint8(this.pos);
    this.pos += 1;
    return v;
  };
  Reader.prototype.u16 = function () {
    var v = this.dv.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  };
  Reader.prototype.i16 = function () {
    var v = this.dv.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  };
  Reader.prototype.u32 = function () {
    var v = this.dv.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  };
  Reader.prototype.i32 = function () {
    var v = this.dv.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  };
  Reader.prototype.str = function () {
    var out = '';
    while (this.pos < this.dv.byteLength) {
      var b = this.dv.getUint8(this.pos++);
      if (b === 0) break;
      out += String.fromCharCode(b);
    }
    return out;
  };
  Reader.prototype.chars = function (n) {
    var out = '';
    for (var i = 0; i < n && this.pos < this.dv.byteLength; i++) {
      out += String.fromCharCode(this.dv.getUint8(this.pos++));
    }
    return out;
  };
  Reader.prototype.skip = function (n) {
    this.pos += n;
  };

  function fmtDate(unix) {
    if (!unix || unix < 315532800) return ''; // before 1980 => not set
    var d = new Date(unix * 1000);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  }

  // SR-4731 stores wavelength in 0.1 nm units; some legacy v1 exporters store plain nm.
  function wavelengthNm(raw) {
    var nm = raw * 0.1;
    if (nm < 300 && raw >= 300) nm = raw; // e.g. 1310 stored as nm
    return nm.toFixed(1) + ' nm';
  }

  function fiberTypeName(val) {
    var map = {
      651: 'G.651 (50um multimode)',
      652: 'G.652 (standard SMF)',
      653: 'G.653 (dispersion-shifted)',
      654: 'G.654 (1550nm loss-minimized)',
      655: 'G.655 (NZDSF)',
      656: 'G.656 (wideband)',
      657: 'G.657 (bend-insensitive)'
    };
    return map[val] || (val ? String(val) + ' (unknown)' : '');
  }

  function parseGenParams(r, format) {
    var out = {};
    out.language = r.chars(2);
    if (format === 1) {
      out.cableId = r.str();
      out.fiberId = r.str();
      out.wavelength = wavelengthNm(r.u16());
      out.locationA = r.str();
      out.locationB = r.str();
      out.cableCode = r.str();
      out.buildCondition = r.chars(2);
      out.userOffset = r.i32();
      out.operator = r.str();
      out.comments = r.str();
    } else {
      out.cableId = r.str();
      out.fiberId = r.str();
      out.fiberType = fiberTypeName(r.u16());
      out.wavelength = wavelengthNm(r.u16());
      out.locationA = r.str();
      out.locationB = r.str();
      out.cableCode = r.str();
      out.buildCondition = r.chars(2);
      out.userOffset = r.i32();
      out.userOffsetDistance = r.i32();
      out.operator = r.str();
      out.comments = r.str();
    }
    return out;
  }

  function parseSupParams(r) {
    return {
      supplier: r.str(),
      otdr: r.str(),
      otdrSerial: r.str(),
      module: r.str(),
      moduleSerial: r.str(),
      software: r.str(),
      other: r.str()
    };
  }

  function parseFxdParams(r, format) {
    var out = {};
    out.dateTime = fmtDate(r.u32());
    out.units = r.chars(2).replace(/\0/g, '').trim();
    out.wavelength = wavelengthNm(r.u16());
    out.acquisitionOffset = r.i32();
    if (format === 2) out.acquisitionOffsetDistance = r.i32();
    out.numPulseWidths = r.u16();
    out.pulseWidth = r.u16() + ' ns';
    out.sampleSpacingUsec = r.u32() * 1e-8;
    out.numDataPoints = r.u32();
    out.ior = r.u32() * 1e-5;
    out.backscatter = (r.u16() * -0.1).toFixed(2) + ' dB';
    out.numAverages = r.u32();
    if (format === 2) out.averagingTime = (r.u16() * 0.1).toFixed(1) + ' s';
    out.rangeRaw = r.u32() * 2e-5;
    if (format === 2) out.acquisitionRangeDistance = r.i32();
    out.frontPanelOffset = r.i32();
    out.noiseFloorLevel = r.u16();
    out.noiseFloorScaling = r.i16();
    out.powerOffsetFirstPoint = r.u16();
    out.lossThreshold = (r.u16() * 0.001).toFixed(3) + ' dB';
    out.reflectionThreshold = (r.u16() * -0.001).toFixed(3) + ' dB';
    out.eotThreshold = (r.u16() * 0.001).toFixed(3) + ' dB';
    if (format === 2) {
      out.traceType = r.chars(2).replace(/\0/g, '').trim();
      out.x1 = r.i32();
      out.y1 = r.i32();
      out.x2 = r.i32();
      out.y2 = r.i32();
    }
    // derived
    var ior = out.ior || 1.468;
    out.dxKm = out.sampleSpacingUsec * SOL / ior;
    out.rangeKm = out.dxKm * out.numDataPoints;
    out.resolutionM = out.dxKm * 1000;
    return out;
  }

  function parseKeyEvents(r, format, ior) {
    var factor = 1e-4 * SOL / (ior || 1.468);
    var nev = r.u16();
    var events = [];
    for (var i = 0; i < nev; i++) {
      var ev = {};
      ev.index = r.u16();
      ev.distance = r.u32() * factor;
      ev.slope = r.i16() * 0.001;
      ev.spliceLoss = r.i16() * 0.001;
      ev.reflectance = r.i32() * 0.001;
      ev.typeCode = r.chars(8).replace(/\0/g, '').trim();
      ev.type = describeEventType(ev.typeCode);
      if (format === 2) {
        ev.endPrev = r.u32() * factor;
        ev.startCurr = r.u32() * factor;
        ev.endCurr = r.u32() * factor;
        ev.startNext = r.u32() * factor;
        ev.peak = r.u32() * factor;
      }
      ev.comments = r.str();
      events.push(ev);
    }
    var summary = {};
    if (r.remaining() >= 22) {
      summary.totalLoss = r.i32() * 0.001;
      summary.lossStart = r.i32() * factor;
      summary.lossFinish = r.u32() * factor;
      summary.orl = r.u16() * 0.001;
      summary.orlStart = r.i32() * factor;
      summary.orlFinish = r.u32() * factor;
    }
    return { events: events, summary: summary, count: nev };
  }

  function describeEventType(code) {
    if (!code) return '';
    // codes look like "1A9999LS", "0A9999LS", "2A9999LS" ...
    var subtype = code.charAt(0);
    var manual = code.charAt(1);
    var map = {
      '1': 'reflection',
      '0': 'loss/drop/gain',
      '2': 'multiple',
      '3': 'end of fiber'
    };
    var label = map[subtype] || 'event';
    if (manual === 'A') label += ' (auto)';
    else if (manual === 'M') label += ' (manual)';
    return label + ' [' + code + ']';
  }

  function parseDataPts(r, dxKm, model) {
    var N = r.u32();
    var numTraces = r.i16();
    var N2 = r.u32();
    var scalingRaw = r.u16();
    var scaling = scalingRaw / 1000;
    var xscaling = model === 'OFL250' ? 0.1 : 1;

    var samples = new Uint16Array(N);
    var ymax = 0;
    for (var i = 0; i < N; i++) {
      var v = r.u16();
      samples[i] = v;
      if (v > ymax) ymax = v;
    }
    var fs = 0.001 * scaling;
    var xs = new Float64Array(N);
    var ys = new Float64Array(N);
    for (var j = 0; j < N; j++) {
      xs[j] = dxKm * j * xscaling;
      ys[j] = (ymax - samples[j]) * fs;
    }
    return { count: N, numTraces: numTraces, N2: N2, scaling: scaling, x: xs, y: ys };
  }

  function parseSOR(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    if (dv.byteLength < 12) throw new Error('File too small to be a .sor trace');

    var format = 1;
    if (dv.getUint8(0) === 0x4d && dv.getUint8(1) === 0x61 &&
        dv.getUint8(2) === 0x70 && dv.getUint8(3) === 0x00) {
      format = 2;
    }

    var r = new Reader(dv, format === 2 ? 4 : 0);
    var version = r.u16() / 100;
    var mapBytes = r.u32();
    var nblocks = r.u16() - 1;
    if (nblocks < 0 || nblocks > 200) throw new Error('Invalid block count');

    var blocks = [];
    for (var i = 0; i < nblocks; i++) {
      blocks.push({ name: r.str(), version: r.u16() / 100, size: r.u32(), pos: 0 });
    }
    var pos = mapBytes;
    for (var k = 0; k < blocks.length; k++) {
      blocks[k].pos = pos;
      pos += blocks[k].size;
    }

    var result = {
      format: format,
      version: version,
      blocks: blocks.map(function (b) {
        return { name: b.name, version: b.version, size: b.size };
      }),
      genParams: null,
      supParams: null,
      fxdParams: null,
      keyEvents: null,
      dataPts: null,
      warnings: []
    };

    var model = '';
    for (var m = 0; m < blocks.length; m++) {
      var b = blocks[m];
      if (!b.name) continue;
      var br = new Reader(dv, b.pos);
      if (format === 2) br.str(); // skip block name prefix
      try {
        if (b.name === 'GenParams') result.genParams = parseGenParams(br, format);
        else if (b.name === 'SupParams') {
          result.supParams = parseSupParams(br);
          model = (result.supParams.otdr || '').trim();
        }
      } catch (e) {
        result.warnings.push('Could not parse ' + b.name + ' block');
      }
    }

    for (var n = 0; n < blocks.length; n++) {
      var fb = blocks[n];
      if (fb.name !== 'FxdParams') continue;
      var fr = new Reader(dv, fb.pos);
      if (format === 2) fr.str();
      result.fxdParams = parseFxdParams(fr, format);
    }
    if (!result.fxdParams) throw new Error('No FxdParams block found — not a valid .sor file');

    var ior = result.fxdParams.ior;
    for (var q = 0; q < blocks.length; q++) {
      var kb = blocks[q];
      var kr = new Reader(dv, kb.pos);
      if (format === 2) kr.str();
      if (kb.name === 'KeyEvents') {
        result.keyEvents = parseKeyEvents(kr, format, ior);
      } else if (kb.name === 'DataPts') {
        result.dataPts = parseDataPts(kr, result.fxdParams.dxKm, model);
      }
    }

    return result;
  }

  global.SORReader = { parse: parseSOR };
})(typeof window !== 'undefined' ? window : this);
