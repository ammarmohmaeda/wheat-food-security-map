/* التحليل المكاني — تبويب «تحليل مصر» على مستوى المحافظات، وطبقة التجمّعات المكانية على خريطة العالم.
   كل الإحصاءات بتتحسب في المتصفح. مفيش سيرفر ومفيش طلبات خارج الصفحة. */
(function () {
  'use strict';

  /* ============================ نواة الإحصاء المكاني ============================ */
  function vertexKeys(geom, dp) {
    var out = [], f = Math.pow(10, dp || 4);
    (function walk(c) {
      if (typeof c[0] === 'number') out.push(Math.round(c[0] * f) + ',' + Math.round(c[1] * f));
      else for (var i = 0; i < c.length; i++) walk(c[i]);
    })(geom.coordinates || geom);
    return out;
  }

  function queenNeighbours(units, dp) {
    var byKey = new Map(), nb = {}, i;
    for (i = 0; i < units.length; i++) nb[units[i].code] = [];
    for (i = 0; i < units.length; i++) {
      var ks = vertexKeys(units[i].geometry, dp || 4);
      for (var k = 0; k < ks.length; k++) {
        if (!byKey.has(ks[k])) byKey.set(ks[k], []);
        var arr = byKey.get(ks[k]);
        if (arr[arr.length - 1] !== i) arr.push(i);
      }
    }
    byKey.forEach(function (idxs) {
      if (idxs.length < 2) return;
      for (var a = 0; a < idxs.length; a++) {
        for (var b = a + 1; b < idxs.length; b++) {
          var ca = units[idxs[a]].code, cb = units[idxs[b]].code;
          if (nb[ca].indexOf(cb) < 0) nb[ca].push(cb);
          if (nb[cb].indexOf(ca) < 0) nb[cb].push(ca);
        }
      }
    });
    return nb;
  }

  function kNearest(nb, units, latlng, k) {
    units.forEach(function (u) {
      if (nb[u.code].length) return;
      var p = latlng[u.code];
      if (!p) return;
      var d = units.map(function (v) {
        var q = latlng[v.code];
        if (!q || v.code === u.code) return null;
        return { code: v.code, d: Math.pow(q[0] - p[0], 2) + Math.pow(q[1] - p[1], 2) };
      }).filter(Boolean).sort(function (a, b) { return a.d - b.d; }).slice(0, k);
      d.forEach(function (x) {
        if (nb[u.code].indexOf(x.code) < 0) nb[u.code].push(x.code);
        if (nb[x.code].indexOf(u.code) < 0) nb[x.code].push(u.code);
      });
    });
    return nb;
  }

  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function moran(values, nb, codes, perms, seed) {
    var n = values.length, i, j, mean = 0, idx = {}, W = [], rowSum = [], rs = [];
    for (i = 0; i < n; i++) mean += values[i];
    mean /= n;
    var z = values.map(function (v) { return v - mean; });
    for (i = 0; i < n; i++) idx[codes[i]] = i;
    for (i = 0; i < n; i++) { W.push(new Array(n).fill(0)); rowSum.push(0); }
    for (i = 0; i < n; i++) {
      var list = nb[codes[i]] || [];
      for (var k = 0; k < list.length; k++) {
        j = idx[list[k]];
        if (j === undefined) continue;
        W[i][j] = 1; rowSum[i] += 1;
      }
    }
    for (i = 0; i < n; i++) rs.push(W[i].map(function (w) { return rowSum[i] ? w / rowSum[i] : 0; }));

    function lagOf(vec) {
      var out = new Array(n).fill(0), a, b, s;
      for (a = 0; a < n; a++) { s = 0; for (b = 0; b < n; b++) if (rs[a][b]) s += rs[a][b] * vec[b]; out[a] = s; }
      return out;
    }
    function stat(vec) {
      var lag = lagOf(vec), num = 0, den = 0, a;
      for (a = 0; a < n; a++) { num += vec[a] * lag[a]; den += vec[a] * vec[a]; }
      return den ? num / den : NaN;
    }

    var I = stat(z), rnd = mulberry32(seed || 12345), count = 0, order, ii, jj, kk, pp;
    for (pp = 0; pp < perms; pp++) {
      order = values.slice();
      for (ii = n - 1; ii > 0; ii--) { jj = Math.floor(rnd() * (ii + 1)); kk = order[ii]; order[ii] = order[jj]; order[jj] = kk; }
      var zp = order.map(function (v) { return v - mean; });
      if (Math.abs(stat(zp)) >= Math.abs(I)) count++;
    }
    return { I: I, p: (count + 1) / (perms + 1), n: n, z: z, lag: lagOf(z) };
  }

  function lisa(res, nb, codes, perms, seed) {
    var n = res.z.length, i, j, out = {}, lag = res.lag, rnd = mulberry32(seed || 20241212);
    for (i = 0; i < n; i++) {
      var k2 = (nb[codes[i]] || []).length, obs = res.z[i] * lag[i], others = [], count = 0;
      for (j = 0; j < n; j++) if (j !== i) others.push(j);
      if (k2) {
        for (var p = 0; p < perms; p++) {
          var pool = others.slice(), sum = 0;
          for (var q = 0; q < k2; q++) { var pick = Math.floor(rnd() * pool.length); sum += res.z[pool[pick]]; pool.splice(pick, 1); }
          if (Math.abs(res.z[i] * (sum / k2)) >= Math.abs(obs)) count++;
        }
      }
      var quad = (res.z[i] > 0 && lag[i] > 0) ? 1 : (res.z[i] < 0 && lag[i] > 0) ? 2 : (res.z[i] < 0 && lag[i] < 0) ? 3 : 4;
      out[codes[i]] = { p: (count + 1) / (perms + 1), quad: quad };
    }
    return out;
  }

  /* ============================ تبويب تحليل مصر ============================ */
  var D = window.EG_WHEAT;
  var QUAD = { 1: 'مرتفع-مرتفع', 2: 'منخفض-مرتفع', 3: 'منخفض-منخفض', 4: 'مرتفع-منخفض' };
  var QCOL = { 1: '#1a472a', 2: '#6f9bb5', 3: '#2b5f9e', 4: '#b08420' };
  var IND = {
    yield: { label: 'الإنتاجية (طن/فدان)', dec: 2, min: 1.4 },
    area: { label: 'المساحة (فدان)', dec: 0 },
    prod: { label: 'الإنتاج (طن)', dec: 0 },
    newshare: { label: 'نسبة المساحة على أرض جديدة', dec: 0, pct: true },
    share: { label: 'النصيب من الإنتاج الوطني', dec: 1, pct: true },
    shift: { label: 'تغيّر النصيب منذ 2018/2019', dec: 1, div: true }
  };
  var RAMP = ['#eaf4ee', '#c2ddcc', '#8fbfa3', '#4f8f6a', '#1a472a'];
  var DIV = ['#8c2f39', '#d3a0a0', '#f1f3f4', '#a9c9b6', '#2d5a3f'];
  var NODATA = '#d7dbdf';

  var egMap = null, egLayer = null, egNou = null, egBounds = null;
  var egSatLayer = null, egSatCtrl = null, egSatPane = null, egSatOn = false, egSatFitted = false;

  function $(id) { return document.getElementById(id); }
  function fmtNum(v, dec) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return Number(v).toLocaleString('ar-EG', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function egValues(season, ind) {
    var out = {}, codes = [];
    if (!D) return { values: out, codes: codes };
    D.units.forEach(function (u) {
      var rec = D.seasons[season] && D.seasons[season][u.code];
      if (!rec) return;
      var v = rec[ind];
      if (v === null || v === undefined) return;
      out[u.code] = v; codes.push(u.code);
    });
    return { values: out, codes: codes };
  }
  function egShare(season) {
    var b = egValues(season, 'prod'), tot = 0, out = {};
    b.codes.forEach(function (c) { tot += b.values[c]; });
    b.codes.forEach(function (c) { out[c] = tot ? b.values[c] / tot * 100 : 0; });
    return { values: out, codes: b.codes };
  }
  function egShift(season) {
    var a = egShare('2018/2019'), b = egShare(season), out = {}, codes = [];
    b.codes.forEach(function (c) { if (a.values[c] === undefined) return; out[c] = b.values[c] - a.values[c]; codes.push(c); });
    return { values: out, codes: codes };
  }
  function quantBreaks(vals, k) {
    var s = vals.slice().sort(function (a, b) { return a - b; }), out = [], i;
    for (i = 1; i < k; i++) out.push(s[Math.min(s.length - 1, Math.floor(i * s.length / k))]);
    var uniq = [];
    out.forEach(function (b) { if (!uniq.length || b > uniq[uniq.length - 1]) uniq.push(b); });
    return uniq;
  }

  function egSizeMap() {
    var m = $('eg-bigmap');
    if (!m) return;
    var sb = $('sidebar'), hdr = document.querySelector('.topbar');
    var top = hdr ? Math.round(hdr.getBoundingClientRect().bottom) : 82;
    var vh = window.innerHeight;
    m.style.top = top + 'px';
    m.style.left = '0px';
    if (window.matchMedia('(max-width:768px)').matches) {
      var r = sb ? sb.getBoundingClientRect() : null;
      var covered = (sb && !sb.classList.contains('hidden') && r && r.top > top + 120) ? Math.round(vh - r.top + 6) : 26;
      m.style.right = '0px';
      m.style.bottom = covered + 'px';
    } else {
      m.style.bottom = '30px';
      m.style.right = (sb && sb.classList.contains('hidden') ? 12 : 12 + 344 + 12) + 'px';
    }
  }

  function egRefit() {
    if (!egMap) return;
    egSizeMap();
    egMap.invalidateSize();
    if (egBounds) egMap.fitBounds(egBounds, { padding: [16, 16], maxZoom: 7.5 });
  }

  function egEnsureMap() {
    if (!D) return;
    egSizeMap();
    if (egMap) { egRefit(); return; }
    egMap = L.map('eg-bigmap', { zoomControl: true, attributionControl: false, zoomSnap: 0.25, zoomDelta: 0.5 });
    egMap.setView([26.8, 30.0], 6);
    egLayer = L.layerGroup().addTo(egMap);
    egSatCredit();
    egSatFillSelect();
    if (D.outline) L.geoJSON(D.outline, { style: { color: '#9aa7b1', weight: 1, fill: false, dashArray: '4,3' } }).addTo(egMap);
    egRender();
    setTimeout(egRefit, 150);
  }

  function egLegend(items) {
    var ul = $('eg-legend');
    if (!ul) return;
    ul.innerHTML = '';
    items.forEach(function (it) {
      var li = document.createElement('li');
      var sw = document.createElement('i');
      sw.style.background = it.c;
      li.appendChild(sw);
      li.appendChild(document.createTextNode(it.t));
      ul.appendChild(li);
    });
  }

  function egRender() {
    if (!egMap || !D) return;
    var season = $('eg-season').value, ind = $('eg-ind').value;
    egLayer.clearLayers();
    if (egNou) { egMap.removeLayer(egNou); egNou = null; }
    $('eg-ind-name').textContent = IND[ind].label;
    $('eg-season-name').textContent = 'موسم ' + season;

    var data = ind === 'share' ? egShare(season) : ind === 'shift' ? egShift(season) : egValues(season, ind);
    var warn = $('eg-warn');

    if (!data.codes.length) {
      warn.textContent = 'المؤشر ده مش متاح للموسم ده: تفصيل الأراضي القديمة/الجديدة بيبدأ من 2018/2019.';
      ['eg-I', 'eg-p', 'eg-n', 'eg-nb'].forEach(function (id) { $(id).textContent = '—'; });
      $('eg-clusters').innerHTML = '<div class="eg-empty">مفيش بيانات للمؤشر في الموسم ده.</div>';
      var bb0 = null;
      D.units.forEach(function (u) {
        var l = L.geoJSON(u.geometry, { style: { color: '#fff', weight: 0.8, fillColor: NODATA, fillOpacity: egSatOn ? 0.22 : 1 } })
          .bindTooltip('<b>' + u.name_ar + '</b><br>لا توجد بيانات', { sticky: true }).addTo(egLayer);
        var b = l.getBounds(); bb0 = bb0 ? bb0.extend(b) : b;
      });
      egLegend([{ c: NODATA, t: 'لا توجد بيانات للمؤشر في الموسم ده' }]);
      if (bb0) { egBounds = bb0; egMap.invalidateSize(); egMap.fitBounds(bb0, { padding: [10, 10], maxZoom: 7.5 }); }
      return;
    }

    var units = D.units.filter(function (u) { return data.values[u.code] !== undefined; });
    var codes = units.map(function (u) { return u.code; });
    var vals = codes.map(function (c) { return data.values[c]; });
    var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
    if (vmin === vmax) {
      warn.textContent = 'مفيش تباين بين الوحدات في المؤشر ده للموسم ده، فمعامل موران مش قابل للحساب.';
      ['eg-I', 'eg-p', 'eg-n', 'eg-nb'].forEach(function (id) { $(id).textContent = '—'; });
      $('eg-clusters').innerHTML = '<div class="eg-empty">—</div>';
      egLegend([]);
      return;
    }
    warn.textContent = '';

    var nb = queenNeighbours(units, 4);
    var res = moran(vals, nb, codes, 999, 12345);
    var li = lisa(res, nb, codes, 999, 20241212);
    var showLisa = $('eg-lisa').checked;

    var meanNb = 0;
    codes.forEach(function (c) { meanNb += (nb[c] || []).length; });
    meanNb = meanNb / codes.length;
    $('eg-I').textContent = res.I.toFixed(3);
    $('eg-p').textContent = res.p.toFixed(3);
    $('eg-n').textContent = res.n;
    $('eg-nb').textContent = 'متوسط الجيران ' + meanNb.toFixed(2) + ' • 999 تبديلاً';

    var pal = IND[ind].div ? DIV : RAMP, colourOf, items = [];
    if (IND[ind].div) {
      var mm = Math.max(Math.abs(vmin), Math.abs(vmax));
      colourOf = function (v) { return v < -mm / 2 ? pal[0] : v < 0 ? pal[1] : v < mm / 2 ? pal[3] : pal[4]; };
      items.push({ c: pal[0], t: 'أقل من ' + fmtNum(-mm / 2, IND[ind].dec) });
      items.push({ c: pal[1], t: fmtNum(-mm / 2, IND[ind].dec) + ' إلى 0' });
      items.push({ c: pal[3], t: '0 إلى ' + fmtNum(mm / 2, IND[ind].dec) });
      items.push({ c: pal[4], t: 'أكثر من ' + fmtNum(mm / 2, IND[ind].dec) });
    } else {
      var lo = IND[ind].min !== undefined ? IND[ind].min : vmin;
      var br = quantBreaks(vals.filter(function (v) { return v >= lo; }), 5);
      colourOf = function (v) {
        var i = 0;
        while (i < br.length && v >= br[i]) i++;
        return pal[Math.min(pal.length - 1, i)];
      };
      var edges = [lo].concat(br, [vmax]);
      for (var k = 0; k < pal.length && k < edges.length - 1; k++) {
        items.push({ c: pal[k], t: fmtNum(edges[k], IND[ind].dec) + ' – ' + fmtNum(edges[k + 1], IND[ind].dec) });
      }
    }
    items.push({ c: NODATA, t: 'لا توجد بيانات' });
    egLegend(items);

    var sig = codes.filter(function (c) { return li[c].p <= 0.05; }).sort(function (a, b) { return li[a].p - li[b].p; });
    var box = $('eg-clusters');
    box.innerHTML = '';
    if (!sig.length) {
      box.innerHTML = '<div class="eg-empty">مفيش وحدة داخل تجمّع دال عند p ≤ 0.05 في المؤشر والموسم دول.</div>';
    } else {
      sig.forEach(function (c) {
        var u = D.units.filter(function (x) { return x.code === c; })[0];
        var row = document.createElement('div');
        row.className = 'eg-cluster';
        var nm = document.createElement('span');
        nm.className = 'nm';
        nm.textContent = u.name_ar + ' — ' + fmtNum(data.values[c], IND[ind].dec);
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.style.background = QCOL[li[c].quad];
        tag.textContent = QUAD[li[c].quad] + ' • p=' + li[c].p.toFixed(3);
        row.appendChild(nm); row.appendChild(tag);
        box.appendChild(row);
      });
    }
    $('eg-lisa-note').textContent = showLisa
      ? 'الوحدات الملوّنة بألوان التجمّعات على الخريطة هي اللي الاختبار المحلي حطها داخل تجمّع دال عند p ≤ 0.05، والباقي بألوان المؤشر.'
      : 'التجمّعات المحلية مخفية على الخريطة، والإحصائية العامة محسوبة زي ما هي.';

    var bounds = null;
    units.forEach(function (u) {
      var v = data.values[u.code];
      var significant = showLisa && li[u.code] && li[u.code].p <= 0.05;
      var fill = significant ? QCOL[li[u.code].quad] : colourOf(v);
      var l = L.geoJSON(u.geometry, { style: { color: '#ffffff', weight: 0.8, fillColor: fill, fillOpacity: egSatOn ? 0.22 : 1 } })
        .bindTooltip('<b>' + u.name_ar + '</b><br>' + IND[ind].label + ': ' + fmtNum(v, IND[ind].dec) +
          (significant ? '<br>' + QUAD[li[u.code].quad] + ' (p=' + li[u.code].p.toFixed(3) + ')' : ''), { sticky: true })
        .addTo(egLayer);
      var b = l.getBounds(); bounds = bounds ? bounds.extend(b) : b;
    });

    D.units.forEach(function (u) {
      if (data.values[u.code] !== undefined) return;
      var l = L.geoJSON(u.geometry, { style: { color: '#ffffff', weight: 0.8, fillColor: NODATA, fillOpacity: egSatOn ? 0.22 : 1 } })
        .bindTooltip('<b>' + u.name_ar + '</b><br>لا توجد بيانات', { sticky: true }).addTo(egLayer);
      var b = l.getBounds(); bounds = bounds ? bounds.extend(b) : b;
    });

    var nd = D.noubaria, rec = nd.seasons[season];
    if (rec) {
      egNou = L.circleMarker([nd.lat, nd.lon], { radius: 5, color: '#7a5a10', weight: 1.2, fillColor: '#e9b44c', fillOpacity: 1 })
        .bindTooltip('<b>' + nd.name + '</b><br>' + nd.note + '<br>المساحة: ' + fmtNum(rec.area, 0) + ' فدان<br>الإنتاج: ' + fmtNum(rec.prod, 0) + ' طن', { sticky: true })
        .addTo(egLayer);
    }

    if (bounds) {
      egBounds = bounds;
      egMap.invalidateSize();
      egMap.fitBounds(bounds, { padding: [16, 16], maxZoom: 7.5 });
    }
  }


  /* ============================ طبقة صور Sentinel-2 (صور حقيقية) ============================ */
  var SAT = window.EG_SAT || null;

  function egSatBounds() { return [[SAT.aoi.s, SAT.aoi.w], [SAT.aoi.n, SAT.aoi.e]]; }

  function egSatScene() {
    if (!SAT || !SAT.scenes.length) return null;
    var sel = $('eg-sat-date'), id = sel ? sel.value : '';
    for (var i = 0; i < SAT.scenes.length; i++) { if (SAT.scenes[i].id === id) return SAT.scenes[i]; }
    return SAT.scenes[0];
  }

  function egSatFillSelect() {
    var sel = $('eg-sat-date');
    if (!sel || !SAT || sel.options.length) return;
    SAT.scenes.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.label + ' — ' + s.why;
      sel.appendChild(o);
    });
    sel.value = SAT.scenes[0].id;
  }

  function egSatCredit() {
    if (!egMap || egSatCtrl) return;
    egSatCtrl = L.control({ position: 'bottomleft' });
    egSatCtrl.onAdd = function () {
      var d = L.DomUtil.create('div', 'eg-sat-credit');
      d.id = 'eg-sat-credit';
      d.style.display = 'none';
      return d;
    };
    egSatCtrl.addTo(egMap);
  }

  function egSatHtml(s) {
    var tiles = s.tiles.map(function (t) { return t.tile; });
    var plats = [];
    s.tiles.forEach(function (t) { if (plats.indexOf(t.platform) < 0) plats.push(t.platform); });
    return '<b>Sentinel-2 L2A</b> — تصوير ' + s.date + ' • ' + s.utc + '<br>' +
      'القمر: ' + plats.join(' + ') + '<div class="c3">المسارات: ' + tiles.join(' • ') + '</div>' +
      'أقصى غطاء سحابي ' + s.cloud_max.toFixed(2) + '% • دقة العرض ≈ ' + SAT.mpp + ' م/بكسل' +
      '<div class="c2">' + SAT.credit + '</div>';
  }

  function egSatApply() {
    if (!egMap || !SAT) return;
    var box = $('eg-sat');
    var on = !!(box && box.checked);
    var bar = $('eg-sat-bar'), meta = $('eg-sat-meta'), credit = $('eg-sat-credit');
    if (bar) bar.classList.toggle('hidden', !on);
    if (meta) meta.classList.toggle('hidden', !on);
    if (egSatLayer) { egMap.removeLayer(egSatLayer); egSatLayer = null; }
    egSatOn = on;
    if (!on) { if (credit) credit.style.display = 'none'; return; }
    var s = egSatScene();
    if (!s) return;
    if (!egSatPane) {
      egSatPane = egMap.createPane('egsat');
      egSatPane.style.zIndex = 2;
      egSatPane.style.pointerEvents = 'none';
    }
    egSatLayer = L.imageOverlay(s.file, egSatBounds(), { pane: 'egsat', opacity: 0.95, interactive: false }).addTo(egMap);
    if (meta) meta.innerHTML = egSatHtml(s);
    if (credit) { credit.innerHTML = egSatHtml(s); credit.style.display = 'block'; }
    if (!egSatFitted) { egSatFitted = true; egMap.fitBounds(egSatBounds(), { padding: [16, 16] }); }
  }

  function egBoot() {
    if (!D) return;
    var ss = $('eg-season'), ii = $('eg-ind');
    if (!ss || !ii) return;
    Object.keys(D.seasons).sort().forEach(function (s) {
      var o = document.createElement('option'); o.value = s; o.textContent = s; ss.appendChild(o);
    });
    ss.value = Object.keys(D.seasons).sort().slice(-1)[0];
    Object.keys(IND).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = IND[k].label; ii.appendChild(o);
    });
    ii.value = 'yield';
    ss.addEventListener('change', egRender);
    ii.addEventListener('change', egRender);
    $('eg-lisa').addEventListener('change', egRender);
    if ($('eg-sat')) $('eg-sat').addEventListener('change', function () { egSatApply(); egRender(); });
    if ($('eg-sat-date')) $('eg-sat-date').addEventListener('change', egSatApply);
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.tab-btn') : null;
      if (!btn) return;
      var isEgypt = btn.getAttribute('data-tab') === 'egypt';
      document.body.classList.toggle('eg-active', isEgypt);
      if (isEgypt) setTimeout(egEnsureMap, 80);
      else if (siteMap) setTimeout(function () { siteMap.invalidateSize(); }, 80);
    }, true);
    window.addEventListener('resize', function () { if (egMap) egRefit(); });
    var sideBtn = $('btn-side');
    if (sideBtn) sideBtn.addEventListener('click', function () { setTimeout(egRefit, 160); });
    if (document.getElementById('tab-egypt') && document.getElementById('tab-egypt').classList.contains('active')) egEnsureMap();
  }

  /* ============================ التجمّعات المكانية على خريطة العالم ============================ */
  var siteMap = null, wLayer = null, wOn = false, wAdj = null, wUnits = null, wPanel = null;

  function captureMap() {
    if (!window.L || L.__wrapped) return;
    var orig = L.map;
    L.map = function (id, opts) {
      var m = orig.call(L, id, opts);
      if (id === 'map') siteMap = m;
      return m;
    };
    L.__wrapped = true;
  }

  function worldUnits() {
    if (wUnits) return wUnits;
    var geo = window.WORLD_GEO, seen = {}, out = [];
    (geo.features || []).forEach(function (f) {
      var iso = f.properties && f.properties.iso;
      if (!iso || seen[iso]) return;
      seen[iso] = 1;
      out.push({ code: iso, name_ar: f.properties.ar || iso, geometry: f.geometry });
    });
    wUnits = out;
    return out;
  }

  function worldAdjacency() {
    if (wAdj) return wAdj;
    var units = worldUnits();
    var nb = queenNeighbours(units, 3);
    var latlng = {};
    var MD = window.MD;
    units.forEach(function (u) {
      var c = MD && MD.countries && MD.countries[u.code];
      if (c && c.lat != null) latlng[u.code] = [c.lat, c.lng];
    });
    var islands = units.filter(function (u) { return nb[u.code].length === 0; }).length;
    kNearest(nb, units, latlng, 2);
    wAdj = { nb: nb, islands: islands };
    return wAdj;
  }

  function worldValues(crop, year) {
    var MD = window.MD, vals = {}, codes = [];
    if (!MD || !MD.data || !MD.data[crop]) return { values: vals, codes: codes };
    worldUnits().forEach(function (u) {
      var rec = MD.data[crop][u.code] && MD.data[crop][u.code][year];
      if (!rec || rec.y == null || isNaN(rec.y) || rec.y <= 0) return;
      vals[u.code] = rec.y; codes.push(u.code);
    });
    return { values: vals, codes: codes };
  }

  function ensurePatterns() {
    if (!siteMap || !siteMap.getPanes) return false;
    var pane = siteMap.getPanes().overlayPane;
    var svg = pane && pane.querySelector('svg');
    if (!svg) return false;
    if (svg.querySelector('#lisa-defs')) return true;
    var ns = 'http://www.w3.org/2000/svg';
    var defs = document.createElementNS(ns, 'defs');
    defs.setAttribute('id', 'lisa-defs');
    [1, 2, 3, 4].forEach(function (q) {
      var c = QCOL[q];
      var pt = document.createElementNS(ns, 'pattern');
      pt.setAttribute('id', 'lisaHatch' + q);
      pt.setAttribute('width', '7');
      pt.setAttribute('height', '7');
      pt.setAttribute('patternUnits', 'userSpaceOnUse');
      pt.setAttribute('patternTransform', 'rotate(45)');
      var bg = document.createElementNS(ns, 'rect');
      bg.setAttribute('width', '7'); bg.setAttribute('height', '7');
      bg.setAttribute('fill', c); bg.setAttribute('fill-opacity', '0.16');
      var ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', '0'); ln.setAttribute('y1', '0'); ln.setAttribute('x2', '0'); ln.setAttribute('y2', '7');
      ln.setAttribute('stroke', c); ln.setAttribute('stroke-width', '2.4'); ln.setAttribute('stroke-opacity', '0.8');
      pt.appendChild(bg); pt.appendChild(ln); defs.appendChild(pt);
    });
    svg.insertBefore(defs, svg.firstChild);
    return true;
  }

  function panel() {
    if (wPanel) return wPanel;
    var d = document.createElement('div');
    d.id = 'w-spatial';
    d.className = 'w-spatial';
    d.innerHTML =
      '<div class="w-head" id="w-head"></div>' +
      '<div class="w-row"><b id="w-I">—</b><span>معامل موران العام</span></div>' +
      '<div class="w-row"><b id="w-p">—</b><span>القيمة الاحتمالية (ثنائية الاتجاه)</span></div>' +
      '<div class="w-row"><b id="w-n">—</b><span>عدد الدول (n)</span></div>' +
      '<div class="w-note" id="w-method"></div>' +
      '<div class="w-sub">التجمّعات المحلية اللي الاختبار حددها (p ≤ 0.05)</div>' +
      '<ul class="w-clusters" id="w-clusters"></ul>' +
      '<div class="w-sub">أصناف التجمّعات (تظليل وإطار)</div>' +
      '<ul class="w-legend" id="w-legend"></ul>' +
      '<div class="w-sub">أصناف المؤشر (تعبئة الدولة)</div>' +
      '<div id="w-metric"></div>';
    document.body.appendChild(d);
    wPanel = d;
    return d;
  }

  function hatchCss(q) {
    return 'repeating-linear-gradient(45deg,' + QCOL[q] + ' 0 2px, rgba(255,255,255,.82) 2px 5px)';
  }

  function worldRender() {
    if (!wOn || !siteMap) return;
    var MD = window.MD;
    if (!MD) return;
    var crop = ($('sel-crop') || {}).value || MD.crops[0].id;
    var year = ($('sel-year') || {}).value || MD.years[MD.years.length - 1];
    var v = worldValues(crop, year);
    panel().style.display = 'block';

    if (!wLayer) wLayer = L.layerGroup().addTo(siteMap);
    wLayer.clearLayers();

    var lgEl = $('legend');
    $('w-metric').innerHTML = lgEl ? lgEl.innerHTML : '';

    if (v.codes.length < 5) {
      $('w-I').textContent = $('w-p').textContent = $('w-n').textContent = '—';
      $('w-head').textContent = 'مفيش بيانات كافية للمحصول والموسم دول.';
      $('w-method').textContent = '';
      $('w-clusters').innerHTML = '';
      $('w-legend').innerHTML = '';
      return;
    }

    var adj = worldAdjacency();
    var units = worldUnits().filter(function (u) { return v.values[u.code] !== undefined; });
    var codes = units.map(function (u) { return u.code; });
    var vals = codes.map(function (c) { return v.values[c]; });
    var res = moran(vals, adj.nb, codes, 999, 12345);
    var li = lisa(res, adj.nb, codes, 999, 20241212);

    var sig = units.filter(function (u) { return li[u.code] && li[u.code].p <= 0.05; })
      .sort(function (a, b) { return li[a.code].p - li[b.code].p; });

    $('w-I').textContent = res.I.toFixed(3);
    $('w-p').textContent = res.p.toFixed(3);
    $('w-n').textContent = res.n;

    $('w-head').textContent = 'على مستوى الدول، الاختبار لم يكشف عن ارتباط مكاني عام دال في إنتاجية القمح ' +
      '(I = ' + res.I.toFixed(3) + '، p = ' + res.p.toFixed(3) + '، n = ' + res.n + ').' +
      (sig.length ? ' ' + sig.length + ' وحدات بس اتحددت كتجمّعات محلية، وهي اللي تحت.' : '');

    $('w-method').textContent = 'أوزان ملكة (queen) من رؤوس حدود Natural Earth، موحّدة الصفوف؛ ' +
      adj.islands + ' وحدة جزيرية بأقرب جارين؛ 999 تبديلاً، وp ثنائية الاتجاه.';

    var nameOf = {};
    worldUnits().forEach(function (u) { nameOf[u.code] = u.name_ar; });

    var cl = $('w-clusters');
    cl.innerHTML = '';
    sig.forEach(function (u) {
      var q = li[u.code].quad;
      var el = document.createElement('li');
      el.title = QUAD[q] + ' — p=' + li[u.code].p.toFixed(3);
      el.innerHTML = '<span class="dot" style="background:' + QCOL[q] + '"></span>' +
        '<span class="nm">' + nameOf[u.code] + '</span>' +
        '<span class="pv">' + li[u.code].p.toFixed(3) + '</span>';
      cl.appendChild(el);
    });

    var hatch = ensurePatterns();
    sig.forEach(function (u) {
      var q = li[u.code].quad;
      L.geoJSON(u.geometry, {
        style: {
          color: QCOL[q], weight: 2.2, opacity: 1,
          fillColor: hatch ? 'url(#lisaHatch' + q + ')' : QCOL[q],
          fillOpacity: hatch ? 1 : 0.32
        }
      }).bindTooltip('<b>' + nameOf[u.code] + '</b><br>الإنتاجية: ' + v.values[u.code].toFixed(2) + ' طن/هكتار' +
        '<br>' + QUAD[q] + ' (p=' + li[u.code].p.toFixed(3) + ')', { sticky: true })
        .addTo(wLayer);
    });

    var ul = $('w-legend');
    ul.innerHTML = '';
    [1, 3, 4, 2].forEach(function (q) {
      var el = document.createElement('li');
      var sw = document.createElement('i');
      sw.style.background = hatchCss(q);
      sw.style.border = '1.6px solid ' + QCOL[q];
      el.appendChild(sw);
      el.appendChild(document.createTextNode(QUAD[q]));
      ul.appendChild(el);
    });
    var el2 = document.createElement('li');
    var sw2 = document.createElement('i');
    sw2.style.background = '#fff';
    sw2.style.border = '1px dashed #b6bec6';
    el2.appendChild(sw2);
    el2.appendChild(document.createTextNode('مفيش تجمّع محلي دال'));
    ul.appendChild(el2);
  }


  function worldToggle(on) {
    wOn = on;
    if (!on) {
      if (wLayer && siteMap) { siteMap.removeLayer(wLayer); wLayer = null; }
      if (wPanel) wPanel.style.display = 'none';
      return;
    }
    worldRender();
  }

  function worldBoot() {
    captureMap();
    var cb = $('b-spatial'), wrap = $('w-toggle-wrap');
    if (!cb) return;
    cb.addEventListener('change', function () {
      worldToggle(cb.checked);
      if (wrap) wrap.classList.toggle('on', wOn);
      var lgT = $('legend');
      if (lgT) lgT.style.display = wOn ? 'none' : '';

    });
    var seg = $('metric-seg');
    if (seg) seg.addEventListener('click', function () { if (wOn) setTimeout(worldRender, 140); });
    ['sel-crop', 'sel-year'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () { if (wOn) setTimeout(worldRender, 60); });
    });
    window.addEventListener('resize', function () { if (siteMap) siteMap.invalidateSize(); });
  }

  function boot() {
    captureMap();
    egBoot();
    worldBoot();
  }
  captureMap();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
