/* charts_tools.js
   Section 4 (post-game review, advance scouting card) and Section 5 (audit drawers).
   Plain script. Loads after charts_findings.js and reads window.DASHBOARD_DATA. */
(function () {
  'use strict';

  var D = window.DASHBOARD_DATA;
  var P = window.Plotly;
  var B = window.BriefCharts;
  var C = B.C, $ = B.$, num = B.num;

  var CHARTS = ['chart-own', 'chart-peer', 'chart-hitter', 'chart-roc', 'chart-calibration'];
  if (!D) {
    CHARTS.forEach(function (id) { B.message($(id), 'Data file not found. Keep the data folder next to index.html, then reload.'); });
    return;
  }

  var TOOL1 = D.conclusions_and_tools.tool_1_postgame_review_sheets;
  var TOOL2 = D.conclusions_and_tools.tool_2_advance_scouting_cards;
  var RUN = D.conclusions_and_tools.conclusion_1.plot_5_running_gap_18games;
  var MODEL = D.model_check;

  var state = { game: TOOL1.default_game, view: 'own', hitter: 0 };

  function col(rows, key) { return rows.map(function (r) { return r[key]; }); }
  function day(iso) { var d = iso.split('-'); return B.month[d[1]] + ' ' + Number(d[2]); }
  function minus(s) { return String(s).replace(/-/g, '−'); }
  function line(x0, y0, x1, y1, color, width, dash) {
    return { type: 'line', layer: 'between', x0: x0, y0: y0, x1: x1, y1: y1, line: { color: color, width: width, dash: dash || 'solid' } };
  }
  function sheetRow(sheet, indicatorName) {
    return sheet.rows.filter(function (o) { return o.indicator === indicatorName; })[0];
  }

  /* ---------- Post-game review ---------- */
  function seriesMarks(top, bottom) {
    var shapes = [], notes = [], seen = {};
    RUN.forEach(function (r) {
      if (seen[r.series_short]) { return; }
      seen[r.series_short] = true;
      if (r.game > 1) { shapes.push(line(r.game - 0.5, bottom, r.game - 0.5, top, C.rule, 1)); }
      notes.push({ x: r.game - 0.4, y: top, text: B.narrow() ? r.series_short : r.series_short + ' vs ' + r.opponent, showarrow: false, xanchor: 'left', yanchor: 'top', font: { size: 12.5, color: C.muted } });
    });
    return { shapes: shapes, notes: notes };
  }
  function gameAxis() {
    return {
      range: [0, B.narrow() ? 26.5 : 21.6], tickvals: col(RUN, 'game'), ticktext: RUN.map(function (r) { return B.narrow() && r.game % 3 ? '' : String(r.game); }),
      showgrid: false, zeroline: false, fixedrange: true, tickangle: 0, tickfont: { size: 12.5 }, title: { text: 'Toronto postseason game', font: { size: 13, color: C.greyDark }, standoff: 10 }
    };
  }
  function selected() { return RUN[state.game - 1]; }

  function drawOwn() {
    var el = $('chart-own'), last = RUN[RUN.length - 1], s = selected(), top = 142;
    var x = [0].concat(col(RUN, 'game')), act = [0].concat(col(RUN, 'cum_actual_chases')), exp = [0].concat(col(RUN, 'cum_expected_chases_own'));
    var tip = [''].concat(RUN.map(function (r) {
      return '<b>Through Game ' + r.game + ', ' + r.series_game_label + '</b><br>' + r.cum_actual_chases + ' actual chases<br>' + num(r.cum_expected_chases_own, 1) + ' expected<br>' + num(r.pitches_so_far, 0) + ' pitches outside the zone';
    }));
    var m = seriesMarks(top, 0);
    B.srTable(el, 'Cumulative late chases, actual and expected', ['Game', 'Actual', 'Expected', 'Pitches so far'], RUN.map(function (r) { return [r.game + ', ' + r.series_game_label, r.cum_actual_chases, num(r.cum_expected_chases_own, 1), r.pitches_so_far]; }));
    return P.react(el, [
      { type: 'scatter', mode: 'lines', x: x, y: act, line: { color: C.blue, width: 2.5 }, text: tip, hovertemplate: '%{text}<extra></extra>' },
      { type: 'scatter', mode: 'lines', x: x, y: exp, fill: 'tonexty', fillcolor: C.band, line: { color: C.greyDark, width: 2, dash: 'dash' }, hoverinfo: 'skip' },
      { type: 'scatter', mode: 'markers', x: [s.game, s.game], y: [s.cum_actual_chases, s.cum_expected_chases_own], hoverinfo: 'skip', marker: { size: 12, color: [C.blue, C.surface], line: { width: 2, color: [C.surface, C.greyDark] } } }
    ], B.baseLayout({
      margin: { l: 50, r: 6, t: 6, b: 46 }, hovermode: 'x', hoverdistance: 40,
      xaxis: gameAxis(), yaxis: B.valueAxis('Chases, total so far', { range: [0, top], dtick: 25, zerolinewidth: 1, zerolinecolor: C.rule }),
      shapes: m.shapes.concat([line(s.game, 0, s.game, 127, C.greyDark, 1, 'dot')]),
      annotations: m.notes.concat([
        { x: 18.3, y: last.cum_expected_chases_own, text: 'Expected ' + num(last.cum_expected_chases_own, 0), showarrow: false, xanchor: 'left', font: { size: 13, color: C.greyDark } },
        { x: 18.3, y: last.cum_actual_chases, text: '<b>Actual ' + last.cum_actual_chases + '</b>', showarrow: false, xanchor: 'left', font: { size: 13, color: C.blue } }
      ])
    }), B.CONFIG);
  }

  function drawPeer() {
    var el = $('chart-peer'), last = RUN[RUN.length - 1], s = selected(), top = 2;
    var m = seriesMarks(top, -13);
    B.srTable(el, 'Cumulative late chase gap to the other bullpens, percentage points', ['Game', 'Gap', 'Pitches so far'], RUN.map(function (r) { return [r.game + ', ' + r.series_game_label, num(r.vs_other_bullpens_gap_pts, 1, true), r.pitches_so_far]; }));
    return P.react(el, [
      {
        type: 'scatter', mode: 'lines+markers', x: col(RUN, 'game'), y: col(RUN, 'vs_other_bullpens_gap_pts'), line: { color: C.blue, width: 2.5 },
        marker: { opacity: 1, size: RUN.map(function (r) { return r.game === s.game ? 14 : 8; }), color: C.blue, line: { width: 2, color: C.surface } },
        text: RUN.map(function (r) { return '<b>Through Game ' + r.game + ', ' + r.series_game_label + '</b><br>' + B.pts(r.vs_other_bullpens_gap_pts) + ' vs. the other bullpens<br>' + num(r.pitches_so_far, 0) + ' pitches outside the zone'; }),
        hovertemplate: '%{text}<extra></extra>'
      }
    ], B.baseLayout({
      margin: { l: 50, r: 6, t: 6, b: 46 }, hovermode: 'x', hoverdistance: 40,
      xaxis: gameAxis(), yaxis: B.valueAxis(B.narrow() ? 'Gap so far (points)' : 'Gap so far (percentage points)', { range: [-13, top], tickvals: [-12, -9, -6, -3, 0] }),
      shapes: m.shapes.concat([line(s.game, -13, s.game, 0, C.greyDark, 1, 'dot')]),
      annotations: m.notes.concat([{ x: 18.4, y: last.vs_other_bullpens_gap_pts, text: '<b>' + num(last.vs_other_bullpens_gap_pts, 1) + '</b>', showarrow: false, xanchor: 'left', font: { size: 13, color: C.blue } }])
    }), B.CONFIG);
  }

  var INDICATOR = {
    'Chases on breaking/offspeed outside the zone': 'Chases, breaking/offspeed',
    'Chases on fastballs/cutters outside the zone': 'Chases, fastballs/cutters',
    'Strikes': 'Strikes',
    'Balls thrown at an even count': 'Balls at an even count',
    'Plate appearances reaching three balls': 'Three-ball plate appearances',
    'Walks per plate appearance': 'Walks',
    'Mean expected wOBA on contact': 'Expected wOBA on contact, mean'
  };
  function writeReview() {
    var sheet = TOOL1.games_1_to_18[state.game - 1], r = selected();
    $('review-game').value = String(state.game);
    $('review-prev').disabled = state.game === 1;
    $('review-next').disabled = state.game === RUN.length;
    $('review-span').textContent = state.game === 1 ? 'Postseason so far (Game 1)' : 'Postseason so far (Games 1–' + state.game + ')';
    $('table-review').querySelector('tbody').innerHTML = sheet.rows.map(function (o) {
      return '<tr><th scope="row">' + INDICATOR[o.indicator] + '</th>' + [
        [o.game_obs], [o.game_exp], [num(o.game_n, 0), 'n'], [o.so_far_obs], [o.so_far_exp], [num(o.so_far_n, 0), 'n'], [minus(o.so_far_gap)]
      ].map(function (c) { return '<td' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + B.esc(c[0]) + '</td>'; }).join('') + '</tr>';
    }).join('');

    // Compact dynamic snapshot right beside the trend chart
    var rowSec = sheetRow(sheet, 'Chases on breaking/offspeed outside the zone');
    var rowStr = sheetRow(sheet, 'Strikes');
    var row3b = sheetRow(sheet, 'Plate appearances reaching three balls');

    if (state.view === 'own') {
      $('snap-cum-label').textContent = 'Through Game ' + r.game + ' (' + r.series_game_label + ') · own baseline';
      $('snap-cum-val').textContent = r.cum_actual_chases + ' actual vs. ' + num(r.cum_expected_chases_own, 1) + ' expected chases';
      $('snap-cum-sub').textContent = B.pts(r.own_baseline_gap_pts) + ' vs. pitchers’ own regular season · ' + num(r.pitches_so_far, 0) + ' late outside pitches';
    } else {
      $('snap-cum-label').textContent = 'Through Game ' + r.game + ' (' + r.series_game_label + ') · peer hindsight';
      $('snap-cum-val').textContent = B.pts(r.vs_other_bullpens_gap_pts) + ' vs. other playoff bullpens';
      $('snap-cum-sub').textContent = 'Full-postseason peer benchmark · ' + num(r.pitches_so_far, 0) + ' late outside pitches';
    }

    $('snap-sec-val').textContent = rowSec.game_n
      ? rowSec.game_obs + ' actual vs. ' + rowSec.game_exp + ' expected'
      : 'No late pitches outside the zone';
    $('snap-sec-sub').textContent = rowSec.game_n
      ? num(rowSec.game_n, 0) + ' pitches this game · cumulative ' + minus(rowSec.so_far_gap)
      : 'Cumulative through Game ' + r.game + ': ' + minus(rowSec.so_far_gap);

    $('snap-cnt-val').textContent = (rowStr.game_n ? rowStr.game_obs + ' / ' + rowStr.game_exp + ' strikes' : '0 late pitches') +
      ' · ' + (row3b.game_n ? row3b.game_obs + ' / ' + row3b.game_exp + ' three-ball PAs' : '0 late PAs');
    $('snap-cnt-sub').textContent = num(rowStr.game_n, 0) + ' late relief pitches · ' + num(row3b.game_n, 0) + ' completed late PAs (actual / exp.)';
  }
  function setGame(g) {
    state.game = Math.min(RUN.length, Math.max(1, g));
    writeReview();
    redrawIfShown('chart-own');
    redrawIfShown('chart-peer');
  }

  /* ---------- Advance scouting card ---------- */
  var HITTERS = TOOL2.top8_opposing_hitters;
  function hitterName(h) { return h.label + ' (' + h.team + ')'; }
  function hitterButtons(box, featured) {
    box.innerHTML = HITTERS.map(function (h, i) {
      if (h.is_notebook_featured_card !== featured) { return ''; }
      return '<button type="button" data-hitter="' + i + '" aria-pressed="' + (i === state.hitter) + '"' + (featured ? '' : ' aria-label="' + B.esc(hitterName(h)) + '"') + '>' +
        B.esc(featured ? hitterName(h) : h.label.replace('Hitter ', '')) + '</button>';
    }).join('');
  }
  function writeHitter() {
    var h = HITTERS[state.hitter];
    $('hitter-status').textContent = hitterName(h) + ': chase habit ' + B.pts(h.habit_vs_league_pts) + ' vs. league, ' + B.ordinal(h.habit_percentile) +
      ' percentile, ' + h.late_pa_vs_jays + ' late plate appearances vs. Toronto';
  }
  var BAND = { '0 to <4 in.': '0–4 in.', '4 to <9 in.': '4–9 in.', '9+ in.': '9+ in.' };
  var GROUP = { 'Breaking or offspeed': ['Breaking/offspeed', 'Breaking'], 'Fastball or cutter': ['Fastball/cutter', 'Fastball'] };
  function drawHitter() {
    var el = $('chart-hitter'), h = HITTERS[state.hitter], small = B.narrow();
    var rows = [{ label: small ? 'All outside' : 'All pitches outside the zone', pct: h.all_outside.pct, swings: h.all_outside.swings, seen: h.all_outside.seen, league: TOOL2.league_benchmark.all_outside_pct }]
      .concat(h.cells.map(function (c) {
        return { label: GROUP[c.pitch_group][small ? 1 : 0] + ', ' + BAND[c.distance_band] + (small ? '' : ' outside'), pct: c.pct, swings: c.swings, seen: c.seen, league: c.league_pct };
      }));
    var n = rows.length, y = rows.map(function (r, i) { return n - 1 - i; });
    var tip = rows.map(function (r) {
      return '<b>' + r.label + '</b><br>' + h.label + ': ' + num(r.pct, 1) + '% (' + r.swings + ' of ' + num(r.seen, 0) + ')<br>League: ' + num(r.league, 1) + '%';
    });
    function column(x, head, values, bold, color) {
      return [{ text: head, yref: 'paper', y: 1, yanchor: 'bottom', font: { size: 12.5, color: C.greyDark } }].concat(values.map(function (v, i) {
        return { text: bold ? '<b>' + v + '</b>' : v, y: y[i], font: { size: 13, color: color } };
      })).map(function (a) { a.xref = 'paper'; a.x = 1; a.xshift = x; a.xanchor = 'right'; a.showarrow = false; return a; });
    }
    B.srTable(el, h.label + ' swing rate outside the zone against league average', ['Pitches', 'Hitter', 'Swings', 'Pitches seen', 'League'], rows.map(function (r) { return [r.label, num(r.pct, 1) + '%', r.swings, r.seen, num(r.league, 1) + '%']; }));
    return P.react(el, [
      { type: 'scatter', mode: 'markers', x: col(rows, 'league'), y: y, text: tip, hovertemplate: '%{text}<extra></extra>', marker: { symbol: 'line-ns', size: 17, line: { width: 3, color: C.greyDark } } },
      { type: 'scatter', mode: 'markers', x: col(rows, 'pct'), y: y, text: tip, hovertemplate: '%{text}<extra></extra>', cliponaxis: false, marker: { size: 14, color: C.blue, line: { width: 2, color: C.surface } } }
    ], B.baseLayout({
      margin: { l: 10, r: small ? 92 : 112, t: 22, b: 46 }, hoverdistance: 40,
      xaxis: B.valueAxis('Swing rate outside the zone', { range: [-1.5, 68], dtick: small ? 20 : 10, ticksuffix: '%', zerolinewidth: 1, zerolinecolor: C.rule }),
      yaxis: {
        range: [-0.6, n - 0.4], fixedrange: true, showgrid: false, zeroline: false, automargin: true, ticks: '', tickvals: y,
        ticktext: rows.map(function (r, i) { var t = r.label + (small ? '' : ' (' + num(r.seen, 0) + ')'); return (i ? t : '<b>' + t + '</b>') + ' '; }), tickfont: { size: 13, color: C.ink }
      },
      shapes: rows.map(function (r, i) { return line(r.league, y[i], r.pct, y[i], C.grey, 3); })
        .concat([0.5, 3.5].map(function (k) { return { type: 'line', xref: 'paper', x0: 0, x1: 1, y0: n - 1 - k, y1: n - 1 - k, line: { color: C.rule, width: 1 } }; })),
      annotations: column(small ? 46 : 58, 'Hitter', rows.map(function (r) { return num(r.pct, 1) + '%'; }), true, C.blue)
        .concat(column(small ? 90 : 110, 'League', rows.map(function (r) { return num(r.league, 1) + '%'; }), false, C.greyDark))
    }), B.CONFIG);
  }

  /* ---------- Audit drawers ---------- */
  function score(model, sample) {
    return MODEL.held_out_scores.filter(function (r) { return r.model === model && r.sample === sample; })[0];
  }
  var ALL = 'Other teams, all pitchers, all innings';
  function unitAxis(title, max, step) {
    return B.valueAxis(title, { range: [0, max], dtick: step, zerolinewidth: 1, zerolinecolor: C.rule, constrain: 'domain' });
  }
  function squareLayout(xTitle, yTitle, max, notes) {
    var yaxis = unitAxis(yTitle, max, 0.2);
    yaxis.scaleanchor = 'x'; yaxis.scaleratio = 1;
    return B.baseLayout({
      margin: { l: 52, r: 8, t: 8, b: 46 }, xaxis: unitAxis(xTitle, max, 0.2), yaxis: yaxis,
      shapes: [line(0, 0, max, max, C.greyDark, 1.25, 'dash')], annotations: notes
    });
  }
  function drawRoc() {
    var curves = MODEL.plot_m1_roc_curves;
    function trace(name, color) {
      return {
        type: 'scatter', mode: 'lines', x: curves[name].fpr, y: curves[name].tpr, line: { color: color, width: 2.5 }, cliponaxis: false,
        hovertemplate: '<b>' + name + '</b><br>True positive rate %{y:.2f}<br>False positive rate %{x:.2f}<extra></extra>'
      };
    }
    function label(name, text, x, y, color) {
      return { x: x, y: y, text: text + ', AUC ' + score(name, ALL).auc.toFixed(2), showarrow: false, xanchor: 'right', font: { size: 13, color: color } };
    }
    $('chart-roc').setAttribute('role', 'group');
    $('chart-roc').setAttribute('aria-label', 'ROC curves. Lasso AUC ' + score('Lasso logistic', ALL).auc.toFixed(2) + ', additive model AUC ' + score('Additive model', ALL).auc.toFixed(2) + '.');
    return P.react($('chart-roc'), [trace('Additive model', C.grey), trace('Lasso logistic', C.blue)],
      squareLayout('False positive rate', 'True positive rate', 1, [
        label('Lasso logistic', '<b>Lasso</b>', 0.98, 0.17, C.blue), label('Additive model', 'Additive', 0.98, 0.07, C.greyDark)
      ]), B.CONFIG);
  }
  function drawCalibration() {
    var el = $('chart-calibration'), bins = MODEL.plot_m1_lasso_calibration_10bins;
    B.srTable(el, 'Lasso calibration in ten equal-size groups', ['Group', 'Predicted', 'Actual', 'Pitches'], bins.map(function (b) { return [b.bin, b.predicted.toFixed(3), b.actual.toFixed(3), b.n]; }));
    return P.react(el, [{
      type: 'scatter', mode: 'lines+markers', x: col(bins, 'predicted'), y: col(bins, 'actual'), line: { color: C.blue, width: 2.5 }, marker: { size: 10, color: C.blue, line: { width: 2, color: C.surface } },
      text: bins.map(function (b) { return '<b>Group ' + b.bin + ' of ' + bins.length + '</b><br>Predicted ' + num(100 * b.predicted, 1) + '%<br>Actual ' + num(100 * b.actual, 1) + '%<br>' + b.n + ' pitches'; }), hovertemplate: '%{text}<extra></extra>'
    }], squareLayout('Predicted swing chance', 'Actual swing rate', 0.8, [{ x: 0.78, y: 0.09, text: 'Dashed line: perfect', showarrow: false, xanchor: 'right', font: { size: 12.5, color: C.greyDark } }]), B.CONFIG);
  }
  function writeScores() {
    var samples = [];
    MODEL.held_out_scores.forEach(function (r) { if (samples.indexOf(r.sample) < 0) { samples.push(r.sample); } });
    $('table-scores').insertAdjacentHTML('beforeend', samples.map(function (s) {
      var rows = MODEL.held_out_scores.filter(function (r) { return r.sample === s; });
      return '<tbody><tr class="group"><th scope="rowgroup" colspan="6">' + B.esc(s) + ' (n = ' + num(rows[0].n, 0) + ')</th></tr>' + rows.map(function (r) {
        return '<tr' + (r.model === 'Lasso logistic' ? ' class="is-key"' : '') + '><th scope="row">' + B.esc(r.model) + '</th><td>' +
          [r.auc, r.brier, r.log_loss, r.mean_predicted, r.actual_swing_rate].map(function (v) { return num(v, 3); }).join('</td><td>') + '</td></tr>';
      }).join('') + '</tbody>';
    }).join(''));
  }
  function writeRelievers() {
    $('table-relievers').querySelector('tbody').innerHTML = D.conclusions_and_tools.single_relievers_descriptive.map(function (r) {
      return '<tr><th scope="row">' + B.esc(r.reliever.split(', ').reverse().join(' ')) + '</th><td>' + [r.pitches, num(r.runs, 2, true), r.p.toFixed(2)].join('</td><td>') + '</td></tr>';
    }).join('');
  }

  /* ---------- Drawing and controls ---------- */
  var DRAW = { 'chart-own': drawOwn, 'chart-peer': drawPeer, 'chart-hitter': drawHitter, 'chart-roc': drawRoc, 'chart-calibration': drawCalibration };
  var drawn = {};
  var clickBound = {};
  function bindClick(id) {
    if (clickBound[id] || (id !== 'chart-own' && id !== 'chart-peer')) { return; }
    var el = $(id);
    if (el && el.on) {
      clickBound[id] = true;
      el.on('plotly_click', function (e) { if (e.points && e.points[0] && e.points[0].x >= 1) { setGame(e.points[0].x); } });
    }
  }
  function shown(id) { return B.shown(id); }
  function draw(id) { drawn[id] = true; return Promise.resolve(DRAW[id]()).then(function () { bindClick(id); }); }
  function redrawIfShown(id) { if (P) { if (shown(id)) { draw(id); } else { drawn[id] = false; } } }
  function reveal(id) {
    if (!P || !shown(id)) { return; }
    (drawn[id] ? Promise.resolve() : draw(id)).then(function () { if (shown(id)) { P.Plots.resize($(id)); } });
  }

  $('review-game').innerHTML = TOOL1.games_1_to_18.map(function (g) {
    return '<option value="' + g.game + '">Game ' + g.game + ' · ' + B.esc(g.series_game_label) + ', ' + day(g.date) + '</option>';
  }).join('');
  $('review-game').addEventListener('change', function () { setGame(Number(this.value)); });
  $('review-prev').addEventListener('click', function () { setGame(state.game - 1); });
  $('review-next').addEventListener('click', function () { setGame(state.game + 1); });
  B.onPress($('review-view'), function (b) {
    state.view = b.dataset.show;
    $('card-review').querySelectorAll('[data-view]').forEach(function (n) { n.hidden = n.dataset.view !== state.view; });
    writeReview();
    reveal('chart-' + state.view);
  });

  hitterButtons($('hitters-featured'), true);
  hitterButtons($('hitters-more'), false);
  [$('hitters-featured'), $('hitters-more')].forEach(function (group, i, both) {
    B.onPress(group, function (b) {
      B.press(both[1 - i], null);
      state.hitter = Number(b.dataset.hitter);
      writeHitter();
      redrawIfShown('chart-hitter');
    });
  });

  writeReview();
  writeHitter();
  writeScores();
  writeRelievers();

  if (!P) {
    CHARTS.forEach(function (id) { B.message($(id), 'Charts need an internet connection to load Plotly. Connect, then reload this page.'); });
    return;
  }

  $('audit-model').addEventListener('toggle', function () {
    if (this.open) { window.requestAnimationFrame(function () { reveal('chart-roc'); reveal('chart-calibration'); }); }
  });
  CHARTS.forEach(redrawIfShown);

  function redraw() { CHARTS.forEach(redrawIfShown); }
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(redraw); }
  var mq = window.matchMedia('(max-width: 640px)');
  if (mq.addEventListener) { mq.addEventListener('change', redraw); }
}());
