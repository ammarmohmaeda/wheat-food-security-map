/* محلل بيانات الصفحة: يحوّل سؤال عربي/إنجليزي إلى إجابة من البيانات المحمّلة فقط.
   نسخة 2: سياق المحادثة، عمليات أوسع، تجميعات مستبعدة، اقتراحات متابعة ذكية. */
window.ANALYST = (function () {
  const MD = window.MD || { countries: {}, data: {}, pop: {}, totals: {} };
  const CROPS = ['wheat', 'maize', 'rice', 'barley', 'soy'];
  const YEARS = (MD.years || [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]).slice();
  const CAR = { wheat: 'القمح', maize: 'الذرة', rice: 'الأرز', barley: 'الشعير', soy: 'فول الصويا' };
  const CW = { wheat: ['قمح', 'wheat'], maize: ['ذره', 'maize', 'corn'], rice: ['ارز', 'rice'], barley: ['شعير', 'barley'], soy: ['صويا', 'soy', 'soybean'] };
  const U = { production: 'مليون طن', area: 'مليون هكتار', yield: 'طن/هكتار', cons: 'مليون طن', imports: 'مليون طن', exports: 'مليون طن', stocks: 'مليون طن', selfsuff: '%', pc: 'كجم/فرد/سنة', dep: '%' };
  const LBL = { production: 'الإنتاج', area: 'المساحة المحصودة', yield: 'الإنتاجية', cons: 'الاستهلاك المحلي', imports: 'الواردات', exports: 'الصادرات', stocks: 'المخزون آخر الموسم', selfsuff: 'الاكتفاء الذاتي', pc: 'نصيب الفرد', dep: 'الاعتماد على الاستيراد' };
  const NOUN = { production: 'منتجين', imports: 'مستوردين', exports: 'مصدّرين', cons: 'مستهلكين', area: 'مساحات', yield: 'إنتاجية', stocks: 'مخزون', selfsuff: 'اكتفاء ذاتي', pc: 'نصيب فرد', dep: 'اعتماد على الاستيراد' };
  const GL = { production: 'إنتاج', area: 'مساحة', yield: 'إنتاجية', cons: 'استهلاك', imports: 'واردات', exports: 'صادرات', stocks: 'مخزون', selfsuff: 'نسبة الاكتفاء الذاتي', pc: 'نصيب الفرد', dep: 'الاعتماد على الاستيراد' };
  const VB = { production: ['زاد', 'نزل'], area: ['زادت', 'نزلت'], yield: ['زادت', 'نزلت'], cons: ['زاد', 'نزل'], imports: ['زادت', 'نزلت'], exports: ['زادت', 'نزلت'], stocks: ['زاد', 'نزل'], selfsuff: ['زادت', 'نزلت'], pc: ['زاد', 'نزل'], dep: ['زاد', 'نزل'] };
  const PAL = ['#0f6b3f', '#b45309', '#1d4ed8', '#6b7280'];
  const AGG = { EUU: 1 };
  const ABSENT = { 'فرنسا': 'فرنسا', 'المانيا': 'ألمانيا', 'اسبانيا': 'إسبانيا', 'ايطاليا': 'إيطاليا', 'بولندا': 'بولندا', 'رومانيا': 'رومانيا', 'هولندا': 'هولندا', 'بلجيكا': 'بلجيكا', 'اليونان': 'اليونان', 'السويد': 'السويد', 'النمسا': 'النمسا', 'البرتغال': 'البرتغال', 'france': 'فرنسا', 'germany': 'ألمانيا', 'spain': 'إسبانيا', 'italy': 'إيطاليا', 'poland': 'بولندا' };

  function nz(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function fmt(v, d) {
    if (v == null || isNaN(v)) return '—';
    d = d == null ? 1 : d;
    const n = Math.abs(v) >= 1000 ? Math.round(v) : Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    return n.toLocaleString('en-US', { maximumFractionDigits: d });
  }
  function yrLabel(y) { return y + '/' + String(y + 1).slice(2); }
  function row(iso, crop, year) { const c = MD.data[crop]; return (c && c[iso] && c[iso][String(year)]) || null; }
  function ss(r) { return r && r.c > 0 && r.p != null ? r.p / r.c * 100 : null; }
  function dep(r) { return r && r.p != null && r.i != null && (r.p + r.i) > 0 ? r.i / (r.p + r.i) * 100 : null; }
  function gapOf(r) { return r && r.c != null && r.p != null ? Math.max(0, r.c - r.p) : null; }
  function popOf(iso, year) { const p = MD.pop[iso]; return p ? p[String(year)] : null; }
  function pcOf(iso, r, year) { const p = popOf(iso, year); return (p && r && r.c != null) ? r.c * 1000 / p : null; }
  function cname(iso) { const c = MD.countries[iso]; return c ? (c.ar || c.en || iso) : iso; }
  function isAgg(iso) { return !!AGG[iso]; }
  function val(r, m) { return r ? ({ production: r.p, area: r.a, yield: r.y, cons: r.c, imports: r.i, exports: r.e, stocks: r.s })[m] : null; }
  function metricVal(iso, r, year, m) {
    if (m === 'selfsuff') return ss(r);
    if (m === 'pc') return pcOf(iso, r, year);
    if (m === 'dep') return dep(r);
    return val(r, m);
  }
  function withVal(crop, year, m, exclAgg) {
    const out = [];
    for (const iso in MD.data[crop]) {
      if (exclAgg && isAgg(iso)) continue;
      const r = row(iso, crop, year); if (!r) continue;
      const v = metricVal(iso, r, year, m);
      if (v == null || isNaN(v)) continue;
      out.push({ iso: iso, v: v });
    }
    return out;
  }

  const CIDX = [];
  const ALIAS = {
    USA: ['امريكا', 'أمريكا', 'america', 'us', 'الولايات المتحده'], GBR: ['بريطانيا', 'uk', 'england', 'المملكه المتحده'],
    TUR: ['تركيا', 'turkiye'], KOR: ['كوريا الجنوبيه', 'كوريا'], PRK: ['كوريا الشماليه'], EUU: ['الاتحاد الاوروبي', 'اوروبا', 'eu', 'european union'],
    RUS: ['روسيا', 'russia'], EGY: ['مصر', 'egypt'], ARE: ['الامارات'], IRN: ['ايران'], SYR: ['سوريا'], PSE: ['فلسطين'], SAU: ['السعوديه', 'ksa']
  };
  Object.keys(MD.countries).forEach(iso => {
    const c = MD.countries[iso];
    const set = new Set();
    [c.ar, c.en].forEach(x => { if (x) set.add(nz(x)); });
    (ALIAS[iso] || []).forEach(x => set.add(nz(x)));
    set.forEach(n => { if (n && n.length >= 3) CIDX.push({ iso: iso, n: n }); });
  });
  CIDX.sort((a, b) => b.n.length - a.n.length);

  function findCountries(q) {
    const hits = [];
    for (const c of CIDX) {
      const i = q.indexOf(c.n);
      if (i >= 0 && !hits.some(h => h.iso === c.iso)) hits.push({ iso: c.iso, pos: i });
    }
    return hits.sort((a, b) => a.pos - b.pos).map(h => h.iso).slice(0, 4);
  }
  function findCrop(q) { for (const c of CROPS) { if (CW[c].some(w => q.indexOf(nz(w)) >= 0)) return c; } return null; }
  function findYears(q) { const m = q.match(/20\d{2}/g) || []; const lo = Math.min.apply(null, YEARS), hi = Math.max.apply(null, YEARS); return m.map(Number).filter(y => y >= lo && y <= hi); }
  function metricOf(q) {
    if (/اعتماد.{0,12}(استيراد|واردات)|نسبه الاستيراد|import.?depend/.test(q)) return 'dep';
    if (/نصيب الفرد|للفرد|per.?capita/.test(q)) return 'pc';
    if (/صادرات|صادر|يصد|بيصد|مصد|تصدير|export/.test(q)) return 'exports';
    if (/واردات|وارد|يستورد|بيستورد|مستورد|استيراد|import/.test(q)) return 'imports';
    if (/انتاجيه|انتاجية|yield|productivity/.test(q)) return 'yield';
    if (/مساحه|area|هكتار/.test(q)) return 'area';
    if (/مخزون|stock/.test(q)) return 'stocks';
    if (/استهلاك|يستهلك|بيستهلك|مستهلك|consumption|consume/.test(q)) return 'cons';
    if (/اكتفاء|self.?suff/.test(q)) return 'selfsuff';
    if (/انتاج|ينتج|بينتج|منتج|production|produce/.test(q)) return 'production';
    return null;
  }
  function findCount(q, dflt) {
    const m = q.match(/(?:اكبر|اعلي|اعلى|اكثر|اقل|اضعف|top|first|largest|highest|lowest|bottom|best|worst)\s*(?:ال)?\s*(\d{1,2})/) || q.match(/(\d{1,2})\s*(?:دول|دوله|countries|country)/);
    return m ? Math.max(1, Math.min(15, +m[1])) : dflt;
  }
  function findPct(q) { const m = q.match(/(\d{1,3})\s*%/) || q.match(/(?:بنسبه|بنسبة|by)\s*(\d{1,3})/); return m ? +m[1] : null; }

  function bars(items, unit, color) {
    const max = Math.max.apply(null, items.map(i => Math.abs(i.v) || 0).concat([1e-9]));
    return '<div class="an-bars">' + items.map(i =>
      '<div class="an-bar"><span class="l">' + esc(i.n) + '</span>' +
      '<span class="t"><i style="width:' + Math.max(2, (Math.abs(i.v) || 0) / max * 100).toFixed(1) + '%;background:' + (i.c || color || '#0f6b3f') + '"></i></span>' +
      '<b>' + fmt(i.v) + '</b></div>').join('') + '</div><div class="an-cap">' + esc(unit) + '</div>';
  }
  function grouped(groups, names) {
    const max = Math.max.apply(null, groups.reduce((a, g) => a.concat(g.vals), []).concat([1e-9]));
    let h = '<div class="an-legend">' + names.map((n, i) => '<span><i style="background:' + PAL[i] + '"></i>' + esc(n) + '</span>').join('') + '</div>';
    h += '<div class="an-grp">' + groups.map(g =>
      '<div class="an-gtitle">' + esc(g.label) + ' <b>' + g.vals.map(v => fmt(v)).join(' / ') + '</b></div>' +
      g.vals.map((v, i) => '<div class="an-bar"><span class="l">' + esc(names[i]) + '</span><span class="t"><i style="width:' + Math.max(2, (v || 0) / max * 100).toFixed(1) + '%;background:' + PAL[i] + '"></i></span><b>' + fmt(v) + '</b></div>').join('')
    ).join('') + '</div>';
    return h;
  }
  function table(rows) {
    return '<table class="an-tbl">' + rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>';
  }
  function spark(pts, unit) {
    if (!pts.length) return '';
    const W = 260, H = 66, p = 6;
    const vs = pts.map(x => x.v), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    const X = i => p + i * (W - 2 * p) / Math.max(1, pts.length - 1);
    const Y = v => H - p - ((v - mn) / ((mx - mn) || 1)) * (H - 2 * p);
    const d = pts.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(x.v).toFixed(1)).join(' ');
    return '<div class="an-sparkwrap"><svg viewBox="0 0 ' + W + ' ' + H + '" class="an-spark" preserveAspectRatio="none">' +
      '<path d="' + d + '" fill="none" stroke="#0f6b3f" stroke-width="2"/></svg>' +
      '<div class="an-x"><span>' + yrLabel(pts[0].y) + '</span><span>' + yrLabel(pts[pts.length - 1].y) + '</span></div>' +
      '<div class="an-cap">' + esc(unit) + '</div></div>';
  }

  const DEF = {
    ss: 'الاكتفاء الذاتي هنا = الإنتاج ÷ الاستهلاك المحلي × 100. فوق 150% بتظهر الدولة «مُصدِّر» بدل النسبة في نافذة الدولة على الخريطة، لأنها بتصدّر فائض كبير عن استهلاكها.',
    gap: 'الفجوة = الاستهلاك المحلي − الإنتاج (ومش بتقل عن صفر). الواردات اللي بتظهر في البطاقات أرقام USDA الفعلية، مش تقدير من الفجوة.',
    pc: 'نصيب الفرد = الاستهلاك المحلي (مليون طن) ÷ عدد السكان (مليون نسمة)، فالنتيجة كجم للفرد في السنة. السكان من World Bank لنفس السنة.',
    dep: 'الاعتماد على الاستيراد = الواردات ÷ (الإنتاج + الواردات) × 100. يعني قد إيه من اللي البلد بتستهلكه جاي من برة، مش نسبة من الاستهلاك نفسه.',
    year: 'الموسم التسويقي في USDA بيمتد على سنتين، فـ2024/25 معناه من 2024 لـ2025. الصفحة بتستخدم سنة بداية الموسم في كل الحسابات والترتيب.',
    src: 'كل رقم في الصفحة من USDA FAS PSD: الإنتاج، المساحة المحصودة، الإنتاجية، الاستهلاك المحلي (غذاء + أعلاف + استخدام صناعي)، الواردات، الصادرات، والمخزون. خمسة محاصيل من 2015/16 لـ2024/25، والسكان من World Bank. مفيش رقم محسوب برة الصفحة.',
    cagr: 'معدل النمو السنوي المركب = (قيمة آخر سنة ÷ قيمة أول سنة)^(1÷عدد السنوات) − 1. بيوصف متوسط التغير في السنة، مش تغير السنة الواحدة.'
  };
  function defText(q) {
    if (/نصيب الفرد|للفرد|per.?capita/.test(q)) return DEF.pc;
    if (/اعتماد|dependency/.test(q)) return DEF.dep;
    if (/فجوه|فجوة|gap/.test(q)) return DEF.gap;
    if (/نمو|مركب|cagr|سنوي/.test(q)) return DEF.cagr;
    if (/موسم|سنه|سنة|year|marketing/.test(q)) return DEF.year;
    if (/مصدر|source|بيانات|data/.test(q)) return DEF.src;
    return DEF.ss;
  }

  function chipsOf(list) {
    return list.filter(c => c.v != null && c.v !== '');
  }
  function follow(list) { return list.filter(Boolean).slice(0, 3); }

  function help(chips, msg) {
    return {
      ok: false, chips: chips || [], text: msg || 'مش لاقي في السؤال دولة أو رقم واضح. المحلل بيجاوب من بيانات الصفحة نفسها (5 محاصيل، 10 مواسم)، وجرّب واحد من دول:', chart: '', follow: [
        'ملف مصر في القمح 2024', 'أكبر 5 مستوردين للقمح 2024', 'قارن مصر وروسيا والهند في القمح', 'مصر رقم كام في واردات القمح 2024'
      ]
    };
  }

  function answer(raw, ctx) {
    const q = nz(raw);
    ctx = ctx || {};
    const prev = ctx.prev || null;
    const exclAgg = ctx.exclAgg !== false;
    const years = findYears(q);
    const newCrop = findCrop(q);
    const newCs = findCountries(q.replace(/اجمالي|اجمالى|مجموع/g, ' '));
    const newM = metricOf(q);

    const absent = Object.keys(ABSENT).filter(k => q.indexOf(k) >= 0).map(k => ABSENT[k]);
    const absentNote = absent.length ? ' (' + esc(absent.join('، ')) + ' مش في بيانات USDA — الاتحاد الأوروبي بيتنشر كتجميع واحد مش دول منفصلة.)' : '';
    const isDef = /يعني ايه|يعني إيه|معني|معنى|تعريف|what does|mean here|define|اشرح/.test(q);
    const isRankOf = /رقم كام|ترتيبه|ترتيبها|ترتيبهم|كام في الترتيب|rank of|what rank|فين ترتيب/.test(q);
    const thr = q.match(/(اقل|تحت|below|under|less than)\s*(?:من\s*)?(\d{1,3})\s*%/) || q.match(/(اكتر|اكثر|فوق|above|over|more than)\s*(?:من\s*)?(\d{1,3})\s*%/);
    const isWhatIf = /لو |ماذا لو|what if|زياده|زيادة|يرتفع|ترتفع|ينخفض|تنخفض|انخفاض|increase|decrease|rise|drop/.test(q);
    const isRank = /اكبر|اعلي|اعلى|اكثر|اقل|اضعف|اقوي|ترتيب|top|largest|biggest|highest|lowest|bottom|rank|المستوردين|المصدرين|المنتجين|المستهلكين|importers|exporters|producers|consumers/.test(q);
    const isTrend = /تطور|اتجاه|علي مر|من 20|since|trend|over time|بمرور|سنوي|cagr|معدل النمو|نمو/.test(q) || years.length >= 2;
    const isChange = /كم زاد|كم انخفض|نمو|تغير|change|grew|growth|زاد|انخفض|ارتفع|نزل/.test(q);

    if (isDef) {
      return { ok: true, def: true, chips: [{ k: 'نوع', v: 'تعريف' }], text: '', chart: '', follow: follow(['ملف مصر في القمح 2024', 'أكبر 5 مستوردين للقمح 2024', 'يعني إيه اعتماد على الاستيراد']), slots: prev };
    }

    // ---- resolve slots with inheritance ----
    let op, crop, year, countries, metric;
    const inh = [];
    crop = newCrop || (prev && prev.crop) || ctx.crop || 'wheat';
    if (!newCrop && prev && prev.crop) inh.push('crop');
    year = years.length ? years[years.length - 1] : ((prev && prev.year) || ctx.year || Math.max.apply(null, YEARS));
    if (!years.length && prev && prev.year) inh.push('year');
    countries = newCs.length ? newCs : ((prev && prev.countries) || []);
    if (!newCs.length && prev && prev.countries && prev.countries.length) inh.push('countries');
    metric = newM || (isRank ? 'production' : ((prev && prev.metric) || 'production'));
    if (!newM && prev && prev.metric) inh.push('metric');

    const chips = [];
    const C = (k, v, inherited) => chips.push({ k: k, v: v, inh: !!inherited });
    C('المحصول', CAR[crop], inh.indexOf('crop') >= 0);

    const isWorldQ = /عالم|اجمالي|مجموع|world|total/.test(q);
    const isArabQ = /عرب|arab/.test(q);
    const worldMetrics = ['production', 'area', 'cons', 'imports', 'exports', 'stocks'];

    if (!countries.length && isArabQ) {
      const arIsos = Object.keys(MD.countries).filter(k => MD.countries[k].arab);
      let ap = 0, ac = 0, ai = 0, an = 0;
      arIsos.forEach(iso => { const r = row(iso, crop, year); if (!r) return; an++; ap += r.p || 0; if (r.c != null) ac += r.c; ai += r.i || 0; });
      const wt = (MD.totals[crop] || {})[String(year)] || 0;
      C('السنة', yrLabel(year));
      C('النطاق', 'الدول العربية (' + an + ' دولة لها صف)');
      return {
        ok: true, chips: chipsOf(chips), slots: { crop: crop, year: year, countries: [], metric: 'production', op: 'arab' },
        text: 'الدول العربية في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': إنتاج <b>' + fmt(ap) + '</b> مليون طن' + (wt ? ' (<b>' + fmt(ap / wt * 100, 1) + '%</b> من العالم)' : '') +
          (ac ? '، استهلاك <b>' + fmt(ac) + '</b> مليون طن، واكتفاء ذاتي <b>' + fmt(ap / ac * 100, 0) + '%</b>' : '') + '، وواردات <b>' + fmt(ai) + '</b> مليون طن.',
        chart: bars([{ n: 'إنتاج', v: ap }, { n: 'استهلاك', v: ac, c: '#6b7280' }, { n: 'واردات', v: ai, c: '#b45309' }], 'مليون طن'),
        follow: follow(['أكبر 5 منتجين في ' + CAR[crop] + ' ' + year, 'ملف مصر في ' + CAR[crop] + ' ' + year, 'أكبر 5 مستوردين للقمح ' + year])
      };
    }
    if (!countries.length && isWorldQ && !isArabQ && worldMetrics.indexOf(newM || 'production') >= 0) {
      const m = newM || 'production';
      let sum = 0, cnt = 0;
      for (const iso in MD.data[crop]) { const r = row(iso, crop, year); if (!r) continue; const v = metricVal(iso, r, year, m); if (v == null || isNaN(v)) continue; sum += v; cnt++; }
      C('السنة', yrLabel(year));
      C('المؤشر', LBL[m]);
      C('النطاق', 'إجمالي العالم (' + cnt + ' صف)');
      return {
        ok: true, chips: chipsOf(chips), slots: { crop: crop, year: year, countries: [], metric: m, op: 'world' },
        text: 'إجمالي ' + LBL[m] + ' في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': <b>' + fmt(sum) + '</b> ' + U[m] + '، مجموع <b>' + cnt + '</b> صف محمّل (بما فيهم تجميع الاتحاد الأوروبي).',
        chart: '', follow: follow(['أكبر 5 منتجين في ' + CAR[crop] + ' ' + year, 'ملف مصر في ' + CAR[crop] + ' ' + year, 'أكبر 5 مستوردين للقمح ' + year])
      };
    }


    if (isRankOf) op = 'rankof';
    else if (isWhatIf && countries.length) op = 'whatif';
    else if (thr) op = 'threshold';
    else if (isRank) op = 'rank';
    else if ((isTrend || isChange) && countries.length) op = 'trend';
    else if (!newCs.length && newM && prev && prev.countries && prev.countries.length) op = 'metric';
    else if (countries.length >= 2) op = 'compare';
    else if (countries.length === 1) op = 'profile';
    else if (newM) op = 'rank';
    else return help([]);

    if (op === 'profile' && countries.length >= 2) op = 'compare';
    if (op === 'compare' && countries.length < 2) op = countries.length ? 'profile' : 'rank';

    const slots = { crop: crop, year: year, countries: countries.slice(0, 4), metric: metric, op: op };

    // ---- rank of one country in a metric ----
    if (op === 'rankof') {
      if (!countries.length) return help(chips, 'قولي الدولة والمؤشر: مثلاً «مصر رقم كام في واردات القمح 2024».');
      const iso = countries[0], m = metric;
      const all = withVal(crop, year, m, exclAgg).sort((a, b) => b.v - a.v);
      const idx = all.findIndex(x => x.iso === iso);
      const r = row(iso, crop, year);
      C('الدولة', cname(iso), inh.indexOf('countries') >= 0);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('المؤشر', LBL[m], inh.indexOf('metric') >= 0);
      if (idx < 0) return { ok: true, chips: chipsOf(chips), text: 'مالقيتش قيمة ' + LBL[m] + ' لـ' + esc(cname(iso)) + ' في ' + CAR[crop] + ' موسم ' + yrLabel(year) + '.', chart: '', follow: follow(['ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + year]), slots: slots };
      const v = all[idx].v;
      const top = all.slice(0, 5);
      const items = top.map(t => ({ n: cname(t.iso), v: t.v, c: t.iso === iso ? '#b45309' : '#0f6b3f' }));
      if (idx >= 5) items.push({ n: cname(iso), v: v, c: '#b45309' });
      return {
        ok: true, chips: chipsOf(chips), slots: slots,
        text: '<b>' + esc(cname(iso)) + '</b> رقم <b>' + (idx + 1) + '</b> من ' + all.length + ' دولة في ' + LBL[m] + ' من ' + CAR[crop] + ' موسم ' + yrLabel(year) + '، بقيمة <b>' + fmt(v) + '</b> ' + U[m] + (idx > 0 ? '؛ رقم 1 هو ' + esc(cname(all[0].iso)) + ' بـ' + fmt(all[0].v) + '.' : '.'),
        chart: bars(items, U[m]),
        follow: follow(['ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + year, 'اتجاه ' + GL[m] + ' ' + cname(iso) + ' 2015-2024', 'أكبر 5 ' + NOUN[m] + ' في ' + CAR[crop] + ' ' + year])
      };
    }

    // ---- what if ----
    if (op === 'whatif') {
      const iso = countries[0], r = row(iso, crop, year);
      if (!r) return help(chips);
      const pct = findPct(q) || 10;
      const down = /ينخفض|تنخفض|انخفاض|decrease|drop|fall|اقل/.test(q);
      const f = down ? 1 - pct / 100 : 1 + pct / 100;
      const byYield = /انتاجيه|انتاجية|yield/.test(q);
      const p2 = byYield ? (r.a != null ? r.a * (r.y || 0) * f : null) : r.p * f;
      if (p2 == null) return help(chips);
      const ss0 = ss(r), ss1 = r.c > 0 ? p2 / r.c * 100 : null;
      const g0 = gapOf(r), g1 = Math.max(0, r.c - p2);
      C('الدولة', cname(iso), inh.indexOf('countries') >= 0);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('السيناريو', (down ? '−' : '+') + pct + '% ' + (byYield ? 'إنتاجية' : 'إنتاج'));
      slots.op = 'whatif';
      return {
        ok: true, chips: chipsOf(chips), slots: slots,
        text: 'لو ' + (byYield ? 'إنتاجية' : 'إنتاج') + ' <b>' + esc(cname(iso)) + '</b> من ' + CAR[crop] + ' ' + (down ? 'نزلت' : 'زادت') + ' <b>' + pct + '%</b> سنة ' + yrLabel(year) +
          '، الإنتاج يبقى <b>' + fmt(p2) + '</b> مليون طن بدل ' + fmt(r.p) + '، والاكتفاء الذاتي <b>' + fmt(ss1, 0) + '%</b> بدل ' + fmt(ss0, 0) + '%' +
          (g1 != null && g0 != null ? '، والفجوة تنزل من ' + fmt(g0) + ' لـ ' + fmt(g1) + ' مليون طن.' : '.'),
        chart: bars([{ n: 'الإنتاج الحالي', v: r.p }, { n: 'بعد السيناريو', v: p2, c: '#b45309' }, { n: 'الاستهلاك', v: r.c, c: '#6b7280' }], 'مليون طن'),
        follow: follow(['اتجاه واردات ' + cname(iso) + ' من ' + CAR[crop] + ' 2015-2024', 'ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + year, 'لو إنتاجية ' + cname(iso) + ' زادت 20%'])
      };
    }

    // ---- threshold ----
    if (op === 'threshold') {
      const pct = +thr[2], above = /اكتر|اكثر|فوق|above|over|more/.test(thr[1]);
      const m = newM || 'selfsuff';
      const arr = withVal(crop, year, m, exclAgg).filter(x => above ? x.v > pct : x.v < pct).sort((a, b) => a.v - b.v);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('المؤشر', LBL[m], inh.indexOf('metric') >= 0);
      C('الحد', (above ? '> ' : '< ') + pct + '%');
      if (!arr.length) return { ok: true, chips: chipsOf(chips), slots: slots, text: 'مفيش دولة في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ' ' + LBL[m] + ' ' + (above ? 'أعلى من ' : 'أقل من ') + pct + '%.', chart: '', follow: follow(['أكبر 5 ' + NOUN[m] + ' في ' + CAR[crop] + ' ' + year]) };
      const show = arr.slice(0, 8);
      return {
        ok: true, chips: chipsOf(chips), slots: slots,
        text: '<b>' + arr.length + '</b> دولة في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ' ' + LBL[m] + ' ' + (above ? 'أعلى من ' : 'أقل من ') + pct + '%. ' +
          (above ? 'الأعلى: ' : 'الأقل: ') + esc(show.slice(0, 5).map(d => cname(d.iso) + ' ' + fmt(d.v, 0) + '%').join('، ')) + (arr.length > 5 ? ' وغيرها.' : '.'),
        chart: bars(show.map(d => ({ n: cname(d.iso), v: d.v })), '%'),
        follow: follow(['ملف ' + cname(arr[0].iso) + ' في ' + CAR[crop] + ' ' + year, 'أكبر 5 ' + NOUN[m] + ' في ' + CAR[crop] + ' ' + year, 'مصر رقم كام في ' + LBL[m] + ' ' + CAR[crop] + ' ' + year])
      };
    }

    // ---- ranking ----
    if (op === 'rank') {
      const m = metric;
      const n = findCount(q, 5);
      const arr = withVal(crop, year, m, exclAgg);
      if (!arr.length) return help(chips);
      const bothEnds = /اعلي واقل|الاعلي والاقل|أعلى وأقل|both/.test(q);
      const asc = !bothEnds && /اقل|اضعف|lowest|bottom|worst/.test(q);
      arr.sort((a, b) => asc ? a.v - b.v : b.v - a.v);
      const top = arr.slice(0, n);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('المؤشر', LBL[m], inh.indexOf('metric') >= 0);
      C('الترتيب', (asc ? 'الأقل ' : 'الأكبر ') + n);
      if (exclAgg) C('التجميعات', 'مستبعدة');
      const valTxt = t => fmt(t.v) + (m === 'selfsuff' ? '%' : '');
      const list = top.map((t, i) => (i + 1) + '. ' + cname(t.iso) + ' ' + valTxt(t)).join('، ');
      let txt = (asc ? 'أقل ' : 'أكبر ') + n + ' ' + (NOUN[m] || 'دول') + ' في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': ' + esc(list) + ' (من ' + arr.length + ' دولة).' + absentNote;
      if (bothEnds) {
        const bot = arr.slice(-n).reverse();
        txt += ' والأقل: ' + esc(bot.map(t => cname(t.iso) + ' ' + valTxt(t)).join('، ')) + '.';
      }
      return {
        ok: true, chips: chipsOf(chips), slots: slots, text: txt,
        chart: bars(top.map(t => ({ n: cname(t.iso), v: t.v })), U[m]),
        follow: follow([
          'ملف ' + cname(top[0].iso) + ' في ' + CAR[crop] + ' ' + year,
          'قارن ' + cname(top[0].iso) + ' و' + cname((top[1] || top[0]).iso) + ' في ' + CAR[crop],
          (asc ? 'أكبر' : 'أقل') + ' 5 ' + (NOUN[m] || 'دول') + ' في ' + CAR[crop] + ' ' + year
        ])
      };
    }

    // ---- trend / change ----
    if (op === 'trend') {
      const iso = countries[0], m = metric;
      const yMin = Math.min.apply(null, YEARS), yMax = Math.max.apply(null, YEARS);
      let y1 = years.length ? Math.min.apply(null, years) : yMin;
      let y2 = years.length >= 2 ? Math.max.apply(null, years) : yMax;
      if (y1 >= y2) { y1 = yMin; y2 = yMax; }
      const pts = [];
      for (let y = y1; y <= y2; y++) { const r = row(iso, crop, y); if (!r) continue; const v = metricVal(iso, r, y, m); if (v != null) pts.push({ y: y, v: v }); }
      if (pts.length < 2) return help(chips);
      const a = pts[0].v, b = pts[pts.length - 1].v;
      const ch = a ? (b - a) / Math.abs(a) * 100 : null;
      const span = pts[pts.length - 1].y - pts[0].y;
      const cagr = (a > 0 && b > 0 && span > 0) ? (Math.pow(b / a, 1 / span) - 1) * 100 : null;
      C('الدولة', cname(iso), inh.indexOf('countries') >= 0);
      C('المؤشر', LBL[m], inh.indexOf('metric') >= 0);
      C('الفترة', yrLabel(pts[0].y) + ' → ' + yrLabel(pts[pts.length - 1].y));
      const vb = VB[m] || ['زاد', 'نزل'];
      const verb = b >= a ? vb[0] : vb[1];
      let txt = (GL[m] || LBL[m]) + ' <b>' + esc(cname(iso)) + '</b> من ' + CAR[crop] + ' ' + verb + ' من <b>' + fmt(a) + '</b> ' + U[m] + ' في ' + yrLabel(pts[0].y) +
        ' لـ <b>' + fmt(b) + '</b> ' + U[m] + ' في ' + yrLabel(pts[pts.length - 1].y) + (ch != null ? ' (<b>' + (ch >= 0 ? '+' : '') + fmt(ch, 0) + '%</b>' : '') + ')';
      if (cagr != null) txt += '، بمعدل نمو سنوي مركب <b>' + (cagr >= 0 ? '+' : '') + fmt(cagr, 1) + '%</b>.';
      else txt += '.';
      return {
        ok: true, chips: chipsOf(chips), slots: slots, text: txt,
        chart: spark(pts, U[m]),
        follow: follow(['ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + pts[pts.length - 1].y, 'قارن ' + cname(iso) + ' وروسيا في ' + CAR[crop], 'مصر رقم كام في ' + LBL[m] + ' ' + CAR[crop] + ' ' + pts[pts.length - 1].y])
      };
    }

    // ---- compare 2..4 ----
    if (op === 'compare') {
      const asked = countries.slice(0, 4);
      const list = asked.filter(iso => row(iso, crop, year));
      const missing = asked.filter(iso => !row(iso, crop, year));
      if (list.length < 2) return help(chips, 'مالقيتش بيانات ' + CAR[crop] + ' لـ' + esc(missing.map(cname).join('، ')) + ' في موسم ' + yrLabel(year) + '. USDA بينشر الاتحاد الأوروبي كتجميع واحد، فدوله مش صفوف منفصلة.');
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('المقارنة', list.map(cname).join(' ↔ '), inh.indexOf('countries') >= 0);
      const names = list.map(cname);
      const prod = list.map(iso => row(iso, crop, year).p || 0);
      const cons = list.map(iso => row(iso, crop, year).c || 0);
      const ssv = list.map(iso => ss(row(iso, crop, year)));
      const parts = list.map((iso, i) => cname(iso) + ' ' + fmt(prod[i]) + ' مليون طن');
      const ssParts = list.map((iso, i) => cname(iso) + ' ' + fmt(ssv[i], 0) + '%');
      return {
        ok: true, chips: chipsOf(chips), slots: slots,
        text: 'إنتاج ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': ' + esc(parts.join('، ')) + '. والاكتفاء الذاتي: ' + esc(ssParts.join('، ')) + '.' +
          (missing.length ? ' (' + esc(missing.map(cname).join('، ')) + ' مش في بيانات USDA لهذا المحصول.)' : '') + absentNote,
        chart: grouped([{ label: 'الإنتاج (مليون طن)', vals: prod }, { label: 'الاستهلاك (مليون طن)', vals: cons }], names),
        follow: follow(['قارن ' + cname(list[0]) + ' و' + cname(list[1]) + ' في ' + CAR[crop] + ' 2015', 'ملف ' + cname(list[0]) + ' في ' + CAR[crop] + ' ' + year, 'أكبر 5 منتجين في ' + CAR[crop] + ' ' + year])
      };
    }

    // ---- metric of the established subject ----
    if (op === 'metric') {
      const iso = countries[0], m = metric;
      const r = row(iso, crop, year);
      if (!r) return help(chips);
      const v = metricVal(iso, r, year, m);
      if (v == null) return { ok: true, chips: chipsOf(chips), slots: slots, text: 'مالقيتش ' + LBL[m] + ' لـ' + esc(cname(iso)) + ' في ' + CAR[crop] + ' موسم ' + yrLabel(year) + '.', chart: '', follow: follow(['ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + year]) };
      const all = withVal(crop, year, m, exclAgg).sort((a, b) => b.v - a.v);
      const idx = all.findIndex(x => x.iso === iso);
      C('الدولة', cname(iso), true);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      C('المؤشر', LBL[m], false);
      return {
        ok: true, chips: chipsOf(chips), slots: slots,
        text: (GL[m] || LBL[m]) + ' <b>' + esc(cname(iso)) + '</b> في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': <b>' + fmt(v) + '</b> ' + U[m] + (idx >= 0 ? ' — الترتيب <b>' + (idx + 1) + '</b> من ' + all.length + ' دولة.' : '.'),
        chart: bars([{ n: cname(iso), v: v }, { n: 'متوسط الدول', v: all.reduce((a, b) => a + b.v, 0) / all.length, c: '#6b7280' }], U[m]),
        follow: follow(['اتجاه ' + GL[m] + ' ' + cname(iso) + ' 2015-2024', 'مصر رقم كام في ' + LBL[m] + ' ' + CAR[crop] + ' ' + year, 'ملف ' + cname(iso) + ' في ' + CAR[crop] + ' ' + year])
      };
    }

    // ---- profile ----
    if (op === 'profile') {
      const iso = countries[0], r = row(iso, crop, year);
      C('الدولة', cname(iso), inh.indexOf('countries') >= 0);
      C('السنة', yrLabel(year), inh.indexOf('year') >= 0);
      if (!r) return { ok: true, chips: chipsOf(chips), slots: slots, text: 'مالقيتش بيانات ' + CAR[crop] + ' لـ' + esc(cname(iso)) + ' في موسم ' + yrLabel(year) + '. المصدر USDA PSD، وبعض الدول مش مغطاة فيه.', chart: '', follow: follow(['أكبر 5 منتجين في ' + CAR[crop] + ' ' + year]) };
      const s = ss(r), g = gapOf(r), pc = pcOf(iso, r, year), d = dep(r);
      const all = withVal(crop, year, 'production', exclAgg).sort((a, b) => b.v - a.v);
      const rk = all.findIndex(x => x.iso === iso);
      let txt = '<b>' + esc(cname(iso)) + '</b> في ' + CAR[crop] + ' موسم ' + yrLabel(year) + ': إنتاج <b>' + fmt(r.p) + '</b> مليون طن، استهلاك محلي <b>' + fmt(r.c) + '</b>، واردات <b>' + fmt(r.i) + '</b>، صادرات <b>' + fmt(r.e) + '</b>.';
      const t2 = [];
      if (s != null) t2.push('الاكتفاء الذاتي <b>' + fmt(s, 0) + '%</b>');
      if (d != null) t2.push('اعتماد على الاستيراد <b>' + fmt(d, 0) + '%</b>');
      if (g != null && g > 0) t2.push('فجوة ≈ <b>' + fmt(g) + '</b> مليون طن');
      if (pc != null) t2.push('نصيب الفرد ≈ <b>' + fmt(pc, 0) + '</b> كجم/سنة');
      if (rk >= 0) t2.push('الترتيب <b>' + (rk + 1) + '</b> من ' + all.length + ' في الإنتاج');
      if (t2.length) txt += ' ' + t2.join('، ') + '.';
      if (absentNote) txt += absentNote;
      const rows = [
        ['الإنتاج', fmt(r.p) + ' مليون طن'],
        ['المساحة المحصودة', fmt(r.a) + ' مليون هكتار'],
        ['الإنتاجية', fmt(r.y, 1) + ' طن/هكتار'],
        ['الاستهلاك المحلي', fmt(r.c) + ' مليون طن'],
        ['الواردات', fmt(r.i) + ' مليون طن'],
        ['الصادرات', fmt(r.e) + ' مليون طن'],
        ['المخزون آخر الموسم', fmt(r.s) + ' مليون طن']
      ];
      if (pc != null) rows.push(['نصيب الفرد', fmt(pc, 0) + ' كجم/سنة']);
      if (s != null) rows.push(['الاكتفاء الذاتي', fmt(s, 0) + '%']);
      if (d != null) rows.push(['الاعتماد على الاستيراد', fmt(d, 0) + '%']);
      return {
        ok: true, chips: chipsOf(chips), slots: slots, text: txt, chart: table(rows),
        follow: follow(['اتجاه واردات ' + cname(iso) + ' من ' + CAR[crop] + ' 2015-2024', 'مصر رقم كام في واردات ' + CAR[crop] + ' ' + year, 'لو إنتاجية ' + cname(iso) + ' في ' + CAR[crop] + ' زادت 10%'])
      };
    }

    return help(chips);
  }

  const STARTERS = ['ملف مصر في القمح 2024', 'أكبر 5 مستوردين للقمح 2024', 'قارن مصر وروسيا والهند في القمح', 'مصر رقم كام في واردات القمح 2024', 'كل الدول أقل من 50% اكتفاء في الأرز'];

  return { answer: answer, starters: STARTERS, CAR: CAR, CROPS: CROPS, nz: nz, fmt: fmt, yrLabel: yrLabel, defText: defText, LBL: LBL };
})();
