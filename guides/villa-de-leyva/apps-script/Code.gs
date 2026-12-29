/**
 * Villa de Leyva & Ráquira guide leads (separate from Santa Catarina).
 * Standalone Apps Script web app owned by pg2060@gmail.com.
 * Leads go to the Google Sheet "Leads guía Villa de Leyva" (created on first run; id kept in Script Properties).
 * Email + PDF language follows guide_language (es/en; anything else -> en).
 */
const GUIDE_URL_ES = 'https://pabloyluisagarcia.com/guides/villa-de-leyva/pdf/guia-villa-de-leyva-raquira-es.pdf';
const GUIDE_URL_EN = 'https://pabloyluisagarcia.com/guides/villa-de-leyva/pdf/villa-de-leyva-raquira-guide-en.pdf';
const SHEET_NAME = 'Leads guía Villa de Leyva';

const HEADERS = [
  'timestamp',
  'name',
  'email',
  'country',
  'travel_month',
  'trip_length',
  'guide_language',
  'newsletter_opt_in',
  'consent',
  'page_language',
  'referrer',
  'utm_source',
  'utm_medium',
  'utm_campaign'
];

function doGet() {
  return json({ ok: true, service: 'villa-de-leyva-leads' });
}

function doPost(e) {
  try {
    var data = requestData(e);

    if (clean(data.honeypot) !== '') {
      return json({ ok: true });
    }

    var name = clean(data.name).slice(0, 120);
    var email = clean(data.email).toLowerCase();
    if (!name || !isEmail(email)) {
      return json({ ok: false });
    }
    if (!isYes(data.consent)) {
      return json({ ok: false });
    }

    var pageLanguage = pageLanguageOf(data.page_language);
    var guideLanguage = guideLanguageOf(data.guide_language, pageLanguage);
    var emailLanguage = emailLanguageOf(guideLanguage, pageLanguage);

    var row = [
      clean(data.timestamp) || new Date().toISOString(),
      name,
      email,
      clean(data.country).slice(0, 80),
      clean(data.travel_month).slice(0, 40),
      clean(data.trip_length).slice(0, 40),
      guideLanguage,
      isYes(data.newsletter_opt_in) ? 'yes' : 'no',
      'yes',
      pageLanguage,
      clean(data.referrer).slice(0, 500),
      clean(data.utm_source).slice(0, 200),
      clean(data.utm_medium).slice(0, 200),
      clean(data.utm_campaign).slice(0, 200)
    ];

    appendLead(row);

    try {
      sendGuideEmail(email, name, emailLanguage, guideLanguage, guideUrlFor(guideLanguage), row[7] === 'yes');
    } catch (mailErr) {
      console.error(mailErr);
      return json({ ok: true, emailed: false });
    }

    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ ok: false });
  }
}

function appendLead(row) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = leadsSpreadsheet();
    var sheet = ss.getSheetByName('Leads');
    if (!sheet) sheet = ss.insertSheet('Leads');
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
      sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

function leadsSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (err) { console.error(err); }
  }
  var ss = SpreadsheetApp.create(SHEET_NAME);
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}

/** Run once from the editor to authorize and create the Leads sheet. */
function setup() {
  var ss = leadsSpreadsheet();
  var sheet = ss.getSheetByName('Leads') || ss.insertSheet('Leads');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  var first = ss.getSheets()[0];
  if (first.getName() !== 'Leads' && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  console.log('Leads sheet: ' + ss.getUrl());
  MailApp.getRemainingDailyQuota();
  return ss.getUrl();
}

function requestData(e) {
  var data = {};
  var key;
  if (e && e.parameter) {
    for (key in e.parameter) {
      if (Object.prototype.hasOwnProperty.call(e.parameter, key)) {
        data[key] = e.parameter[key];
      }
    }
  }
  var missingCore = !clean(data.email) || !clean(data.guide_language) || !clean(data.page_language);
  if (missingCore && e && e.postData && typeof e.postData.contents === 'string' && e.postData.contents) {
    var fromBody = parseFormEncoded(e.postData.contents);
    for (key in fromBody) {
      if (Object.prototype.hasOwnProperty.call(fromBody, key) && !clean(data[key])) {
        data[key] = fromBody[key];
      }
    }
  }
  return data;
}

function parseFormEncoded(body) {
  var out = {};
  var parts = String(body || '').split('&');
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    var idx = parts[i].indexOf('=');
    var rawKey = idx === -1 ? parts[i] : parts[i].slice(0, idx);
    var rawVal = idx === -1 ? '' : parts[i].slice(idx + 1);
    var key = decodeForm(rawKey);
    if (!key || out[key] !== undefined) continue;
    out[key] = decodeForm(rawVal);
  }
  return out;
}

function decodeForm(value) {
  try {
    return decodeURIComponent(String(value || '').replace(/\+/g, ' '));
  } catch (err) {
    return String(value || '').replace(/\+/g, ' ');
  }
}

function foldLang(value) {
  return clean(value)
    .toLowerCase()
    .replace(/[áàäâã]/g, 'a')
    .replace(/[éèëê]/g, 'e')
    .replace(/[íìïî]/g, 'i')
    .replace(/[óòöôõ]/g, 'o')
    .replace(/[úùüû]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/ç/g, 'c');
}

function languageOf(value) {
  var v = foldLang(value);
  if (!v) return '';
  if (v === 'es' || v === 'espanol' || v === 'spanish' || v === 'castellano' ||
      v.indexOf('espanol') === 0 || v.indexOf('spanish') === 0 || v.indexOf('castellano') === 0) {
    return 'es';
  }
  if (v === 'en' || v === 'english' || v === 'ingles' || v === 'inglish' ||
      v.indexOf('english') === 0 || v.indexOf('ingles') === 0) {
    return 'en';
  }
  if (v === 'pt' || v === 'portugues' || v === 'portuguese' || v === 'portuguesa' ||
      v === 'brasileiro' || v === 'brasileira' || v === 'brazilian' ||
      v.indexOf('portugues') === 0 || v.indexOf('portuguese') === 0 || v.indexOf('brasil') === 0) {
    return 'pt';
  }
  var two = v.replace(/_/g, '-').slice(0, 2);
  if (two === 'es' || two === 'en' || two === 'pt') return two;
  return '';
}

function pageLanguageOf(value) {
  return languageOf(value) || 'en';
}

function esOrEn(code) {
  return code === 'es' ? 'es' : (code === 'en' ? 'en' : '');
}

function guideLanguageOf(value, pageLanguage) {
  return esOrEn(languageOf(value)) || esOrEn(languageOf(pageLanguage)) || 'en';
}

function emailLanguageOf(guideLanguage, pageLanguage) {
  return esOrEn(languageOf(guideLanguage)) || esOrEn(languageOf(pageLanguage)) || 'en';
}

function guideUrlFor(code) {
  if (code === 'es') return GUIDE_URL_ES;
  return GUIDE_URL_EN;
}

function emailCopy(name, emailLanguage) {
  var copy = {
    es: {
      subject: 'Tu guía de Villa de Leyva y Ráquira 🏔️',
      button: 'Descargá la guía',
      missing: 'El enlace de descarga todavía no está listo. Respondé a este email y te lo pasamos.',
      newsYes: 'También te anotamos para novedades de viaje, de vez en cuando.',
      newsNo: 'No te vamos a mandar otras novedades: solo esta guía.',
      intro: 'Hola ' + escapeHtml(name) + ',<br><br>gracias por pedir la Guía de Villa de Leyva y Ráquira. Adentro hay rutas de 2–3 y de 4–5 días por Villa de Leyva, Ráquira y Sáchica, con mapa, los lugares imperdibles, qué comer y los tips de Rennie.',
      close: 'Cuando quieras, pasá por <a href="https://pabloyluisagarcia.com/" style="color:#0071e3;">pabloyluisagarcia.com</a>.<br><br>Un abrazo,<br>Pablo y Luisa',
      footerTail: ' Para darte de baja o pedir que borremos tus datos, respondé a este email.',
      plainHello: 'Hola ' + name + ',\n\nGracias por pedir la Guía de Villa de Leyva y Ráquira.\n\n',
      plainButtonHint: 'Descargá la guía acá: '
    },
    en: {
      subject: 'Your Villa de Leyva & Ráquira guide 🏔️',
      button: 'Download the guide',
      missing: 'The download link is not ready yet. Reply to this email and we will send it.',
      newsYes: "You're also signed up for occasional travel news.",
      newsNo: "We won't send anything else. Just this guide.",
      intro: 'Hi ' + escapeHtml(name) + ',<br><br>thank you for requesting the Villa de Leyva & Ráquira Guide. Inside are 2–3 day and 4–5 day routes through Villa de Leyva, Ráquira and Sáchica, with a map, the must-see places, what to eat and Rennie\'s tips.',
      close: 'Whenever you like, visit <a href="https://pabloyluisagarcia.com/" style="color:#0071e3;">pabloyluisagarcia.com</a>.<br><br>Warmly,<br>Pablo y Luisa Garcia',
      footerTail: ' To unsubscribe or ask us to delete your data, reply to this email.',
      plainHello: 'Hi ' + name + ',\n\nThank you for requesting the Villa de Leyva & Ráquira Guide.\n\n',
      plainButtonHint: 'Download the guide here: '
    }
  };
  return copy[emailLanguage] || copy.en;
}

function buildGuideEmail(name, emailLanguage, guideUrl, newsletter) {
  var text = emailCopy(name, emailLanguage);
  var href = safeHttps(guideUrl);
  var linkBlock = href
    ? '<p style="margin:24px 0;"><a href="' + escapeHtml(href) + '" style="display:inline-block;background:#0071e3;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;line-height:1;padding:14px 28px;border-radius:980px;">' + text.button + '</a></p>'
    : '<p style="margin:16px 0;font-size:15px;line-height:1.5;color:#3a3a3c;">' + text.missing + '</p>';

  var news = newsletter ? text.newsYes : text.newsNo;
  var footer = news + text.footerTail;

  var html = '' +
    '<div style="margin:0;padding:24px 16px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:#1d1d1f;">' +
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;padding:28px 24px;">' +
    '<p style="margin:0 0 8px;font-size:13px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#0071e3;">Pablo y Luisa Garcia</p>' +
    '<p style="margin:0 0 8px;font-size:16px;line-height:1.5;">' + text.intro + '</p>' +
    linkBlock +
    '<p style="margin:0;font-size:16px;line-height:1.5;">' + text.close + '</p>' +
    '<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid rgba(0,0,0,0.08);font-size:13px;line-height:1.45;color:#6e6e73;">' + footer + '</p>' +
    '</div></div>';

  var plain = text.plainHello + (href ? text.plainButtonHint + href : text.missing) + '\n\nhttps://pabloyluisagarcia.com/\n\n' + footer;

  return {
    subject: text.subject,
    body: plain,
    htmlBody: html,
    name: 'Pablo y Luisa Garcia'
  };
}

function sendGuideEmail(email, name, emailLanguage, guideLanguage, guideUrl, newsletter) {
  var message = buildGuideEmail(name, emailLanguage, guideUrl, newsletter);
  MailApp.sendEmail({
    to: email,
    subject: message.subject,
    body: message.body,
    htmlBody: message.htmlBody,
    name: message.name
  });
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function clean(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 200;
}

function isYes(value) {
  var v = String(value || '').toLowerCase();
  return v === 'yes' || v === 'on' || v === 'true' || v === '1';
}

function safeHttps(value) {
  var url = clean(value);
  if (!/^https:\/\/.+/i.test(url)) return '';
  return url;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
