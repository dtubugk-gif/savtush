/* Everybody at the party, drawn in code. Shared by the TV and the phones.
   Kept to older JavaScript on purpose: smart TV browsers can be years behind. */
(function () {
  'use strict';
  var INK = '#2b1b3d';
  var NAMES = { krembo: 'קרמבו', watermelon: 'אבטיח', falafel: 'פלאפל', pickle: 'חמוצי', challah: 'חלה', orange: 'תפוז', sabra: 'סברס', popsicle: 'ארטיק', bourekas: 'בורקס', donut: 'סופגנייה', pomegranate: 'רימון', eggplant: 'חציל' };
  // Main colour of each snack, used for bars, frames and crumbs.
  var COLOR = { krembo: '#6b3d27', watermelon: '#e5414d', falafel: '#b07a2e', pickle: '#5f9632', challah: '#d08a35', orange: '#f28a1c', sabra: '#e0587e', popsicle: '#3fa7d6', bourekas: '#dda84e', donut: '#d9935a', pomegranate: '#b3243f', eggplant: '#6a3d8f' };

  function dots(list, r, fill, extra) {
    return list.map(function (p) { return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + (p[2] || r) + '" ry="' + (p[3] || p[2] || r) + '" fill="' + fill + '"' + (p[4] ? ' transform="rotate(' + p[4] + ' ' + p[0] + ' ' + p[1] + ')"' : '') + (extra || '') + '/>'; }).join('');
  }
  function seeds(list, fill) { return dots(list.map(function (p) { return [p[0], p[1], 3.2, 6, p[2]]; }), 3, fill); }

  // body: drawing in a 200 x 240 box, feet on y=232. face: [x, y, scale]. hip: where legs start.
  var BODY = {
    krembo: { face: [100, 122, 1], hip: 196, arm: 140, w: 62,
      d: '<path d="M38 178C36 120 58 92 76 70 84 60 84 46 100 30c10 18 14 30 26 42 20 20 38 48 36 106z" fill="#5b3222"/>' +
        '<path d="M58 160c-2-40 14-62 30-82 6-8 8-16 11-24" fill="none" stroke="#8a5640" stroke-width="9" stroke-linecap="round"/>' +
        '<rect x="30" y="172" width="140" height="26" rx="12" fill="#e0ab62"/><path d="M34 180h132" stroke="#f3cf95" stroke-width="5" stroke-linecap="round"/>' +
        dots([[54, 190], [78, 189], [102, 191], [126, 189], [148, 190]], 2.6, '#b57c38') },
    watermelon: { face: [100, 118, 1], hip: 186, arm: 128, w: 78,
      d: '<path d="M14 76h172c0 66-34 118-86 118S14 142 14 76z" fill="#2f7d3b"/><path d="M14 76h172c0 5 0 9-1 14H15c-1-5-1-9-1-14z" fill="#3f9a4b"/>' +
        '<path d="M26 76h148c0 58-30 103-74 103S26 134 26 76z" fill="#eaf3cf"/><path d="M36 76h128c0 52-26 91-64 91S36 128 36 76z" fill="#e8434f"/>' +
        '<path d="M36 76h128l-1 11H37z" fill="#f26a70"/>' + seeds([[54, 98, 20], [146, 98, -20], [58, 130, 25], [142, 130, -25]], '#3a1620') },
    falafel: { face: [100, 122, 1], hip: 190, arm: 136, w: 72,
      d: '<path d="M100 50c14-4 26 6 38 10 14 5 22 16 28 28 8 14 8 24 6 38-1 16-10 26-18 38-10 14-24 20-38 26-14 4-28 2-42-3-16-6-26-16-34-30-8-13-12-26-11-42 1-15 8-26 17-37 10-12 22-21 34-25 7-2 13-2 20-3z" fill="#a8702a"/>' +
        '<path d="M96 58c12-3 24 5 34 9 12 5 20 14 25 25 6 12 7 22 5 33-2 8-5 12-9 15-30-4-66-20-96-52 8-16 24-27 41-30z" fill="#c08a3e"/>' +
        dots([[62, 92, 5, 4], [84, 72, 6, 4], [120, 74, 5, 4], [146, 100, 5, 5], [52, 128, 5, 5], [64, 164, 6, 4], [100, 182, 6, 4], [138, 168, 6, 5], [156, 136, 4, 5]], 4, '#7d4f1b') +
        dots([[74, 84], [108, 64], [136, 88], [148, 120], [56, 146], [84, 176], [122, 178], [44, 108]], 3.4, '#5d8a35') +
        '<path d="M100 54c-4-14 2-26 14-32 4 8 2 12 8 14 8-2 10 4 18 2-4 14-18 22-40 16z" fill="#4f9a3d"/><path d="M102 53c6-8 12-14 22-16" stroke="#34722a" stroke-width="3" fill="none" stroke-linecap="round"/>' },
    pickle: { face: [100, 106, .94], hip: 204, arm: 136, w: 50,
      d: '<path d="M100 18c34 0 52 26 52 62 0 20-4 34-2 56 4 42-16 74-50 74s-54-32-50-74c2-22-2-36-2-56 0-36 18-62 52-62z" fill="#5c9430"/>' +
        '<path d="M70 44c-10 16-10 34-8 52M66 130c-2 22 2 38 12 52" stroke="#8cc257" stroke-width="10" stroke-linecap="round" fill="none"/>' +
        dots([[92, 36, 5], [124, 46, 5], [138, 76, 5], [60, 112, 5], [140, 122, 5], [94, 150, 5], [126, 152, 5], [134, 178, 4.5], [108, 184, 5], [78, 168, 4.5]], 5, '#41741f') +
        '<path d="M100 20c-2-8 2-12 8-14" stroke="#41741f" stroke-width="7" stroke-linecap="round" fill="none"/>' },
    challah: { face: [100, 124, .98], hip: 194, arm: 142, w: 66,
      d: '<path d="M100 26c22 0 36 12 38 26 16 4 26 20 22 36 14 10 16 32 4 44 6 18-4 36-22 40-6 18-26 28-42 24-16 4-36-6-42-24-18-4-28-22-22-40-12-12-10-34 4-44-4-16 6-32 22-36 2-14 16-26 38-26z" fill="#b96f24"/>' +
        '<path d="M66 54c20-14 50-10 66 6-8 20-34 30-64 26-10-8-10-22-2-32zM46 92c20-10 40-4 54 8-8 20-34 28-56 22-12-8-10-22 2-30zM154 92c-20-10-40-4-54 8 8 20 34 28 56 22 12-8 10-22-2-30zM44 138c20-10 42-4 56 6-6 20-30 30-50 24-12-6-14-20-6-30zM156 138c-20-10-42-4-56 6 6 20 30 30 50 24 12-6 14-20 6-30z" fill="#dc9a45"/>' +
        '<path d="M74 60c14-7 32-6 44 2M54 100c10-3 20-1 28 4M118 104c8-5 18-7 28-4M54 146c10-3 20-1 28 3" stroke="#f3c57c" stroke-width="6" stroke-linecap="round" fill="none"/>' +
        dots([[86, 74, 4, 2.4, 20], [104, 70, 4, 2.4, -15], [120, 76, 4, 2.4, 30], [62, 112, 4, 2.4, 10], [140, 112, 4, 2.4, -20], [66, 158, 4, 2.4, 15], [138, 158, 4, 2.4, -10], [152, 100, 4, 2.4, 35], [46, 152, 4, 2.4, 50]], 4, '#fbe9c4') },
    orange: { face: [100, 124, 1.04], hip: 194, arm: 140, w: 72,
      d: '<circle cx="100" cy="124" r="74" fill="#ef8418"/><path d="M42 108c8-26 28-42 52-46" stroke="#ffb35c" stroke-width="12" stroke-linecap="round" fill="none"/>' +
        dots([[70, 172], [92, 186], [120, 180], [148, 160], [160, 132], [40, 140], [52, 162], [150, 92], [132, 72], [108, 190]], 2.6, '#d46a0b') +
        '<path d="M100 54c0-10 2-18 8-24" stroke="#6a4a20" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M106 42c8-20 32-26 52-18-8 20-30 30-52 18z" fill="#4f9a3d"/><path d="M112 40c12-4 24-8 36-12" stroke="#34722a" stroke-width="3" stroke-linecap="round" fill="none"/>' },
    sabra: { face: [100, 126, 1], hip: 200, arm: 144, w: 62,
      d: '<path d="M66 44c20-8 48-8 68 0 18 22 30 50 30 82 0 46-28 78-64 78s-64-32-64-78c0-32 12-60 30-82z" fill="#e2668a"/><path d="M66 44c20-8 48-8 68 0 6 7 11 15 16 24-28 12-72 12-100 0 5-9 10-17 16-24z" fill="#e98a52"/>' +
        '<ellipse cx="100" cy="43" rx="35" ry="10" fill="#b9a13c"/><ellipse cx="100" cy="43" rx="24" ry="6" fill="#8d7a26"/>' +
        '<path d="M50 112c2-18 8-32 16-44" stroke="#f3a0b4" stroke-width="9" stroke-linecap="round" fill="none"/>' +
        [[60, 84], [98, 74], [138, 84], [46, 132], [154, 130], [58, 168], [142, 168], [100, 186], [78, 60], [122, 60]].map(function (p) { return '<path d="M' + p[0] + ' ' + p[1] + 'l-7-9m7 9v-12m0 12l7-9" stroke="#fff3d6" stroke-width="2.8" stroke-linecap="round" fill="none"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.6" fill="#a83a5c"/>'; }).join('') },
    popsicle: { face: [100, 106, 1], hip: 188, arm: 134, w: 54,
      d: '<rect x="88" y="170" width="24" height="34" rx="8" fill="#e6c48d"/><path d="M94 184v12" stroke="#c79c5c" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M46 78c0-34 24-58 54-58 10 0 20 3 28 8-4 8 0 14 8 14 0 8 6 12 14 12 3 7 4 15 4 24v92c0 8-6 14-14 14H60c-8 0-14-6-14-14z" fill="#3fa7d6"/>' +
        '<path d="M46 132c18 10 36-8 54 0s36 8 54 0v38c0 8-6 14-14 14H60c-8 0-14-6-14-14z" fill="#f4c63a"/><path d="M62 86c0-20 8-34 22-42" stroke="#9ad8f2" stroke-width="10" stroke-linecap="round" fill="none"/>' +
        '<path d="M136 152v18" stroke="#fbe391" stroke-width="8" stroke-linecap="round"/>' },
    bourekas: { face: [100, 132, .96], hip: 192, arm: 152, w: 70,
      d: '<path d="M100 28c9 0 14 6 19 15l62 124c8 16-2 30-19 30H38c-17 0-27-14-19-30L81 43c5-9 10-15 19-15z" fill="#c48730"/>' +
        '<path d="M100 40c6 0 9 4 12 10l54 108c6 12 0 22-13 22H47c-13 0-19-10-13-22L88 50c3-6 6-10 12-10z" fill="#e3ad55"/>' +
        '<path d="M100 54l-46 92M42 188h116" stroke="#f6d390" stroke-width="7" stroke-linecap="round"/>' +
        dots([[98, 72, 5, 3, 40], [108, 90, 5, 3, -20], [84, 98, 5, 3, 60], [126, 108, 5, 3, 30], [66, 128, 5, 3, 10], [140, 138, 5, 3, 70], [56, 166, 5, 3, -20], [146, 168, 5, 3, 20], [100, 172, 5, 3, 0]], 4, '#fff1cf') },
    donut: { face: [100, 136, 1], hip: 192, arm: 150, w: 78,
      d: '<path d="M18 130c0-42 36-72 82-72s82 30 82 72c0 40-36 66-82 66s-82-26-82-66z" fill="#c9803f"/><path d="M19 138c26 12 136 12 162 0-1-6-1-10-2-14-30 12-128 12-158 0-1 4-2 8-2 14z" fill="#ecc48c"/>' +
        '<path d="M26 108c10-32 40-50 74-50s64 18 74 50c-8 10-18 2-26 8-8 8-20 4-26-2-10-6-18 8-30 6-10-4-18-10-28-4-12 6-28 2-38-8z" fill="#fffaf2"/>' +
        '<path d="M72 62c2-18 18-26 32-24 16 2 26 12 24 26-4 8-10 4-12 12-2 10-12 10-14 0-2-8-8-2-12 4-8 4-18-4-18-18z" fill="#d22f45"/><path d="M84 54c4-6 10-8 16-8" stroke="#f58a94" stroke-width="5" stroke-linecap="round" fill="none"/>' },
    pomegranate: { face: [100, 130, 1.04], hip: 196, arm: 146, w: 72,
      d: '<path d="M78 62L70 26l18 12 12-16 12 16 18-12-8 36z" fill="#9c1c36"/><path d="M86 60l-4-18 10 6 8-10 8 10 10-6-4 18z" fill="#d9566a"/>' +
        '<path d="M100 54c46 0 76 30 76 72s-32 74-76 74-76-32-76-74 30-72 76-72z" fill="#b3243f"/><path d="M40 122c2-26 18-44 40-50" stroke="#e36a7c" stroke-width="12" stroke-linecap="round" fill="none"/>' +
        '<path d="M160 100c8 24 4 50-12 70" stroke="#8c1730" stroke-width="8" stroke-linecap="round" fill="none"/>' },
    eggplant: { face: [100, 136, 1], hip: 202, arm: 152, w: 62,
      d: '<path d="M100 50c28 0 38 22 46 48 6 20 18 34 18 58 0 32-26 52-64 52s-64-20-64-52c0-24 12-38 18-58 8-26 18-48 46-48z" fill="#5d3382"/>' +
        '<path d="M58 152c-2-22 12-32 16-52" stroke="#9468bd" stroke-width="11" stroke-linecap="round" fill="none"/>' +
        '<path d="M100 40c22 0 40 10 46 34-10 2-14-6-22-4-4 10-12 18-20 24-6-8-10-14-14-22-10 0-18 8-30 2 4-22 18-34 40-34z" fill="#4c8f3b"/><path d="M98 44c-2-12 0-20 8-28" stroke="#3a7230" stroke-width="11" stroke-linecap="round" fill="none"/>' }
  };

  // mood: ok, win, sad, oops, think
  function face(f, mood, uid) {
    var eye = function (x, px, py, ry) { return '<ellipse cx="' + x + '" cy="0" rx="13" ry="' + (ry || 16) + '" fill="#fff"/><circle cx="' + (x + px) + '" cy="' + py + '" r="7.4" fill="' + INK + '"/><circle cx="' + (x + px + 2.6) + '" cy="' + (py - 3) + '" r="2.4" fill="#fff"/>'; };
    var s = function (d, w) { return '<path d="' + d + '" stroke="' + INK + '" stroke-width="' + (w || 5) + '" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'; };
    var cheeks = '<ellipse cx="-36" cy="16" rx="8" ry="5" fill="#ff8f8f" opacity=".55"/><ellipse cx="36" cy="16" rx="8" ry="5" fill="#ff8f8f" opacity=".55"/>';
    var m;
    if (mood === 'win') m = s('M-30 2q11-14 22 0M8 2q11-14 22 0', 6) + '<path d="M-17 15h34c0 17-8 25-17 25s-17-8-17-25z" fill="' + INK + '"/><path d="M-9 33c3-5 15-5 18 0-3 5-6 7-9 7s-6-2-9-7z" fill="#f0606c"/>' + cheeks;
    else if (mood === 'sad') m = eye(-19, 1, 5, 14) + eye(19, -1, 5, 14) + s('M-34-16l20-7M34-16l-20-7') + s('M-12 32q12-13 24 0');
    else if (mood === 'oops') m = s('M-28-9l16 9-16 9M28-9l-16 9 16 9', 6) + '<ellipse cx="0" cy="27" rx="9" ry="11" fill="' + INK + '"/>';
    else if (mood === 'think') m = eye(-19, 4, -6) + eye(19, 4, -6) + s('M-32-24q12-7 22-2M10-20q12-2 22 4') + s('M-8 27q9-4 18 1');
    else m = '<g class="eyes">' + eye(-19, 2, 2) + eye(19, -2, 2) + '</g>' + s('M-14 22q14 15 28 0') + cheeks;
    return '<g transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')">' + m + '</g>';
  }

  function limb(d, cls, w) { return '<path class="' + cls + '" d="' + d + '" stroke="' + INK + '" stroke-width="' + (w || 8) + '" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'; }
  // opts: mood, bare (no arms and legs)
  function char(id, opts) {
    opts = opts || {};
    var b = BODY[id] || BODY.orange, h = b.hip, a = b.arm, up = opts.mood === 'win';
    var legs = opts.bare ? '' :
      '<g class="leg l1">' + limb('M78 ' + (h - 8) + 'V228', '') + '<path d="M60 234c0-9 8-13 20-13 6 0 8 4 8 13z" fill="' + INK + '"/></g>' +
      '<g class="leg l2">' + limb('M122 ' + (h - 8) + 'V228', '') + '<path d="M140 234c0-9-8-13-20-13-6 0-8 4-8 13z" fill="' + INK + '"/></g>';
    var L = 100 - b.w, R = 100 + b.w;
    var arms = opts.bare ? '' : up
      ? limb('M' + (L + 6) + ' ' + (a - 8) + 'q-22-14-20-46', 'arm a1') + limb('M' + (R - 6) + ' ' + (a - 8) + 'q22-14 20-46', 'arm a2')
      : limb('M' + (L + 6) + ' ' + a + 'q-20 8-16 34', 'arm a1') + limb('M' + (R - 6) + ' ' + a + 'q20 8 16 34', 'arm a2');
    return '<svg class="ch ch-' + id + '" viewBox="0 0 200 240" aria-hidden="true">' + legs + arms + '<g class="bod">' + b.d + face(b.face, opts.mood || 'ok') + '</g></svg>';
  }

  // Grandma. pose: front, back, stop (hand up, spotted you), spoon
  var FL = [[118, 330], [286, 342], [104, 420], [300, 430], [142, 486], [262, 492], [92, 500], [312, 506], [200, 520]];
  function flowers(list) {
    return list.map(function (p) {
      var o = ''; for (var i = 0; i < 5; i++) { var t = i / 5 * 6.283; o += '<circle cx="' + (p[0] + Math.cos(t) * 8).toFixed(1) + '" cy="' + (p[1] + Math.sin(t) * 8).toFixed(1) + '" r="6.4" fill="#ffd9e2"/>'; }
      return o + '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="#f5b52e"/>';
    }).join('');
  }
  function savta(pose, mood) {
    var skin = '#f0c09a', shade = '#dda077', hair = '#e9e6ee', hair2 = '#cfc9da', dress = '#3b6fb5', dress2 = '#2f5a96', apron = '#fff6e6';
    var legs = '<path d="M168 520v48M232 520v48" stroke="' + skin + '" stroke-width="24" stroke-linecap="round"/><path d="M136 590c0-18 14-26 34-26 12 0 16 8 16 26zM264 590c0-18-14-26-34-26-12 0-16 8-16 26z" fill="#d8476b"/><circle cx="158" cy="572" r="8" fill="#ffd9e2"/><circle cx="242" cy="572" r="8" fill="#ffd9e2"/>';
    var body = '<path d="M200 258c58 0 88 24 98 76l34 196c-40 14-224 14-264 0l34-196c10-52 40-76 98-76z" fill="' + dress + '"/>' + flowers(FL);
    if (pose === 'back') {
      return '<svg class="savta back" viewBox="0 0 400 600" aria-hidden="true">' + legs + body +
        '<path d="M110 300c-34 40-36 88-14 120M290 300c34 40 36 88 14 120" stroke="' + dress2 + '" stroke-width="40" stroke-linecap="round" fill="none"/>' +
        '<path d="M92 392h216" stroke="' + apron + '" stroke-width="16"/><path d="M200 392c-20-34-62-30-62-4s42 30 62 4c20-34 62-30 62-4s-42 30-62 4zM196 396l-26 70M204 396l26 70" fill="' + apron + '" stroke="' + apron + '" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<path d="M172 236h56v34h-56z" fill="' + shade + '"/><circle cx="200" cy="168" r="84" fill="' + hair + '"/><path d="M130 170c14 40 40 60 70 62M270 170c-14 40-40 60-70 62M150 120c10 60 24 90 50 108M250 120c-10 60-24 90-50 108" stroke="' + hair2 + '" stroke-width="7" stroke-linecap="round" fill="none"/>' +
        '<circle cx="200" cy="76" r="42" fill="' + hair + '"/><path d="M172 70c14-18 44-18 56 0M170 88c16 14 44 14 60 0" stroke="' + hair2 + '" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M164 106c22 12 50 12 72 0" stroke="#d8476b" stroke-width="12" stroke-linecap="round" fill="none"/></svg>';
    }
    var ang = mood === 'angry', wow = mood === 'wow', happy = mood === 'happy';
    var eyes = happy ? '<path d="M150 178q14-16 28 0M222 178q14-16 28 0" stroke="' + INK + '" stroke-width="7" stroke-linecap="round" fill="none"/>'
      : '<g class="eyes"><circle cx="164" cy="176" r="' + (wow ? 10 : 8.5) + '" fill="' + INK + '"/><circle cx="236" cy="176" r="' + (wow ? 10 : 8.5) + '" fill="' + INK + '"/><circle cx="167" cy="172" r="3" fill="#fff"/><circle cx="239" cy="172" r="3" fill="#fff"/></g>';
    var brows = ang ? '<path d="M136 138l44 14M264 138l-44 14" stroke="' + hair2 + '" stroke-width="11" stroke-linecap="round"/>' : '<path d="M140 ' + (wow ? 130 : 142) + 'q22-12 42-2M260 ' + (wow ? 130 : 142) + 'q-22-12-42-2" stroke="' + hair2 + '" stroke-width="10" stroke-linecap="round" fill="none"/>';
    var mouth = ang ? '<path d="M176 226q24-16 48 0" stroke="' + INK + '" stroke-width="7" stroke-linecap="round" fill="none"/>'
      : wow ? '<ellipse cx="200" cy="224" rx="13" ry="16" fill="' + INK + '"/>'
      : '<path class="mouth" d="M172 212q28 10 56 0c0 22-14 32-28 32s-28-10-28-32z" fill="' + INK + '"/><path d="M180 217q20 6 40 0v7q-20 5-40 0z" fill="#fff"/>';
    var armR = pose === 'stop'
      ? '<path d="M292 320c50-10 64-50 66-96" stroke="' + dress + '" stroke-width="42" stroke-linecap="round" fill="none"/><path d="M358 226v-34" stroke="' + skin + '" stroke-width="28" stroke-linecap="round"/><path d="M342 176v-26M354 170v-34M368 170v-34M381 178v-26" stroke="' + skin + '" stroke-width="12" stroke-linecap="round"/><ellipse cx="361" cy="184" rx="26" ry="22" fill="' + skin + '"/>'
      : '<g class="spoonarm"><path d="M372 250L352 96" stroke="#b9803f" stroke-width="13" stroke-linecap="round"/><ellipse cx="348" cy="74" rx="25" ry="33" fill="#c98f4b" transform="rotate(-8 348 74)"/><ellipse cx="348" cy="74" rx="15" ry="22" fill="#a96f30" transform="rotate(-8 348 74)"/><path d="M292 320c30 12 60-4 74-44" stroke="' + dress + '" stroke-width="42" stroke-linecap="round" fill="none"/><circle cx="369" cy="250" r="22" fill="' + skin + '"/></g>';
    return '<svg class="savta" viewBox="0 0 400 600" aria-hidden="true">' + legs +
      '<circle cx="200" cy="66" r="42" fill="' + hair + '"/><path d="M174 56c14-14 40-14 52 2" stroke="' + hair2 + '" stroke-width="6" stroke-linecap="round" fill="none"/>' + body +
      '<path d="M146 300h108l26 206c-40 10-120 10-160 0z" fill="' + apron + '"/><path d="M156 408h88v48c0 12-88 12-88 0z" fill="none" stroke="#ecd3a6" stroke-width="6" stroke-linejoin="round"/><path d="M152 268l10 36M248 268l-10 36" stroke="' + apron + '" stroke-width="14"/>' +
      '<path d="M108 320c-44 30-40 88 8 100" stroke="' + dress + '" stroke-width="42" stroke-linecap="round" fill="none"/><circle cx="124" cy="420" r="22" fill="' + skin + '"/>' + armR +
      '<path d="M174 238h52v30c-12 14-40 14-52 0z" fill="' + shade + '"/><path d="M160 270c18 24 62 24 80 0" stroke="#f5b52e" stroke-width="7" stroke-dasharray="1 11" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="200" cy="172" rx="82" ry="84" fill="' + skin + '"/><circle cx="118" cy="186" r="15" fill="' + skin + '"/><circle cx="282" cy="186" r="15" fill="' + skin + '"/><circle cx="117" cy="204" r="6" fill="#f5b52e"/><circle cx="283" cy="204" r="6" fill="#f5b52e"/>' +
      '<path d="M114 178c-12-66 34-104 86-104s98 38 86 104c-10-34-30-52-54-58-26 10-58 8-76-2-22 10-36 28-42 60z" fill="' + hair + '"/><path d="M132 120c16-22 40-32 64-32M214 90c22 4 42 16 54 36" stroke="' + hair2 + '" stroke-width="6" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="144" cy="208" rx="15" ry="10" fill="#f08a7c" opacity=".5"/><ellipse cx="256" cy="208" rx="15" ry="10" fill="#f08a7c" opacity=".5"/>' + eyes + brows +
      '<circle cx="164" cy="176" r="27" fill="#fff" fill-opacity=".22" stroke="#8a3552" stroke-width="6"/><circle cx="236" cy="176" r="27" fill="#fff" fill-opacity=".22" stroke="#8a3552" stroke-width="6"/><path d="M191 174q9-7 18 0M137 172l-18 4M263 172l18 4" stroke="#8a3552" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<path d="M192 196q8 10 16 0" stroke="' + shade + '" stroke-width="6" stroke-linecap="round" fill="none"/>' + mouth + '</svg>';
  }

  function ball(x, y, r, k) {  // one meatball
    return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (k * 57 % 360) + ') scale(' + (r / 24) + ')"><circle r="24" fill="#7d4426"/><path d="M-19-6C-16-18-2-23 9-19" stroke="#a9683f" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="6" cy="6" r="3" fill="#5c2f18"/><circle cx="-8" cy="9" r="2.4" fill="#5c2f18"/><circle cx="12" cy="-5" r="2" fill="#4f9a3d"/></g>';
  }
  var MEAT = '<svg class="meat" viewBox="-26 -26 52 52" aria-hidden="true">' + ball(0, 0, 24, 0) + '</svg>';

  window.Art = { INK: INK, NAMES: NAMES, COLOR: COLOR, IDS: Object.keys(BODY), char: char, savta: savta, ball: ball, MEAT: MEAT };
})();
