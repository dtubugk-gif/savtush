/* Names, rules and colours of the mini-games. Shared by the TV and the phones. */
(function () {
  'use strict';
  window.META = {
    fish: { name: 'דג מלוח', hot: '#1f7a4d', light: '#d9efc9', check: '#8cc98a', ctl: 'hold', short: 'לוחצים ורצים, עוזבים ועומדים',
      how: ['מחזיקים את הכפתור כדי לרוץ אל סבתא', 'סבתא הסתובבה? עוזבים מיד!', 'מי שזז חוזר אחורה. מי שמגיע ראשון מנצח'], say: 'מי שאני רואה זז, חוזר אחורה!' },
    eye: { name: 'לפי העין', hot: '#0f7280', light: '#d3eef0', check: '#8ccfd3', ctl: 'slider', short: 'מנחשים מספרים בלי לספור',
      how: ['מסתכלים טוב טוב בטלוויזיה', 'מנחשים בטלפון: כמה היה שם?', 'הכי קרובים לתשובה מקבלים הכי הרבה'], say: 'אצלי במטבח לא מודדים. הכול לפי העין.' },
    tales: { name: 'סיפורי סבתא', hot: '#a8325a', light: '#f9dbe3', check: '#eca9bd', ctl: 'text', short: 'ממציאים שקר ומחפשים את האמת',
      how: ['סבתא מספרת סיפור אמיתי עם מילה חסרה', 'ממציאים מילה שנשמעת אמיתית', 'מוצאים את האמת, ומפילים אחרים בפח'], say: 'הכול אמת! טוב, חוץ ממה שתמציאו.' },
    tray: { name: 'עפים מהמגש', hot: '#b8451f', light: '#fde2b8', check: '#f5b65f', ctl: 'stick', short: 'דוחפים את כולם החוצה',
      how: ['זזים עם האצבע ודוחפים עם הכפתור', 'המגש הולך וקטן. פלפל חריף נותן כוח!', 'מי שנשאר אחרון על המגש מנצח'], say: 'בלי לדחוף! אה, זה המשחק? אז תדחפו.' },
    who: { name: 'מי הכי', hot: '#8a5a00', light: '#fff0b3', check: '#f7d25a', ctl: 'people', short: 'מצביעים בסוד על מישהו מהחדר',
      how: ['סבתא שואלת שאלה על מי שיושב פה', 'בוחרים מישהו בטלפון. בסוד!', 'בחרתם כמו הרוב? קיבלתם קציצות'], say: 'אני לא מרכלת. אני רק שואלת.' },
    fridge: { name: 'ציור על המקרר', hot: '#3d4fa3', light: '#dfe3f8', check: '#aeb8ea', ctl: 'draw', short: 'מציירים שטויות ומנחשים מה זה',
      how: ['כל אחד מקבל משהו מוזר לצייר', 'כולם ממציאים שמות מטעים לציור', 'מוצאים מה באמת ביקשו לצייר'], say: 'כל ציור נכנס למקרר. גם אם לא ברור מה זה.' }
  };
  // Ink colours of the drawing game, and one way to draw a stroke everywhere.
  window.PAL = ['#2b1b3d', '#e5414d', '#f28a1c', '#f7cf3d', '#3f9a4b', '#2f7fc4', '#8b5a3c'];
  // Draws points up to n of a stroke on a canvas that is `size` pixels wide.
  window.drawStroke = function (g, s, size, n) {
    var k = size / 1000, p = s.p, m = n == null ? p.length : Math.min(p.length, n * 2);
    g.strokeStyle = g.fillStyle = PAL[s.c]; g.lineWidth = (s.w === 2 ? 34 : 13) * k; g.lineCap = g.lineJoin = 'round';
    if (m <= 2) { g.beginPath(); g.arc(p[0] * k, p[1] * k, g.lineWidth / 2, 0, 7); g.fill(); return; }
    g.beginPath(); g.moveTo(p[0] * k, p[1] * k);
    for (var i = 2; i < m - 2; i += 2) g.quadraticCurveTo(p[i] * k, p[i + 1] * k, (p[i] + p[i + 2]) / 2 * k, (p[i + 1] + p[i + 3]) / 2 * k);
    g.lineTo(p[m - 2] * k, p[m - 1] * k); g.stroke();
  };
  window.meatballs = function (n) { return n === 1 ? 'קציצה אחת' : n + ' קציצות'; };
  // A story with its blank. A prefix letter before it and the full stop after it never land on another line.
  window.gapped = function (s, gap) {
    var a = s.split('____'), x = /^([\s\S]*?)(\S*)$/.exec(a[0]), y = /^(\S*)([\s\S]*)$/.exec(a[1] || '');
    return esc(x[1]) + '<span style="white-space:nowrap">' + esc(x[2]) + gap + esc(y[1]) + '</span>' + esc(y[2]);
  };
  window.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
})();
