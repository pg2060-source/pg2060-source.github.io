/* Villa de Leyva guide funnel.
   LEAD_ENDPOINT is the Apps Script web app URL (ends in /exec).
   Leave it empty to show direct PDF downloads instead of the lead form.
   GUIDE_URL_ES and GUIDE_URL_EN are the site PDF paths. */
const LEAD_ENDPOINT = "https://script.google.com/macros/s/AKfycbwRLAVtqYhtubhPfSP72Lpso3doPw0OTP1Sm7UVpS5XXuyvHz8-YiSUh959Hxcwl4sm4w/exec";
const GUIDE_URL_ES = "/guides/villa-de-leyva/pdf/guia-villa-de-leyva-raquira-es.pdf";
const GUIDE_URL_EN = "/guides/villa-de-leyva/pdf/villa-de-leyva-raquira-guide-en.pdf";

(function () {
  "use strict";

  var LANG_KEY = "vl-guide-lang";
  var lang = normalize(document.documentElement.getAttribute("data-lang"));
  var leadEnabled = Boolean(LEAD_ENDPOINT);

  var copy = {
    es: {
      errorName: "Escribí tu nombre.",
      errorEmail: "Escribí un email válido.",
      errorConsent: "Necesitamos tu consentimiento para enviarte la guía.",
      errorSend: "No pudimos enviar el formulario. Intentá de nuevo en un momento.",
      language: "Idioma"
    },
    en: {
      errorName: "Enter your name.",
      errorEmail: "Enter a valid email.",
      errorConsent: "We need your consent to send you the guide.",
      errorSend: "We couldn't send the form. Try again in a moment.",
      language: "Language"
    }
  };

  function normalize(code) {
    return code === "es" ? "es" : "en";
  }

  function currentCopy() {
    return copy[lang] || copy.en;
  }

  function guideUrl(code) {
    return code === "es" ? GUIDE_URL_ES : GUIDE_URL_EN;
  }

  function resolveGuideLanguage() {
    var select = document.getElementById("guide-language");
    var chosen = select ? select.value : "";
    if (chosen === "es" || chosen === "en") return chosen;
    return lang === "es" ? "es" : "en";
  }

  function applyDownloadLinks() {
    document.querySelectorAll("[data-guide-download]").forEach(function (link) {
      var code = link.getAttribute("data-guide-download");
      if (code === "es" || code === "en") link.href = guideUrl(code);
    });
  }

  function photoSrcset(base, code) {
    return (
      "img/" + base + "-" + code + "-640.webp 640w, " +
      "img/" + base + "-" + code + "-1200.webp 1200w, " +
      "img/" + base + "-" + code + "-1600.webp 1600w"
    );
  }

  function applyMeta(code) {
    var meta = window.__vlMeta && window.__vlMeta[code];
    if (!meta) return;
    document.title = meta.title;
    var description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute("content", meta.description);
    var pairs = [
      ['meta[property="og:title"]', meta.title],
      ['meta[property="og:description"]', meta.description],
      ['meta[name="twitter:title"]', meta.title],
      ['meta[name="twitter:description"]', meta.description]
    ];
    pairs.forEach(function (pair) {
      var node = document.querySelector(pair[0]);
      if (node) node.setAttribute("content", pair[1]);
    });
    if (meta.image) {
      var ogImage = document.querySelector('meta[property="og:image"]');
      var twitterImage = document.querySelector('meta[name="twitter:image"]');
      if (ogImage) ogImage.setAttribute("content", meta.image);
      if (twitterImage) twitterImage.setAttribute("content", meta.image);
    }
    var locale = document.querySelector('meta[property="og:locale"]');
    if (locale) {
      locale.setAttribute("content", code === "es" ? "es_AR" : "en_US");
    }
  }

  function applyLeadMode() {
    document.documentElement.setAttribute("data-lead", leadEnabled ? "form" : "download");
    document.querySelectorAll("[data-lead-form]").forEach(function (node) {
      node.hidden = !leadEnabled;
    });
    document.querySelectorAll("[data-lead-download]").forEach(function (node) {
      node.hidden = leadEnabled;
    });
    var form = document.getElementById("lead-form");
    if (form) form.hidden = !leadEnabled;
  }

  function applyLanguage(code, persist) {
    lang = normalize(code);
    document.documentElement.lang = lang;
    document.documentElement.setAttribute("data-lang", lang);
    if (persist) {
      try {
        localStorage.setItem(LANG_KEY, lang);
      } catch (err) {}
    }
    applyMeta(lang);

    document.querySelectorAll("[data-set-lang]").forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-set-lang") === lang ? "true" : "false");
    });
    document.querySelectorAll(".lang-switch").forEach(function (group) {
      group.setAttribute("aria-label", currentCopy().language);
    });
    document.querySelectorAll("[data-ph-en]").forEach(function (field) {
      field.placeholder = field.getAttribute("data-ph-" + lang) || field.getAttribute("data-ph-en") || "";
    });
    document.querySelectorAll("option[data-en]").forEach(function (option) {
      option.textContent = option.getAttribute("data-" + lang) || option.getAttribute("data-en") || option.textContent;
    });

    document.querySelectorAll("[data-photo]").forEach(function (img) {
      var base = img.getAttribute("data-photo");
      if (!base) return;
      var shown = img.getAttribute("src") || "";
      var next = "img/" + base + "-" + lang + "-";
      var alt = img.getAttribute(lang === "es" ? "data-alt-es" : "data-alt-en") || img.alt;
      if (shown.indexOf(next) === 0) {
        img.alt = alt;
        return;
      }
      img.srcset = photoSrcset(base, lang);
      img.src = "img/" + base + "-" + lang + "-1200.webp";
      img.alt = alt;
    });
    document.querySelectorAll("[data-photo-link]").forEach(function (link) {
      var base = link.getAttribute("data-photo-link");
      if (base) link.href = "img/" + base + "-" + lang + "-1600.webp";
    });

    var guideLanguage = document.getElementById("guide-language");
    if (guideLanguage && guideLanguage.getAttribute("data-touched") !== "true") {
      guideLanguage.value = lang;
    }
    applyDownloadLinks();
  }

  applyLeadMode();

  document.querySelectorAll("[data-set-lang]").forEach(function (button) {
    button.addEventListener("click", function () {
      applyLanguage(button.getAttribute("data-set-lang"), true);
    });
  });

  applyLanguage(lang, false);

  var heroCta = document.getElementById("hero-cta");
  if (heroCta) {
    heroCta.addEventListener("click", function () {
      if (typeof window.gtag === "function") {
        window.gtag("event", "guide_cta_click");
      }
    });
  }

  document.querySelectorAll("[data-guide-download]").forEach(function (link) {
    link.addEventListener("click", function () {
      if (typeof window.gtag === "function") {
        window.gtag("event", "guide_download", {
          language: link.getAttribute("data-guide-download") || lang,
          guide: "villa-de-leyva"
        });
      }
    });
  });

  var form = document.getElementById("lead-form");
  if (!form || !leadEnabled) return;

  var errorBox = document.getElementById("form-error");
  var thanks = document.getElementById("thanks");
  var submitBtn = document.getElementById("submit-btn");
  var guideLanguage = document.getElementById("guide-language");

  if (guideLanguage) {
    guideLanguage.addEventListener("change", function () {
      guideLanguage.setAttribute("data-touched", "true");
    });
  }

  function showError(message) {
    if (!errorBox) return;
    errorBox.hidden = !message;
    errorBox.textContent = message || "";
  }

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.querySelectorAll('[data-label="idle"]').forEach(function (node) {
      node.hidden = busy;
    });
    submitBtn.querySelectorAll('[data-label="busy"]').forEach(function (node) {
      node.hidden = !busy;
    });
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function utm(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || "";
    } catch (err) {
      return "";
    }
  }

  document.querySelectorAll(".check a").forEach(function (link) {
    link.addEventListener("click", function (clickEvent) {
      clickEvent.stopPropagation();
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!LEAD_ENDPOINT) return;
    showError("");

    var name = (form.name.value || "").trim();
    var email = (form.email.value || "").trim();
    var consent = form.consent && form.consent.checked;
    var honeypot = form.honeypot ? form.honeypot.value : "";
    var selectedGuide = resolveGuideLanguage();

    if (!name) {
      showError(currentCopy().errorName);
      form.name.focus();
      return;
    }
    if (!validEmail(email)) {
      showError(currentCopy().errorEmail);
      form.email.focus();
      return;
    }
    if (!consent) {
      showError(currentCopy().errorConsent);
      if (form.consent) form.consent.focus();
      return;
    }

    var params = new URLSearchParams();
    params.set("name", name);
    params.set("email", email);
    params.set("country", (form.country.value || "").trim());
    params.set("travel_month", form.travel_month.value || "");
    params.set("trip_length", form.trip_length.value || "");
    params.set("guide_language", selectedGuide);
    params.set("newsletter_opt_in", form.newsletter && form.newsletter.checked ? "yes" : "no");
    params.set("consent", "yes");
    params.set("page_language", lang);
    params.set("timestamp", new Date().toISOString());
    params.set("referrer", document.referrer || "");
    params.set("utm_source", utm("utm_source"));
    params.set("utm_medium", utm("utm_medium"));
    params.set("utm_campaign", utm("utm_campaign"));
    params.set("honeypot", honeypot || "");
    params.set("guide", "villa-de-leyva");

    setBusy(true);

    fetch(LEAD_ENDPOINT, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString()
    })
      .then(function () {
        try {
          localStorage.setItem("vl_guide_claimed", "1");
        } catch (err) {}
        if (!honeypot && typeof window.gtag === "function") {
          window.gtag("event", "generate_lead", {
            form: "villa_de_leyva_guide",
            guide_language: selectedGuide
          });
        }
        document.querySelectorAll(".thanks-email").forEach(function (node) {
          node.textContent = email;
        });
        applyDownloadLinks();
        form.hidden = true;
        if (thanks) {
          thanks.hidden = false;
          var thanksDownloads = document.getElementById("thanks-downloads");
          if (thanksDownloads) thanksDownloads.hidden = false;
          if (!honeypot) thanks.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      })
      .catch(function () {
        setBusy(false);
        showError(currentCopy().errorSend);
      });
  });
})();
