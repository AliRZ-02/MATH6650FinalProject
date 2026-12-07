/* charts_findings.js
   Charts and controls for Section 2 (diagnosis) and Section 3 (counts and home runs).
   Plain script. Every plotted value is read from window.DASHBOARD_DATA. */
(function () {
  'use strict';

  var D = window.DASHBOARD_DATA;
  var P = window.Plotly;

  var C = {
    blue: '#1d4e78', grey: '#9aa3ad', greyDark: '#4a5562', ink: '#1d232b', muted: '#5b6570',
    grid: '#e5e8ec', rule: '#c9cfd6', surface: '#ffffff', alert: '#c23b2b', band: 'rgba(29,78,120,0.10)', bar: '#c2c8ce'
  };
  var FONT = '"Source Sans 3", "Source Sans Pro", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  var CONFIG = { responsive: true, displayModeBar: false, doubleClick: false };

  /* ---------- Helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function narrow() { return window.matchMedia('(max-width: 640px)').matches; }
  function shown(id) { var el = $(id); return !!(el && el.offsetWidth > 0); }

  // True minus sign. Small nudge rounds halves up so values like 0.8105 print as 0.811.
  function num(v, d, plus) {
    var r = Number((Math.abs(v) + 1e-9).toFixed(d));
    var s = r.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    if (r === 0) { return s; }
    return (v < 0 ? '−' : (plus ? '+' : '')) + s;
  }
  function pts(v) { return num(v, 1, true) + ' pts'; }
  function range(lo, hi) { return num(lo, 1, true) + ' to ' + num(hi, 1, true); }
  function pval(p) { return p < 0.001 ? 'p < 0.001' : 'p = ' + p.toFixed(p < 0.1 ? 3 : 2); }
  function find(rows, label) {
    var hit = rows.filter(function (r) { return r.label === label; })[0];
    if (!hit) { throw new Error('Missing row in DASHBOARD_DATA: ' + label); }
    return hit;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function message(el, text) {
    if (!el) { return; }
    el.classList.add('chart--message');
    el.textContent = text;
  }

  // Screen-reader copy of the plotted values, placed after the chart.
  function srTable(el, caption, head, rows) {
    var id = el.id + '-table';
    var old = $(id);
    if (old) { old.remove(); }
    var box = document.createElement('div');
    box.className = 'sr-only';
    box.id = id;
    if (el.dataset.view) { box.dataset.view = el.dataset.view; box.hidden = el.hidden; }
    box.innerHTML = '<table><caption>' + esc(caption) + '</caption><thead><tr>' +
      head.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table>';
    el.insertAdjacentElement('afterend', box);
  }

  function baseLayout(extra) {
    var layout = {
      font: { family: FONT, size: 13, color: C.muted },
      paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
      margin: { l: 10, r: 14, t: 8, b: 46 },
      showlegend: false, dragmode: false, hovermode: 'closest', hoverdistance: 24,
      hoverlabel: { bgcolor: C.surface, bordercolor: C.rule, align: 'left', font: { family: FONT, size: 13, color: C.ink } }
    };
    Object.keys(extra).forEach(function (k) { layout[k] = extra[k]; });
    return layout;
  }
  function valueAxis(title, extra) {
    var ax = {
      title: { text: title, font: { size: 13, color: C.greyDark }, standoff: 10 },
      gridcolor: C.grid, gridwidth: 1, zeroline: true, zerolinecolor: C.greyDark, zerolinewidth: 1.5,
      tickfont: { size: 12.5 }, tickangle: 0, fixedrange: true, ticks: ''
    };
    Object.keys(extra || {}).forEach(function (k) { ax[k] = extra[k]; });
    return ax;
  }

  /* ---------- Interval chart used by five views ----------
     rows: { label, est, lo, hi, on, solid, text, hover, overlayX, overlayHover }  top to bottom */
  function intervalChart(el, rows, opt) {
    var n = rows.length;
    function y(i) { return n - 1 - i; }
    var traces = [];

    [true, false].forEach(function (on) {
      var pick = rows.map(function (r, i) { return { r: r, i: i }; }).filter(function (o) { return !o.r.dots && !!o.r.on === on; });
      if (!pick.length) { return; }
      var color = on ? C.blue : C.grey;
      traces.push({
        type: 'scatter', mode: 'markers', hoverinfo: 'skip', cliponaxis: false,
        x: pick.map(function (o) { return o.r.est; }), y: pick.map(function (o) { return y(o.i); }),
        error_x: {
          type: 'data', symmetric: false, width: 0, thickness: 4, color: color,
          array: pick.map(function (o) { return o.r.hi - o.r.est; }), arrayminus: pick.map(function (o) { return o.r.est - o.r.lo; })
        },
        marker: {
          size: opt.dot || 13, color: pick.map(function (o) { return on || o.r.solid ? color : C.surface; }),
          line: { width: 2, color: pick.map(function (o) { return on || o.r.solid ? C.surface : color; }) }
        }
      });
    });

    rows.forEach(function (r, i) {
      if (!r.dots) { return; }
      traces.push({
        type: 'scatter', mode: 'markers', cliponaxis: false,
        x: r.dots.map(function (d) { return d.x; }), y: r.dots.map(function () { return y(i); }),
        text: r.dots.map(function (d) { return d.hover; }), hovertemplate: '%{text}<extra></extra>',
        marker: { size: 10, color: C.blue, opacity: 0.85, line: { width: 1.5, color: C.surface } }
      });
    });

    // Invisible points along each bar so the tooltip opens anywhere on the row.
    var hx = [], hy = [], ht = [];
    rows.forEach(function (r, i) {
      if (r.dots) { return; }
      for (var k = 0; k <= 24; k++) { hx.push(r.lo + (r.hi - r.lo) * k / 24); hy.push(y(i)); ht.push(r.hover); }
    });
    traces.push({
      type: 'scatter', mode: 'markers', x: hx, y: hy, text: ht, hovertemplate: '%{text}<extra></extra>',
      marker: { size: 18, color: C.blue, opacity: 0 }
    });

    // Optional open-diamond overlay (used by the 12-bullpen ranking for all relievers).
    var ov = rows.map(function (r, i) { return { r: r, i: i }; }).filter(function (o) { return typeof o.r.overlayX === 'number'; });
    if (ov.length) {
      traces.push({
        type: 'scatter', mode: 'markers', cliponaxis: false,
        x: ov.map(function (o) { return o.r.overlayX; }),
        y: ov.map(function (o) { return y(o.i); }),
        text: ov.map(function (o) { return o.r.overlayHover || o.r.hover; }),
        hovertemplate: '%{text}<extra></extra>',
        marker: {
          symbol: 'diamond', size: 10, color: C.surface,
          line: { width: 2, color: ov.map(function (o) { return o.r.key ? C.blue : C.ink; }) }
        }
      });
    }

    var annotations = rows.map(function (r, i) {
      return r.text ? {
        x: r.est, y: y(i), text: '<b>' + r.text + '</b>', showarrow: false, yshift: opt.labelShift || 15,
        font: { size: 13, color: r.on ? C.blue : C.greyDark }
      } : null;
    }).filter(Boolean);

    return P.react(el, traces, baseLayout({
      xaxis: valueAxis(opt.axis, { range: opt.range, dtick: opt.dtick }),
      yaxis: {
        range: [-0.6, n - (opt.top || 0.4)], fixedrange: true, showgrid: false, zeroline: false, automargin: true, ticks: '',
        tickvals: rows.map(function (r, i) { return y(i); }),
        ticktext: rows.map(function (r) { var l = narrow() && r.short ? r.short : r.label; return (r.key ? '<b>' + l + '</b>' : l) + ' '; }),
        tickfont: { size: 13, color: C.ink }
      },
      shapes: (opt.shapes || []).map(function (f) { return f(y); }),
      annotations: annotations.concat((opt.notes || []).map(function (f) { return f(y); }))
    }), CONFIG);
  }

  function gapHover(title, r, unit) {
    var s = '<b>' + title + '</b><br>' + pts(r.estimate);
    if (r.bonf_m) {
      s += '<br>Bonferroni-adjusted 95% interval (' + r.bonf_m + ' tests): ' + range(r.bonf_low, r.bonf_high) +
        '<br>Adjusted ' + pval(r.p_adj);
    } else {
      s += '<br>95% interval: ' + range(r.ci95_low, r.ci95_high) + '<br>' + pval(r.p);
    }
    return s + '<br>' + num(r.n, 0) + ' ' + unit;
  }
  function gapTable(el, caption, rows) {
    var bonf = rows.some(function (o) { return !!o.r.bonf_m; });
    srTable(el, caption, ['Row', 'Estimate (points)', bonf ? 'Bonferroni-adjusted 95% interval' : '95% interval', bonf ? 'Adjusted p' : 'p-value', 'Sample'], rows.map(function (o) {
      var r = o.r;
      return [o.label, num(r.estimate, 1, true), bonf ? range(r.bonf_low, r.bonf_high) : range(r.ci95_low, r.ci95_high),
        bonf ? pval(r.p_adj) : pval(r.p), num(r.n, 0)];
    }));
  }

  /* ---------- Section 2: EDA (inside drawer-eda) ---------- */
  function drawInning() {
    var el = $('chart-inning');
    var all = D.eda.plot_e2_strike_change_by_inning;
    var tor = all.filter(function (r) { return r.group === 'Jays'; });
    var oth = all.filter(function (r) { return r.group !== 'Jays'; });
    var x = tor.map(function (r) { return r.inning; });
    function hover(name) {
      return function (r) {
        return '<b>' + name + ', inning ' + r.inning_label + '</b><br>' + pts(r.change) + ' vs. own normal<br>95% range ' +
          range(r.ci95_low, r.ci95_high) + '<br>' + num(r.pitches, 0) + ' pitches, ' + r.relief_share_pct.toFixed(0) + '% by relievers';
      };
    }
    function col(rows, k) { return rows.map(function (r) { return r[k]; }); }
    var last = tor.length - 1;
    var traces = [
      { type: 'scatter', mode: 'lines', x: x.concat(x.slice().reverse()), y: col(tor, 'ci95_high').concat(col(tor, 'ci95_low').reverse()), fill: 'toself', fillcolor: C.band, line: { width: 0 }, hoverinfo: 'skip' },
      { type: 'scatter', mode: 'lines+markers', x: x, y: col(oth, 'change'), line: { color: C.grey, width: 2, dash: 'dash' }, marker: { size: 8, color: C.grey, line: { width: 1.5, color: C.surface } }, text: oth.map(hover('Other teams')), hovertemplate: '%{text}<extra></extra>' },
      { type: 'scatter', mode: 'lines+markers', x: x, y: col(tor, 'change'), line: { color: C.blue, width: 2.5 }, marker: { size: 10, color: C.blue, line: { width: 2, color: C.surface } }, text: tor.map(hover('Toronto')), hovertemplate: '%{text}<extra></extra>' }
    ];
    var notes = tor.filter(function (r) { return r.inning >= 7 && !(narrow() && r.inning === 8); }).map(function (r) {
      return { x: r.inning, y: r.change, text: '<b>' + num(r.change, 1, true) + '</b>', showarrow: false, yshift: r.inning === 8 ? -22 : -17, font: { size: 13, color: C.blue } };
    });
    notes.push({ x: 9.15, y: tor[last].change, text: '<b>Toronto</b>', showarrow: false, xanchor: 'left', font: { size: 13, color: C.blue } });
    notes.push({ x: 9.15, y: oth[last].change, text: narrow() ? 'Others' : 'Other teams', showarrow: false, xanchor: 'left', font: { size: 13, color: C.greyDark } });
    notes.push({ x: 8, y: -11.5, text: 'mostly relievers', showarrow: false, yanchor: 'top', font: { size: 12.5, color: C.greyDark } });
    function seg(x0, y0, x1, y1) { return { type: 'line', x0: x0, y0: y0, x1: x1, y1: y1, line: { color: C.greyDark, width: 1.25 } }; }

    srTable(el, 'Strike-rate change by inning against own normal, percentage points', ['Inning', 'Toronto', 'Toronto 95% range', 'Other teams'], tor.map(function (r, i) {
      return [r.inning_label, num(r.change, 1, true), range(r.ci95_low, r.ci95_high), num(oth[i].change, 1, true)];
    }));
    return P.react(el, traces, baseLayout({
      margin: { l: 58, r: 8, t: 8, b: 46 },
      xaxis: { range: [0.7, narrow() ? 11.1 : 10.2], tickvals: x, ticktext: col(tor, 'inning_label'), showgrid: false, zeroline: false, fixedrange: true, tickfont: { size: 12.5 }, title: { text: 'Inning', font: { size: 13, color: C.greyDark }, standoff: 10 } },
      yaxis: valueAxis('Strike-rate change (percentage points)', { range: [-13.2, 9], dtick: 5 }),
      shapes: [seg(6.6, -11.3, 9.4, -11.3), seg(6.6, -11.6, 6.6, -11), seg(9.4, -11.6, 9.4, -11)],
      annotations: notes
    }), CONFIG);
  }

  function drawScreen() {
    var el = $('chart-screen');
    var src = D.eda.plot_e1_tested_gaps_bonf5;
    gapTable(el, 'Five staff measures, Toronto change minus other teams change', src.map(function (r) { return { label: r.label, r: r }; }));
    return intervalChart(el, src.map(function (r) {
      return { label: r.label, est: r.estimate, lo: r.bonf_low, hi: r.bonf_high, on: r.passes_bonferroni, text: r.passes_bonferroni ? num(r.estimate, 1, true) : '', hover: gapHover(r.label, r, 'pitches') };
    }), { axis: narrow() ? 'Toronto minus other teams (points)' : 'Toronto’s change minus the other teams’ change (percentage points)', range: [-8.8, 6.8], dtick: 2, labelShift: 18 });
  }

  /* ---------- Section 2: 12-bullpen ranking (inside drawer-ranking) ---------- */
  var showAllOverlay = false;

  function rankingRows() {
    return D.level0.plot_1_bullpen_ranking.map(function (r) {
      return {
        team: r.team,
        n: r.pitches,
        est: r.change,
        lo: r.change - r.half_95,
        hi: r.change + r.half_95,
        nAll: r.pitches_all_relievers,
        estAll: r.change_all_relievers
      };
    }).sort(function (a, b) { return a.est - b.est; });
  }
  function writeRank() {
    var rows = rankingRows();
    var tor = rows.filter(function (r) { return r.team === 'TOR'; })[0];
    var upMain = rows.filter(function (r) { return r.est > 0; }).length;
    var upAll = rows.filter(function (r) { return r.estAll > 0; }).length;
    document.querySelectorAll('[data-overlay-legend], [data-overlay-note]').forEach(function (n) { n.hidden = !showAllOverlay; });
    $('rank-value').textContent = '#1 of ' + rows.length;
    $('rank-text').textContent = showAllOverlay
      ? 'Main rule: Toronto ' + pts(tor.est) + ' (' + num(tor.n, 0) + ' pitches; ' + upMain + ' of 12 positive). All relievers (open diamonds): Toronto ' + pts(tor.estAll) + ' (' + num(tor.nAll, 0) + ' pitches; still #1 drop; ' + upAll + ' of 12 positive).'
      : 'Main rule: Toronto ' + pts(tor.est) + ' vs. its own regular season across all innings (' + num(tor.n, 0) + ' pitches). ' + upMain + ' of ' + rows.length + ' bullpens went the other way and drew more chases.';
  }
  function drawRanking() {
    var el = $('chart-ranking');
    var rows = rankingRows();
    srTable(el, 'Change in adjusted chase rate against own regular season across all innings, percentage points',
      ['Rank (main)', 'Bullpen', 'Main rule', 'Main 95% range', 'Main pitches', 'All relievers', 'All-reliever pitches'],
      rows.map(function (r, i) {
        return [i + 1, r.team, num(r.est, 1, true), range(r.lo, r.hi), num(r.n, 0), num(r.estAll, 1, true), num(r.nAll, 0)];
      }));
    return intervalChart(el, rows.map(function (r, i) {
      var tor = r.team === 'TOR';
      var baseTip = '<b>' + r.team + ', #' + (i + 1) + ' of ' + rows.length + ' (main rule)</b><br>' +
        'Main rule: ' + pts(r.est) + ' (95% range ' + range(r.lo, r.hi) + ', ' + num(r.n, 0) + ' pitches)';
      var bothTip = baseTip + '<br>All relievers: ' + pts(r.estAll) + ' (' + num(r.nAll, 0) + ' pitches)';
      return {
        label: r.team + ' (' + r.n + ')', key: tor, on: tor, solid: true,
        est: r.est, lo: r.lo, hi: r.hi, text: tor ? num(r.est, 1, true) : '',
        hover: showAllOverlay ? bothTip : baseTip,
        overlayX: showAllOverlay ? r.estAll : null,
        overlayHover: bothTip
      };
    }), { axis: narrow() ? 'Change in chase rate (points)' : 'Change in adjusted chase rate vs. own regular season (percentage points)', range: [-10.5, 16.8], dtick: 5, top: 0.05, dot: 11, labelShift: 14 });
  }

  /* ---------- Section 2: Where it happened (default visible) & Robustness checks (drawer) ---------- */
  function drawWhere() {
    var el = $('chart-where');
    var names = {
      'Innings 1-6': ['Innings 1–6'], '7th inning on': ['7th inning on'],
      '7th on: fastballs & cutters': ['7th on: fastballs and cutters', 'Fastballs, cutters'],
      '7th on: breaking & offspeed': ['7th on: breaking and offspeed', 'Breaking, offspeed'],
      '7th on: 0-4 in. outside': ['7th on: 0–4 in. outside', '0–4 in. outside'],
      '7th on: 4-9 in. outside': ['7th on: 4–9 in. outside', '4–9 in. outside'],
      '7th on: 9+ in. outside': ['7th on: 9+ in. outside', '9+ in. outside']
    };
    var src = D.level1.plot_3_where_it_happened_bonf7;
    gapTable(el, 'Adjusted chase, Toronto minus other bullpens', src.map(function (r) { return { label: r.label, r: r }; }));
    return intervalChart(el, src.map(function (r) {
      var nm = names[r.label];
      return {
        label: nm[0] + ' (' + r.n + ')', short: (nm[1] || nm[0]) + ' (' + r.n + ')', est: r.estimate, lo: r.bonf_low, hi: r.bonf_high,
        on: r.passes_bonferroni, text: r.passes_bonferroni ? num(r.estimate, 1, true) : '', hover: gapHover(nm[0], r, 'pitches outside the zone')
      };
    }), {
      axis: narrow() ? 'Toronto minus others (points)' : 'Adjusted chase, Toronto minus other bullpens (percentage points)', range: [-27, 15], dtick: narrow() ? 10 : 5,
      shapes: [function (y) { return { type: 'line', xref: 'paper', x0: 0, x1: 1, y0: y(1) - 0.5, y1: y(1) - 0.5, line: { color: C.rule, width: 1 } }; }]
    });
  }

  function drawChecks() {
    var el = $('chart-checks');
    var rc = D.level1.robustness_checks, am = D.level1.additive_model_checks, loo = D.level1.leave_one_reliever_out;
    var main = find(D.level1.plot_3_where_it_happened_bonf7, '7th inning on').estimate;
    var mainBreaking = find(D.level1.plot_3_where_it_happened_bonf7, '7th on: breaking & offspeed').estimate;
    var plan = [
      [find(rc, 'Odd-numbered Jays games only'), 'Odd-numbered games', 'Odd games'],
      [find(rc, 'Even-numbered Jays games only'), 'Even-numbered games', 'Even games'],
      [find(rc, 'Against NYY only'), 'NYY series only', 'NYY only'],
      [find(rc, 'Against SEA only'), 'SEA series only', 'SEA only'],
      [find(rc, 'Against LAD only'), 'LAD series only', 'LAD only'],
      [find(rc, 'Compared only with pitchers facing the same lineups'), 'Peers facing the same lineups', 'Same lineups'],
      null,
      [find(am, 'Late adjusted chase, additive model (check)'), 'Simpler additive model', 'Additive model'],
      [find(am, 'Late breaking & offspeed, additive model (check)'), 'Additive, breaking and offspeed', 'Additive, breaking']
    ];
    var rows = plan.map(function (o) {
      if (!o) {
        return {
          label: 'One reliever left out (8 estimates)', short: 'One arm out (8)', est: loo.min_pts, lo: loo.min_pts, hi: loo.max_pts,
          dots: loo.by_reliever.map(function (d) { return { x: d.estimate_pts, hover: '<b>Without ' + d.left_out.split(',')[0] + '</b><br>' + pts(d.estimate_pts) + ', ' + pval(d.p) }; })
        };
      }
      var r = o[0];
      return { label: o[1] + ' (' + r.n + ')', short: o[2] + ' (' + r.n + ')', est: r.estimate, lo: r.ci95_low, hi: r.ci95_high, on: r.ci95_high < 0 || r.ci95_low > 0, hover: gapHover(o[1], r, 'pitches outside the zone') };
    });
    gapTable(el, 'Robustness checks on the late adjusted chase gap', plan.filter(Boolean).map(function (o) { return { label: o[1], r: o[0] }; }));
    $(el.id + '-table').querySelector('tbody').insertAdjacentHTML('beforeend', '<tr><td>One reliever left out, eight estimates</td><td>' + range(loo.min_pts, loo.max_pts) + '</td><td colspan="3">Largest ' + pval(loo.largest_p) + '</td></tr>');
    function ref(x, a, b) {
      return function (y) { return { type: 'line', layer: 'between', x0: x, x1: x, y0: y(a) + 0.5, y1: y(b) - 0.5, line: { color: C.greyDark, width: 1.25, dash: 'dot' } }; };
    }
    return intervalChart(el, rows, {
      axis: narrow() ? 'Toronto minus others (points)' : 'Late adjusted chase, Toronto minus comparison (percentage points)', range: [-20, 3], dtick: 5,
      shapes: [ref(main, 0, 7), ref(mainBreaking, 8, 8)]
    });
  }

  /* ---------- Section 2: luck histogram (inside drawer-checks) ---------- */
  function drawLuck() {
    var el = $('chart-luck');
    var L = D.level1.plot_2_luck_check, bins = L.histogram_40bins;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Histogram of ' + num(L.regular_season_18game_windows, 0) + ' regular-season 18-game stretches. Toronto’s change of ' + num(L.jays_postseason_drift_pts, 1) + ' points sits in the lowest ' + L.share_as_low_pct.toFixed(1) + '%.');
    var top = Math.max.apply(null, bins.map(function (b) { return b.count; })) * 1.07;
    return P.react(el, [{
      type: 'bar', x: bins.map(function (b) { return (b.left + b.right) / 2; }), y: bins.map(function (b) { return b.count; }),
      width: bins.map(function (b) { return (b.right - b.left) * 0.88; }), marker: { color: bins.map(function (b) { return b.in_tail ? C.blue : C.bar; }) },
      text: bins.map(function (b) { return '<b>' + range(b.left, b.right) + ' pts</b><br>' + num(b.count, 0) + ' stretches' + (b.in_tail ? ', at least as low as Toronto' : ''); }),
      textposition: 'none', hovertemplate: '%{text}<extra></extra>'
    }], baseLayout({
      margin: { l: 54, r: 8, t: 8, b: 46 }, hovermode: 'x', bargap: 0,
      xaxis: valueAxis(narrow() ? 'Change in chase rate (points)' : 'Change in bullpen chase rate (percentage points)', { range: [-6.2, 7.3], dtick: 2, showgrid: false, zeroline: false, hoverformat: '.1f' }),
      yaxis: valueAxis('18-game stretches', { range: [0, top], dtick: 100, zerolinewidth: 1, zerolinecolor: C.rule }),
      shapes: [{ type: 'line', x0: L.jays_postseason_drift_pts, x1: L.jays_postseason_drift_pts, y0: 0, y1: top, line: { color: C.blue, width: 2 } }],
      annotations: [{ x: L.jays_postseason_drift_pts, y: top, text: '<b>Toronto ' + num(L.jays_postseason_drift_pts, 1) + '</b>', showarrow: false, xanchor: 'left', yanchor: 'top', xshift: 5, font: { size: 13, color: C.blue } }]
    }), CONFIG);
  }

  /* ---------- Section 3, left: counts and runs ---------- */
  function drawCounts() {
    var el = $('chart-counts');
    var names = {
      'Share of pitches: breaking/offspeed outside the zone': ['Breaking/offspeed outside the zone', 'Chase pitches', 'late relief pitches'],
      'Even count turned into falling behind': ['Ball at an even count', 'Even-count ball', 'late even-count pitches'],
      'Plate appearances reaching three balls': ['Reached three balls', 'Three balls', 'late plate appearances']
    };
    var src = D.level2_and_3.plot_4_level3_bonf3;
    gapTable(el, 'Pitch usage and count measures, Toronto minus other bullpens', src.map(function (r) { return { label: names[r.label][0], r: r }; }));
    return intervalChart(el, src.map(function (r) {
      var nm = names[r.label];
      return { label: nm[0] + ' (' + r.n + ')', short: nm[1] + ' (' + r.n + ')', est: r.estimate, lo: r.bonf_low, hi: r.bonf_high, on: r.passes_bonferroni, text: num(r.estimate, 1, true), hover: gapHover(nm[0], r, nm[2]) };
    }), { axis: narrow() ? 'Toronto minus others (points)' : 'Toronto minus the other 11 bullpens (percentage points)', range: [-3.6, 18.4], dtick: 5, labelShift: 17 });
  }

  function writeRuns() {
    var names = {
      'All relief pitches': 'All relief pitches', 'Outside the zone, 7th on': 'Late, outside the zone',
      'Two-strike breaking balls, 7th on': 'Late two-strike breaking balls', 'same, without home runs': 'Same, without home runs'
    };
    $('table-runs').querySelector('tbody').innerHTML = D.level2_and_3.run_breakdown.map(function (r, i) {
      return '<tr' + (i === 0 ? ' class="is-key"' : '') + '><th scope="row">' + names[r.pitches_group] + ' (' + num(r.n, 0) + ')</th><td>' +
        [num(r.jays_gap, 2, true), num(r.others_scaled, 2, true), num(r.difference, 2, true), num(r.ci95_low, 2, true) + ' to ' + num(r.ci95_high, 2, true), r.p.toFixed(2)].join('</td><td>') + '</td></tr>';
    }).join('');
  }

  /* ---------- Section 3, right: pitch map ---------- */
  var PITCHES = D ? D.conclusions_and_tools.conclusion_3.pitch_locations_22_pitches : [];
  var mapFilter = { pitcher: '', type: '' };
  var TYPE = { SL: 'Slider', CU: 'Curveball' };
  var RESULT = { home_run: 'Home run', strikeout: 'Strikeout', field_out: 'Field out' };
  var MONTH = { '10': 'Oct', '11': 'Nov' };

  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length / 2;
    return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2;
  }
  function ordinal(n) {
    var t = n % 100;
    return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }
  function shownPitches() {
    return PITCHES.filter(function (p) {
      return (!mapFilter.pitcher || p.player_name === mapFilter.pitcher) && (!mapFilter.type || p.pitch_type === mapFilter.type);
    });
  }
  function writeMapStatus() {
    var rows = shownPitches();
    var hr = rows.filter(function (p) { return p.outcome_group === 'home_run'; });
    var ok = rows.filter(function (p) { return p.outcome_group !== 'home_run'; });
    function heart(a) { return a.filter(function (p) { return p.in_heart; }).length; }
    var parts = [];
    if (hr.length) { parts.push(heart(hr) + ' of ' + hr.length + (hr.length === 1 ? ' home run' : ' home runs')); }
    if (ok.length) { parts.push(heart(ok) + ' of ' + ok.length + ' that worked'); }
    $('map-status').textContent = rows.length
      ? 'Showing ' + rows.length + ' of ' + PITCHES.length + ' pitches. Over the heart: ' + parts.join(', ') + '.'
      : 'No pitches match. Choose another pitcher or pitch type.';
  }
  function drawMap() {
    var el = $('chart-map');
    var rows = shownPitches();
    var half = D.meta.strike_zone_rule_ft.plate_x_half_width;
    var top = median(PITCHES.map(function (p) { return p.sz_top; })), bot = median(PITCHES.map(function (p) { return p.sz_bot; }));
    function group(keep, color, filled, size) {
      var g = rows.filter(keep);
      return {
        type: 'scatter', mode: 'markers', x: g.map(function (p) { return p.plate_x; }), y: g.map(function (p) { return p.plate_z; }),
        marker: {
          size: g.map(function (p) { return p.pitch_type === 'CU' ? size - 1 : size; }), symbol: g.map(function (p) { return p.pitch_type === 'CU' ? 'diamond' : 'circle'; }),
          color: filled ? color : 'rgba(255,255,255,0.85)', line: { width: 2, color: filled ? C.surface : color }, opacity: 1
        },
        text: g.map(function (p) {
          var d = p.game_date.split('-');
          return '<b>' + RESULT[p.result] + ', ' + p.player_name.split(',')[0] + ' ' + TYPE[p.pitch_type].toLowerCase() + '</b><br>' +
            MONTH[d[1]] + ' ' + Number(d[2]) + ' vs. ' + p.opponent + ', ' + ordinal(p.inning) + ' inning, ' + p.count + ' count<br>' +
            'Location: ' + num(p.plate_x, 2, true) + ' ft across, ' + num(p.plate_z, 2) + ' ft high (' + p.attack_zone + ')<br>' +
            'Sideways break: ' + num(p.sideways_break_in, 1) + ' in. (normal ' + num(p.normal_sideways_break_in, 1) + ')<br>' +
            'This hitter’s zone: ' + num(p.sz_bot, 2) + ' to ' + num(p.sz_top, 2) + ' ft';
        }),
        hovertemplate: '%{text}<extra></extra>'
      };
    }
    function isHr(p) { return p.outcome_group === 'home_run'; }
    srTable(el, 'Pitches shown on the map', ['Outcome', 'Pitcher', 'Pitch', 'Date', 'Count', 'Attack zone', 'Across (ft)', 'Height (ft)'], rows.map(function (p) {
      return [RESULT[p.result], p.player_name, TYPE[p.pitch_type], p.game_date, p.count, p.attack_zone, num(p.plate_x, 2), num(p.plate_z, 2)];
    }));
    return P.react(el, [
      group(function (p) { return !isHr(p) && !p.in_heart; }, C.blue, false, 14),
      group(function (p) { return !isHr(p) && p.in_heart; }, C.blue, true, 16),
      group(isHr, C.alert, true, 18)
    ], baseLayout({
      margin: { l: 50, r: 8, t: 6, b: 46 }, hoverdistance: 16,
      xaxis: valueAxis('Distance from middle of plate (ft)', { range: [-1.75, 1.75], dtick: 0.5, zeroline: false, showgrid: false, showline: true, linecolor: C.rule, constrain: 'domain', tickformat: '.1f' }),
      yaxis: valueAxis('Height (ft)', { range: [0.45, 3.75], dtick: 0.5, zeroline: false, showgrid: false, showline: true, linecolor: C.rule, scaleanchor: 'x', scaleratio: 1, constrain: 'domain', tickformat: '.1f' }),
      shapes: [{ type: 'rect', layer: 'between', x0: -half, x1: half, y0: bot, y1: top, line: { color: C.greyDark, width: 2 }, fillcolor: 'rgba(237,243,248,0.7)' }],
      annotations: [{ x: -half, y: top, text: 'Strike zone', showarrow: false, xanchor: 'left', yanchor: 'bottom', font: { size: 12.5, color: C.greyDark } }]
    }), CONFIG);
  }

  /* ---------- Controls & lazy drawer rendering ---------- */
  function press(group, button) {
    group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
  }
  function onPress(group, fn) {
    if (!group) { return; }
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b && b.getAttribute('aria-pressed') !== 'true') { press(group, b); fn(b); }
    });
  }

  var DRAW = {
    'chart-inning': drawInning, 'chart-screen': drawScreen, 'chart-ranking': drawRanking,
    'chart-where': drawWhere, 'chart-checks': drawChecks, 'chart-luck': drawLuck,
    'chart-counts': drawCounts, 'chart-map': drawMap
  };
  var drawn = {};
  var edaView = 'inning';

  function draw(id) {
    if (!P || !shown(id)) { return Promise.resolve(); }
    drawn[id] = true;
    return Promise.resolve(DRAW[id]());
  }
  function reveal(id) {
    if (!P || !shown(id)) { return; }
    (drawn[id] ? Promise.resolve() : draw(id)).then(function () {
      if (shown(id)) { P.Plots.resize($(id)); }
    });
  }
  function onOpen(drawerId, idsFn) {
    var d = $(drawerId);
    if (!d) { return; }
    d.addEventListener('toggle', function () {
      if (!this.open) { return; }
      window.requestAnimationFrame(function () { idsFn().forEach(reveal); });
    });
  }

  function start() {
    var ids = Object.keys(DRAW);
    if (!D) {
      ids.forEach(function (id) { message($(id), 'Data file not found. Keep the data folder next to index.html, then reload.'); });
      return;
    }

    document.querySelectorAll('[data-tabs]').forEach(function (group) {
      var card = $(group.dataset.tabs);
      onPress(group, function (b) {
        if (group.dataset.tabs === 'card-eda') { edaView = b.dataset.show; }
        card.querySelectorAll('[data-view]').forEach(function (n) { n.hidden = n.dataset.view !== b.dataset.show; });
        card.querySelectorAll('.chart[data-view="' + b.dataset.show + '"]').forEach(function (n) { reveal(n.id); });
      });
    });

    onPress($('ranking-rule'), function (b) {
      showAllOverlay = b.dataset.overlay === 'true';
      writeRank();
      if (shown('chart-ranking')) { draw('chart-ranking'); } else { drawn['chart-ranking'] = false; }
    });
    onPress($('filter-pitcher'), function (b) { mapFilter.pitcher = b.dataset.value; writeMapStatus(); draw('chart-map'); });
    onPress($('filter-type'), function (b) { mapFilter.type = b.dataset.value; writeMapStatus(); draw('chart-map'); });

    onOpen('drawer-ranking', function () { return ['chart-ranking']; });
    onOpen('drawer-eda', function () { return [edaView === 'screen' ? 'chart-screen' : 'chart-inning']; });
    onOpen('drawer-checks', function () { return ['chart-checks', 'chart-luck']; });

    writeRank();
    writeRuns();
    writeMapStatus();

    if (!P) {
      ids.forEach(function (id) { message($(id), 'Charts need an internet connection to load Plotly. Connect, then reload this page.'); });
      return;
    }
    ids.filter(shown).forEach(draw);

    function redraw() {
      ids.forEach(function (id) {
        if (shown(id)) { draw(id); } else { drawn[id] = false; }
      });
    }
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(redraw); }
    var mq = window.matchMedia('(max-width: 640px)');
    if (mq.addEventListener) { mq.addEventListener('change', redraw); }
  }

  window.BriefCharts = {
    C: C, CONFIG: CONFIG, $: $, narrow: narrow, shown: shown, num: num, pts: pts, esc: esc, ordinal: ordinal, month: MONTH,
    message: message, srTable: srTable, baseLayout: baseLayout, valueAxis: valueAxis, press: press, onPress: onPress
  };

  start();
}());
