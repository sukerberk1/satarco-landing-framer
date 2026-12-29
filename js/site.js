/* SATARCO website. One shared script, no dependencies, no network requests, no storage. */
(function () {
  "use strict";
  var doc = document;
  doc.documentElement.classList.add("js");
  var SALES = "sales@satarco.com";
  var MAILTO_LIMIT = 1800;

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  /* Header: class "solid" once scrolled or while the menu is open (only the home page has a transparent state) */
  var headEl = $(".site-head"), toggle = $(".nav-toggle"), nav = $("#site-nav");
  function solid() { if (headEl) headEl.classList.toggle("solid", window.scrollY > 24 || (nav && nav.classList.contains("open"))); }
  window.addEventListener("scroll", solid, { passive: true });
  solid();
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* While the menu is open the page behind it is inert and does not scroll */
  function setNav(open) {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Menu");
    doc.documentElement.classList.toggle("nav-open", open);
    $$("main, .site-foot").forEach(function (el) { el.inert = open; });
    solid();
  }
  function closeNav() { setNav(false); }
  if (toggle && nav) {
    toggle.addEventListener("click", function () { setNav(!nav.classList.contains("open")); });
    if (window.matchMedia) {
      var wide = window.matchMedia("(min-width: 71.25em)");
      var onWide = function () { if (wide.matches && nav.classList.contains("open")) closeNav(); };
      if (wide.addEventListener) wide.addEventListener("change", onWide); else if (wide.addListener) wide.addListener(onWide);
    }
    $$("a", nav).forEach(function (a) { a.addEventListener("click", closeNav); });
    /* menu groups: a click opens one list and closes the other; in the narrow menu sheet they are plain headings */
    var grps = $$(".nav-grp", nav);
    var narrowNav = window.matchMedia ? window.matchMedia("(max-width: 71.24em)") : null;
    var closeGrps = function (keep) { grps.forEach(function (g) { if (g !== keep) g.setAttribute("aria-expanded", "false"); }); };
    var syncGrps = function () {
      var n = !!(narrowNav && narrowNav.matches);
      grps.forEach(function (g) { g.setAttribute("aria-expanded", n ? "true" : "false"); if (n) g.setAttribute("tabindex", "-1"); else g.removeAttribute("tabindex"); });
    };
    grps.forEach(function (g) {
      g.addEventListener("click", function () {
        if (narrowNav && narrowNav.matches) return;
        var open = g.getAttribute("aria-expanded") === "true";
        closeGrps(g); g.setAttribute("aria-expanded", open ? "false" : "true");
      });
    });
    if (grps.length) {
      syncGrps();
      if (narrowNav) { if (narrowNav.addEventListener) narrowNav.addEventListener("change", syncGrps); else if (narrowNav.addListener) narrowNav.addListener(syncGrps); }
      doc.addEventListener("click", function (e) { if (!(narrowNav && narrowNav.matches) && !(e.target.closest && e.target.closest(".has-sub"))) closeGrps(); });
      doc.addEventListener("keydown", function (e) {
        if (e.key !== "Escape" || (narrowNav && narrowNav.matches)) return;
        var o = grps.filter(function (g) { return g.getAttribute("aria-expanded") === "true"; })[0];
        if (o) { closeGrps(); o.focus(); }
      });
      nav.addEventListener("focusout", function (e) { if (!(narrowNav && narrowNav.matches) && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".has-sub"))) closeGrps(); });
    }
    /* a page restored from the browser's back/forward memory must not come back with the menu open */
    window.addEventListener("pageshow", function (e) { if (e.persisted && nav.classList.contains("open")) closeNav(); });
    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) { closeNav(); toggle.focus(); }
    });
  }

  /* Links to a section of the same page scroll smoothly; arriving from another page does not */
  if (!reduced) {
    doc.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest("a[href^='#']") : null;
      var t = a && a.getAttribute("href").length > 1 ? doc.getElementById(a.getAttribute("href").slice(1)) : null;
      if (!t) return;
      e.preventDefault();
      t.scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.history && history.pushState) history.pushState(null, "", a.getAttribute("href"));
      /* keep keyboard order with the scroll position, as a normal anchor jump would */
      if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
      t.focus({ preventScroll: true });
    });
  }

  /* Copyright year, inserted automatically */
  $$("[data-year]").forEach(function (el) { el.textContent = " " + new Date().getFullYear(); });

  /* Entrance: blocks that start below the first viewport rise in once (not when arriving on a section link) */
  if ("IntersectionObserver" in window && !window.location.hash) {
    var vh = window.innerHeight || doc.documentElement.clientHeight;
    var blocks = $$(".sec-head, .cells, .plates, .flow, .entries > li").filter(function (b) { return b.getBoundingClientRect().top > vh; });
    var rv = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); rv.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    blocks.forEach(function (b) { b.classList.add("reveal"); rv.observe(b); });
  }

  /* Gas turbine parts, wide and high enough windows: the stage stays beside the entries and the section being read
     lifts its parts. The zone gets class "hot" and a mouseenter event, exactly as if it were hovered. A section control
     that is hovered or focused takes over until it is left; a tapped one holds until the next section is reached.
     No scroll lift under reduced motion. */
  var follow = $(".gp-follow");
  var followMq = window.matchMedia ? window.matchMedia("(min-width: 1140px) and (min-height: 540px)") : null;
  var noHover = window.matchMedia ? window.matchMedia("(hover: none)") : null;
  var followZone = "", followShown = "", held = false, tapZone = null;
  function followLayout() { return !!(follow && followMq && followMq.matches); }
  function followOn() { return followLayout() && !reduced; }
  function setZone(z, on) {
    if (z.classList.contains("hot") === on) return;
    z.classList.toggle("hot", on);
    z.dispatchEvent(new MouseEvent(on ? "mouseenter" : "mouseleave"));
  }
  function lift() {
    if (!follow || held || tapZone) return;
    var want = followOn() ? followZone : "";
    if (!want && !followShown) return;
    $$(".gp-zone", follow).forEach(function (z) { setZone(z, z.getAttribute("data-zone") === want); });
    followShown = want;
  }
  function onSection(id) {
    if (id === followZone) return;
    followZone = id;
    if (tapZone && followOn()) {
      /* a second, scripted tap releases the held section in turbine.js as well */
      var t = $(".gp-zone[data-zone='" + tapZone + "']", follow);
      if (t) t.click();
      tapZone = null;
    }
    lift();
  }

  /* Section bar: mark the section being read */
  var bar = $(".subnav:not(.pick)");
  if (bar && "IntersectionObserver" in window) {
    var barList = $("ul", bar), seen = {}, pairs = [];
    /* fade on the right edge while more labels can be scrolled to */
    var more = function () {
      bar.classList.toggle("more", barList.scrollWidth - barList.clientWidth - barList.scrollLeft > 4);
      bar.classList.toggle("less", barList.scrollLeft > 4);
    };
    barList.addEventListener("scroll", more, { passive: true });
    window.addEventListener("resize", more);
    more();
    $$("a[href^='#']", bar).forEach(function (a) {
      var t = doc.getElementById(a.getAttribute("href").slice(1));
      if (t) pairs.push({ link: a, target: t });
    });
    var mark = function () {
      var cur = null, past = null;
      pairs.forEach(function (p) { if (seen[p.target.id]) cur = p; });
      if (!cur) {
        /* between two sections the one just left stays marked (not after the last one) */
        pairs.forEach(function (p) { if (p.target.getClientRects().length && p.target.getBoundingClientRect().top < 120) past = p; });
        if (past && past !== pairs[pairs.length - 1]) cur = past;
      }
      pairs.forEach(function (p) {
        if (p === cur) {
          if (!p.link.hasAttribute("aria-current")) {
            p.link.setAttribute("aria-current", "true");
            /* keep the marked link in view when the bar scrolls sideways */
            var l = p.link.offsetLeft - barList.offsetLeft, r = l + p.link.offsetWidth;
            if (l < barList.scrollLeft + 32) barList.scrollLeft = l - 32;
            else if (r > barList.scrollLeft + barList.clientWidth - 32) barList.scrollLeft = r - barList.clientWidth + 32;
          }
        } else p.link.removeAttribute("aria-current");
      });
      onSection(cur ? cur.target.id : "");
    };
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { seen[en.target.id] = en.isIntersecting; });
      mark();
    }, { rootMargin: "-120px 0px -50% 0px" });
    pairs.forEach(function (p) { so.observe(p.target); });
    /* an instant jump (restored position, Home) may leave no observer change behind */
    var markQueued = false;
    window.addEventListener("scroll", function () {
      if (markQueued) return;
      markQueued = true;
      requestAnimationFrame(function () { markQueued = false; mark(); });
    }, { passive: true });
  }

  /* Gas path drawing: link the drawing zones and the station list */
  $$("[data-zone]").forEach(function (el) {
    var zone = el.getAttribute("data-zone"), isEntry = el.classList.contains("entry");
    function set(on) {
      /* beside the sticky stage the entries are lifted by scrolling, not by hover or focus */
      if (isEntry && followOn()) return;
      $$("[data-zone='" + zone + "']").forEach(function (o) { o.classList.toggle("hot", on); });
    }
    el.addEventListener("mouseenter", function () { set(true); });
    el.addEventListener("mouseleave", function () { set(false); });
    el.addEventListener("focusin", function () { set(true); });
    /* a click moves focus on to the section: the control stays lifted while the pointer is still on it */
    el.addEventListener("focusout", function () { if (el.matches(":hover")) return; set(false); });
  });

  /* Sticky stage: hovering, focusing or tapping a section control takes over from the scroll position */
  if (follow && followMq) {
    var zoneCtl = $$(".gp-zone, .stage-index [data-zone]", follow), stageIndex = $(".stage-index", follow);
    var busy = function () { return zoneCtl.some(function (x) { return x.matches(":hover") || x === doc.activeElement; }); };
    var release = function () { if (held && !busy()) { held = false; lift(); } };
    zoneCtl.forEach(function (ctl) {
      var zone = ctl.getAttribute("data-zone");
      var take = function () {
        if (!followOn()) return;
        held = true;
        $$(".gp-zone", follow).forEach(function (z) { if (z.getAttribute("data-zone") !== zone) setZone(z, false); });
      };
      /* only real pointer events: lift() sends scripted ones to the same elements */
      ctl.addEventListener("mouseenter", function (e) { if (e.isTrusted && !(noHover && noHover.matches)) take(); });
      ctl.addEventListener("mouseleave", function (e) { if (e.isTrusted) release(); });
      ctl.addEventListener("focusin", take);
      ctl.addEventListener("focusout", function () { setTimeout(release, 0); });
      if (ctl.classList.contains("gp-zone")) {
        ctl.addEventListener("click", function () {
          if (!noHover || !noHover.matches) return;
          /* same toggle as the tap handler in turbine.js */
          tapZone = tapZone === zone ? null : zone;
          held = false;
          setTimeout(lift, 0);
        });
      }
    });
    /* while the section list is hidden, the zone links are the keyboard's way to a section */
    var zoneTabs = function () {
      var on = followLayout() && (!stageIndex || window.getComputedStyle(stageIndex).display === "none");
      $$(".gp-zone", follow).forEach(function (z) { z.tabIndex = on ? 0 : -1; });
    };
    var onFollowMq = function () { held = false; zoneTabs(); lift(); };
    if (followMq.addEventListener) followMq.addEventListener("change", onFollowMq); else if (followMq.addListener) followMq.addListener(onFollowMq);
    window.addEventListener("resize", zoneTabs);
    zoneTabs();
  }

  /* Platform list: filter the model rows by model code or second label */
  var finder = $("#model-filter");
  if (finder) {
    var norm = function (s) { return s.toUpperCase().replace(/[^A-Z0-9]/g, ""); };
    var modelRows = $$(".fam .index.models li").map(function (li) {
      var keys = $$(".ix-t, .ix-d", li).map(function (s) { return norm(s.textContent); });
      keys.push(keys.join(""));
      return { li: li, keys: keys, fam: li.closest(".fam").id };
    });
    var modelCount = $("#model-count"), famBox = $(".fam").parentNode;
    /* class bar: one turbine class at a time, the marked one again shows all */
    var famPick = "", famLinks = $$(".subnav.pick a[data-fam]");
    var ask = $(".fam-ask"), askHref = ask ? ask.getAttribute("href") : "";
    var filterModels = function () {
      var typed = finder.value.trim(), n = 0;
      /* every typed word has to occur in the model code, the second label or both written together */
      var words = typed.split(/[\s,]+/).map(norm).filter(Boolean), on = words.length > 0;
      modelRows.forEach(function (r) {
        var hit = (!famPick || r.fam === famPick) && words.every(function (w) { return r.keys.some(function (k) { return k.indexOf(w) > -1; }); });
        r.li.hidden = !hit;
        if (hit) n++;
      });
      $$(".fam").forEach(function (f) { f.hidden = !$(".index.models li:not([hidden])", f); });
      famBox.classList.toggle("filtered", on);
      famBox.classList.toggle("no-match", on && !n);
      modelCount.textContent = on ? n + " / " + modelRows.length + " models" : "";
      /* nothing found: the enquiry link takes the typed text along as the model */
      if (ask) ask.setAttribute("href", on && !n ? "contact.html?type=gas-turbine&model=" + encodeURIComponent(typed.slice(0, 80)) : askHref);
    };
    finder.addEventListener("input", filterModels);
    famLinks.forEach(function (a) {
      a.setAttribute("role", "button");
      a.setAttribute("aria-pressed", "false");
      a.addEventListener("click", function (e) {
        e.preventDefault();
        famPick = famPick === a.getAttribute("data-fam") ? "" : a.getAttribute("data-fam");
        famLinks.forEach(function (l) {
          var on = l.getAttribute("data-fam") === famPick;
          l.setAttribute("aria-pressed", on ? "true" : "false");
          if (on) l.setAttribute("aria-current", "true"); else l.removeAttribute("aria-current");
        });
        filterModels();
      });
    });
    filterModels();
    /* A click on a model keeps the visitor on the page: the model is marked and a bar at the bottom carries it to the enquiry form */
    var pickBar = doc.createElement("div"), picked = null;
    pickBar.className = "pick-bar";
    pickBar.hidden = true;
    pickBar.setAttribute("role", "status");
    pickBar.innerHTML = '<span class="pick-l">Selected model</span><strong class="pick-m"></strong><a class="btn btn-light btn-sm pick-go" href="contact.html?type=gas-turbine">Start enquiry</a><button type="button" class="pick-x" aria-label="Clear the selected model">\u00d7</button>';
    doc.body.appendChild(pickBar);
    var modelLinks = $$(".fam .index.models a");
    var setPick = function (a) {
      picked = a;
      modelLinks.forEach(function (l) {
        var on = l === a;
        l.classList.toggle("picked", on);
        l.setAttribute("aria-pressed", on ? "true" : "false");
        $(".ix-a", l).textContent = on ? "\u2713" : "\u2192";
      });
      pickBar.hidden = !a;
      doc.body.classList.toggle("has-pick", !!a);
      if (a) {
        $(".pick-m", pickBar).textContent = decodeURIComponent(a.getAttribute("href").split("model=")[1] || "");
        $(".pick-go", pickBar).setAttribute("href", a.getAttribute("href"));
      }
    };
    modelLinks.forEach(function (l) {
      l.setAttribute("role", "button");
      l.setAttribute("aria-pressed", "false");
      l.setAttribute("title", l.getAttribute("title").replace("Start an enquiry for", "Select"));
      l.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        setPick(picked === l ? null : l);
      });
      l.addEventListener("keydown", function (e) { if (e.key === " ") { e.preventDefault(); l.click(); } });
    });
    $(".pick-x", pickBar).addEventListener("click", function () { var was = picked; setPick(null); if (was) was.focus(); });
    $$(".famc-list .cap").forEach(function (c) { c.textContent = "Select your model"; });
    /* a section link to a family that is filtered out clears the filter first */
    doc.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a[href^='#']") : null;
      var t = a && a.getAttribute("href").length > 1 ? doc.getElementById(a.getAttribute("href").slice(1)) : null;
      if (t && t.hidden) { finder.value = ""; filterModels(); }
    }, true);
  }

  /* Enquiry form: sent through the website (Netlify Forms); if that fails, the text is offered for an e-mail */
  var form = $("#enquiry");
  if (form) {
    /* Links from the platform list carry the model and equipment type */
    var params = new URLSearchParams(window.location.search);
    var typeMap = { "gas-turbine": "Gas turbine", "auxiliary": "Auxiliary system / BOP" };
    var pModel = params.get("model"), pType = params.get("type");
    var prefilled = [];
    if (pType && typeMap[pType]) { form.elements.equipment.value = typeMap[pType]; prefilled.push(form.elements.equipment); }
    if (pModel) { form.elements.model.value = pModel.slice(0, 80); prefilled.push(form.elements.model); }
    /* the fields filled in from the link are marked until the visitor changes them */
    prefilled.forEach(function (el) {
      var unmark = function () { el.removeAttribute("data-prefilled"); el.removeEventListener("input", unmark); el.removeEventListener("change", unmark); };
      el.setAttribute("data-prefilled", "");
      el.addEventListener("input", unmark);
      el.addEventListener("change", unmark);
    });
    /* and a model handed over from the platform list is brought into view when it starts below the first screen */
    if (pModel && !window.location.hash &&
        prefilled[prefilled.length - 1].getBoundingClientRect().bottom > (window.innerHeight || doc.documentElement.clientHeight)) {
      form.scrollIntoView({ block: "start" });
    }

    form.noValidate = true;
    var MSG = {
      required: "Please fill in this field.",
      choose: "Please choose an option.",
      email: "Please enter a valid e-mail address.",
      parts: "Add at least one part number or a short description of the part."
    };
    var fields = $$("[data-field]", form);
    var fallback = $("#form-fallback");

    /* Character counters for the free-text fields */
    $$("[data-count]", form).forEach(function (out) {
      var el = doc.getElementById(out.getAttribute("data-count"));
      var max = el.maxLength;
      function upd() {
        var full = el.value.length >= max;
        out.classList.toggle("full", full);
        out.setAttribute("aria-live", full ? "polite" : "off");
        out.textContent = el.value.length + " / " + max;
      }
      el.addEventListener("input", upd);
      upd();
    });

    function check(el) {
      var v = el.value.trim(), msg = "";
      if (el.hasAttribute("required") && !v) msg = el.name === "parts" ? MSG.parts : el.tagName === "SELECT" ? MSG.choose : MSG.required;
      else if (el.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = MSG.email;
      var err = doc.getElementById(el.id + "-err");
      err.textContent = msg;
      if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
      return !msg;
    }
    fields.forEach(function (el) {
      el.addEventListener("blur", function () { if (el.hasAttribute("aria-invalid")) check(el); });
      el.addEventListener("input", function () { if (el.hasAttribute("aria-invalid")) check(el); });
    });

    var sent = $("#form-sent"), sendBtn = $("button[type=submit]", form), sending = false;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;
      var firstBad = null;
      fields.forEach(function (el) { if (!check(el) && !firstBad) firstBad = el; });
      fallback.hidden = true;
      sent.hidden = true;
      if (firstBad) { firstBad.focus(); return; }
      prefilled.forEach(function (el) { el.removeAttribute("data-prefilled"); });
      var f = form.elements;
      function val(n) { return f[n].value.trim().replace(/\r?\n/g, "\r\n"); }
      var subject = "Enquiry: " + val("equipment") + ", " + val("model") + ", " + val("company");
      var body = [
        "Enquiry from the SATARCO website",
        "",
        "Name: " + val("name"),
        "Company: " + val("company"),
        "E-mail: " + val("email"),
        "",
        "Equipment type: " + val("equipment"),
        "Model: " + val("model"),
        "Unit / serial no.: " + (val("unit") || "-"),
        "Enquiry type: " + val("enquiry"),
        "Planned outage date: " + (val("outage") || "-"),
        "",
        "Part numbers & quantities:",
        val("parts"),
        "",
        "Message:",
        val("message") || "-"
      ].join("\r\n");
      /* If sending fails, the same text is offered for the visitor's own e-mail program */
      function failed() {
        var href = "mailto:" + SALES + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
        var box = $("#fallback-text"), mail = $("#fallback-mail");
        box.value = "To: " + SALES + "\r\nSubject: " + subject + "\r\n\r\n" + body;
        $("#fallback-done").textContent = "";
        mail.hidden = href.length > MAILTO_LIMIT;
        mail.href = mail.hidden ? "mailto:" + SALES : href;
        fallback.hidden = false;
        box.setSelectionRange(0, 0);
        box.scrollTop = 0;
        fallback.scrollIntoView({ block: "nearest" });
      }
      function done() { sending = false; sendBtn.disabled = false; sendBtn.textContent = "Send"; sendBtn.classList.remove("is-sending"); }
      var data = new URLSearchParams(new FormData(form));
      sending = true; sendBtn.disabled = true; sendBtn.textContent = "Sending\u2026"; sendBtn.classList.add("is-sending");
      if (!window.fetch) { done(); form.submit(); return; }
      fetch(window.location.pathname, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: data.toString() })
        .then(function (res) {
          done();
          if (!res.ok) { failed(); return; }
          form.reset();
          $$("[data-count]", form).forEach(function (out) { var el = doc.getElementById(out.getAttribute("data-count")); out.textContent = "0 / " + el.maxLength; out.classList.remove("full"); });
          sent.hidden = false;
          sent.focus({ preventScroll: true });
          sent.scrollIntoView({ block: "nearest" });
        })
        .catch(function () { done(); failed(); });
    });

    $("#fallback-copy").addEventListener("click", function () {
      var box = $("#fallback-text"), done = $("#fallback-done");
      function ok() { done.textContent = "Copied. Paste it into an e-mail to " + SALES + "."; }
      function manual() {
        box.focus(); box.select();
        try { if (doc.execCommand("copy")) ok(); else done.textContent = "Select the text and copy it."; }
        catch (err) { done.textContent = "Select the text and copy it."; }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(ok, manual);
      else manual();
    });
  }
})();

/* Image protection: no context menu, no drag and no long-press save on pictures and the 3D stage.
   A deterrent only: screenshots and the browser's developer tools cannot be blocked by a web page. */
(function () {
  var sel = "img, picture, svg image, canvas, figure, .feat-fig, .page-head, .hero-home, .tile, .reach-map, .gp-stage";
  function hit(e) { return e.target && e.target.closest && e.target.closest(sel); }
  document.addEventListener("contextmenu", function (e) { if (hit(e)) e.preventDefault(); });
  document.addEventListener("dragstart", function (e) { if (hit(e)) e.preventDefault(); });
})();

/* 3D stage: while the model starts, a loading bar is shown instead of the flat drawing (site.css).
   If the model has not started a few seconds after the page has loaded, the flat drawing is shown after all. */
(function () {
  function settle() {
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll("[data-gp]"), function (st) { if (!st.classList.contains("gl")) st.classList.add("nogl"); });
    }, 4000);
  }
  if (document.readyState === "complete") settle(); else window.addEventListener("load", settle);
})();
