/* Hisense U7Q PRO (55U70QEVS / Q0804) \u2014 "Minimal Glass" native Home.
 *
 * Own design fork of the MIT Free My TV native component (JacksonDCollins,
 * via alvidaa's tools/launcher-host) with the 75U8QTUK build adjustments
 * (vendor vidaahub icons, guarded tts/routeFocus, merged apps+inputs).
 * Differences here are ours: rotating image wallpaper gallery (crossfade,
 * served over HTTP by the local bridge), glass capsule nav, dock rail and
 * glass panels, Spanish UI. No XHR (SDK data only), no WebGL, no
 * canvas; animations restricted to transform/opacity/background-color.
 */
(function (root) {
  "use strict";

  // Assets live in the vendor's unused Art-mode cache, reachable through the UI's var/local symlink
  // (/APPS/hisenseUI_applications/UI/art/cache): file:///hisenseUI paints, so no HTTP server is needed.
  var WALL_BASE = "file:///hisenseUI/var/local/artCache/minimal-glass/";
  var GALLERY = [
    { id: "beach-path", label: "Camino de playa", file: "beach-path.jpg" },
    { id: "cat-vibin", label: "Gato zen", file: "cat-vibin.jpg" },
    { id: "city-harbor", label: "Puerto urbano", file: "city-harbor.jpg" },
    { id: "cloud-coffee", label: "Caf\u00e9 y nubes", file: "cloud-coffee.jpg" },
    { id: "clouds-3", label: "Nubes", file: "clouds-3.jpg" },
    { id: "cold-alley", label: "Calle fr\u00eda", file: "cold-alley.jpg" },
    { id: "dominik-mayer-25", label: "Dominik Mayer", file: "dominik-mayer-25.jpg" },
    { id: "gentlemen-sunset", label: "Caballeros al sol", file: "gentlemen-sunset.jpg" },
    { id: "kitty", label: "Kitty", file: "kitty.jpg" },
    { id: "knight-sit", label: "Caballero sentado", file: "knight-sit.jpg" },
    { id: "knight-templar", label: "Templario", file: "knight-templar.jpg" },
    { id: "lighthouse-2", label: "Faro", file: "lighthouse-2.jpg" },
    { id: "math", label: "Matem\u00e1ticas", file: "math.jpg" },
    { id: "totoro-sunflowers", label: "Totoro", file: "my-neighbor-totoro-sunflowers.jpg" },
    { id: "panes", label: "Cristales", file: "panes.jpg" },
    { id: "pistachio-tea", label: "T\u00e9 pistacho", file: "pistachio-tea.jpg" },
    { id: "sunset", label: "Atardecer", file: "sunset.jpg" },
    { id: "voyager-8", label: "Voyager", file: "voyager-8.jpg" }
  ];
  var ROTATE_MS = 10 * 60 * 1000;
  var SETTINGS_BACKDROP = true;
  var VERSION = "__MG_VERSION__";   // replaced by scripts/build.cjs with `git describe`
  var PREF_ROWS = ["Hide apps", "Favorites", "Reorder favorites", "Wallpaper", "Auto switch", "About"];
  var SUB_SCREENS = ["hide", "edit", "reorder", "wall"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  var INPUT_ICONS = WALL_BASE + "inputs/";
  // Uniform dark tiles (scripts/app-icons.py), keyed by the app name lower-cased with non-alphanumerics
  // stripped ("TV Channels▶" -> "tvchannels", "Disney+" -> "disney")
  var APP_ICONS = { tvchannels: "tvchannels.png", youtube: "youtube.png", netflix: "netflix.png", disney: "disney.png",
    primevideo: "prime.png", spotify: "spotify.png", spotifymusicpodcasts: "spotify.png", appletv: "appletv.png", hbomax: "hbomax.png",
    appstore: "appstore.png", tvbrowser: "browser.png", stremio: "stremio.png", twitch: "twitch.png", nuvio: "nuvio.png",
    jellyfin: "jellyfin.png" };
  // Inputs are keyed by the TV's sourceId ("HDMI1", "AirPlay", ...). Names and device types come from the TV:
  // the name you gave the input in the TV settings, else the HDMI-CEC device name, else "HDMI 1".
  // INPUT_ORDER: sourceIds placed first; the rest follow with connected HDMI devices first, then the TV's order.
  var INPUT_ORDER = [];
  // All: apps that sit after the inputs on their row, and the order of the remaining apps (keyed like APP_ICONS;
  // apps not listed keep the TV's order after these)
  var INPUT_ROW_APPS = ["nuvio"];
  var APP_ORDER = ["appletv", "hbomax", "twitch", "spotify", "spotifymusicpodcasts", "appstore", "tvbrowser"];
  // Auto switch (Preferences > Auto switch): null = every HDMI input with an HDMI-CEC device behind it;
  // or a list of sourceIds, e.g. ["HDMI1"]. A fallback: devices that switch the TV themselves (CEC) still win.
  var AUTO_INPUTS = null;
  // TV input icon font name -> glyph-<name>.png (scripts/input-icons.py)
  var INPUT_GLYPHS = { "v-op-ic-game": "game", "v-op-ic-hdmi": "hdmi", "v-op-ic-tv": "tv", "v-op-ic-airplay": "airplay",
    "v-op-ic-cast": "mirror", "v-op-ic-content-sharing": "media", "v-op-ic-music": "music", "v-op-ic-avs": "av" };
  var AUTO_SWITCH_MS = 5000;
  var SIGNAL_POLL_MS = 2000;   // input list re-read while the home shows (a signal change is not known to emit an event)
  // Measured on Q0804: file:///hisenseUI/... paints (it resolves through the UI's var/local symlinks),
  // as do the bridge and PNG/JPEG data: URIs; direct file:///APPS/... paths do not.
  var LOCAL_ICON = /^(var\/local\/storeAppIcon\/|file:\/\/\/hisenseUI\/|http:\/\/127\.0\.0\.1:8770\/|data:image\/(png|jpeg|webp);base64,)/i;
  var VENDOR_ICON = /^https:\/\/img\.vidaahub\.com\//i;

    root.AlvidaaNativeComponent = function (sdk) {
        try { return buildComponent(sdk); }
        catch (error) {
            var message = "Factory error: " + String(error && error.message || error);
            root.AlvidaaHomeError = message;
            return {
                name: "Launcher",
                data: function () { return { msg: message }; },
                render: function (h) {
                    return h("div", { style: { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", backgroundColor: "#101318", color: "#F2F3F5", fontSize: "34px", fontFamily: "Arial, sans-serif", padding: "80px" } }, [this.msg]);
                }
            };
        }
    };

    function buildComponent(sdk) {
    var keys = sdk.key.KEYMAP;
    var TOP = ["Home", "All", "Settings", "Preferences"];

    function id(app) { return String(app.appId); }
    function appKey(app) { return String(app.appName || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
    function appRank(app) { var r = APP_ORDER.indexOf(appKey(app)); return r < 0 ? APP_ORDER.length : r; }
    // stock app.js reads hasSignal; other VIDAA builds use the MQTT names (see alvidaa signalOf)
    function signalOf(input) {
      return [input.hasSignal, input.has_signal, input.isSignal, input.is_signal].some(function (v) {
        return v === true || v === 1 || v === "1" || v === "true";
      });
    }
    function isHdmi(input) { return /^HDMI\d+$/i.test(String(input && input.sourceId)); }
    // only physical inputs mean something by "signal": AirPlay and the sharing inputs always report one
    function isPhysical(input) { return input.sourceType === "physicalInput" || isHdmi(input); }
    function autoEligible(input) {
      if (!input || input.sourceId == null) return false;
      if (AUTO_INPUTS) return AUTO_INPUTS.indexOf(String(input.sourceId)) >= 0;
      return isHdmi(input) && typeof input.deviceName === "string" && input.deviceName.trim() !== "";
    }
    function load() {
      try {
        var value = sdk.storage.get("alvidaa.freeMyTV");
        if (typeof value === "string") value = JSON.parse(value);
        return value && typeof value === "object" ? value : {};
      } catch (error) { root.AlvidaaHomeError = "load: " + String(error); return {}; }
    }
    function galleryFile(index) {
      var shot = GALLERY[((index % GALLERY.length) + GALLERY.length) % GALLERY.length];
      return WALL_BASE + shot.file;
    }
    function fixedFile(mode) {
      for (var i = 0; i < GALLERY.length; i++) {
        if (GALLERY[i].id === mode) return WALL_BASE + GALLERY[i].file;
      }
      return null;
    }
    function currentFile(mode, index) {
      if (mode === "none") return null;
      if (mode === "gallery") return galleryFile(index);
      return fixedFile(mode);
    }
    function wallpaperLabel(mode) {
      if (mode === "gallery") return "Gallery";
      if (mode === "none") return "None";
      for (var i = 0; i < GALLERY.length; i++) if (GALLERY[i].id === mode) return GALLERY[i].label;
      return "Gallery";
    }

    function readEulaLog() {
      try { var v = sdk.storage.get("alvidaa.eulaLog"); v = typeof v === "string" ? JSON.parse(v) : v; return v && v.page ? v : null; }
      catch (error) { return null; }
    }
    // VIDAA consent screens over a UI restart. Two pages, two causes:
    // - eulaNotice: a player's consent check ran before the kilby values loaded. Re-check every 2 s for 30 s and
    //   close the setting module once the vendor's own check reads accepted (vendor precedent: apc-service pops it too).
    // - privacyPolicy: the setting module's start-up check against the cloud found a new or updated consent id and
    //   cleared every box on purpose. Logged with the ids that triggered it. Closed (nothing ticked or saved) only when
    //   the sole new/updated id is pn4_enhance (ACR, declined, so never stored and "new" on every UI restart) and the
    //   EULA and privacy policy are already accepted: the vendor's own skip rule, which it enables only for the USA.
    // Hooked when the home's factory runs (before the home mounts) and again on start(); idempotent.
    function watchConsent() {
      var R = root._V_SDK_ && root._V_SDK_.router, biz = root._V_SDK_ && root._V_SDK_.biz;
      if (root.AlvidaaEulaHooked || !R || !R.router || typeof R.parseRoute !== "function" || !biz || !biz.eula) return;
      root.AlvidaaEulaHooked = true;
      var timer = null, tries = 0;
      function save(entry) {
        var d = new Date();
        entry.at = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + " " + d.getDate() + "/" + (d.getMonth() + 1);
        try { sdk.storage.set("alvidaa.eulaLog", entry); } catch (error) { root.AlvidaaHomeError = "eula log: " + String(error); }
        try { biz.file.writeSync("alvidaa-eula.log", JSON.stringify(entry), biz.file.PATH.UI); } catch (error) { /* SSH copy is optional */ }
        if (root.AlvidaaNativeActive) root.AlvidaaNativeActive.eulaLog = entry;
      }
      function accepted() { try { return !!biz.eula.checkAppEulaDppStatus(); } catch (error) { return "error"; } }
      function seen(route) {
        var name = R.parseRoute(route).name;
        if (name === "privacyPolicy") {
          var data = {};
          try { data = JSON.parse((route.query && route.query.eulaData) || "{}"); } catch (error) { data = { raw: String(route.query && route.query.eulaData).slice(0, 300) }; }
          var ids = (data.newIdArray || []).concat(data.updateIdArray || []);
          var onlyAcr = ids.length > 0 && ids.every(function (x) { return x === "pn4_enhance"; });
          var entry = { page: name, from: data.param && data.param.from, newIds: data.newIdArray, updatedIds: data.updateIdArray, list: data.list, accepted: accepted() };
          entry.closed = onlyAcr && entry.accepted === true;
          save(entry);
          if (entry.closed) setTimeout(function () { if (R.getCurrentPageName() === "privacyPolicy") R.popModule("setting"); }, 1500);
        } else if (name === "eulaNotice" && !timer) {
          tries = 0;
          timer = setInterval(function () {
            tries++;
            var ok = accepted();
            if (R.getCurrentPageName() !== "eulaNotice" || ok === true || tries >= 15) {
              clearInterval(timer); timer = null;
              if (ok === true && R.getCurrentPageName() === "eulaNotice") R.popModule("setting");
              save({ page: name, accepted: ok, tries: tries, closed: ok === true });
            }
          }, 2000);
        }
      }
      R.router.afterEach(function (to) { seen(to); });
      if (R.router.currentRoute) seen(R.router.currentRoute);
    }
    watchConsent();

    return {
      name: "Launcher",
      data: function () {
        var prefs = load();
        var wallMode = ["gallery", "none"].indexOf(prefs.wallMode) >= 0 || fixedFile(prefs.wallMode)
          ? prefs.wallMode : "gallery";
        var wallIndex = typeof prefs.wallIndex === "number" && isFinite(prefs.wallIndex) ? prefs.wallIndex : Math.floor(Math.random() * GALLERY.length);
        return {
          apps: [], sources: [], view: "home", zone: "shelf", index: 0,
          now: new Date(), width: root.innerWidth || 1920,
          status: "Starting services\u2026",
          favorites: Array.isArray(prefs.favorites) ? prefs.favorites.map(String) : null,
          hidden: Array.isArray(prefs.hidden) ? prefs.hidden.map(String) : [],
          moving: false,
          autoSwitch: prefs.autoSwitch !== false, pendingInput: null,
          eulaLog: readEulaLog(),
          wallMode: wallMode, wallIndex: wallIndex,
          bgA: currentFile(wallMode, wallIndex), bgB: "", bgBop: 0
        };
      },
      mounted: function () { this.start(); },
      activated: function () {
        this.hideBackdrop();
        this.eulaLog = readEulaLog() || this.eulaLog;
        // returning from settings is not returning from an app: keep the wallpaper
        if (root.AlvidaaFromSettings) root.AlvidaaFromSettings = false;
        else this.rotate();
        this.start();
        this.routeFocus();
      },
      deactivated: function () { this.stop(); },
      beforeDestroy: function () { this.stop(); },
      watch: { "$route": function () { this.routeFocus(); } },
      methods: {
        start: function () {
          if (this._running) return;
          // A home instance that started but never got stop() would keep its platform, timers and auto switch alive
          var previous = root.AlvidaaNativeActive;
          if (previous && previous !== this && typeof previous.stop === "function") previous.stop();
          this._running = true;
          this._live = null;   // the first input list is the baseline: nothing switches on returning home
          var vm = this;
          try {
            this._platform = root.AlvidaaNativePlatform(sdk, function (data) {
            vm.apps = data.apps.filter(function (app) {
              return app && app.appId != null && typeof app.appName === "string" &&
                app.appName.trim() && id(app) !== "vidaa-home" && id(app) !== "__alvidaa_input__undefined";
            });
            vm.sources = data.sources.filter(function (input) { return input && input.sourceId != null; });
            vm.status = data.errors.length ? data.errors.join("; ") :
              data.waiting ? "Waiting for TV data\u2026" :
              "Native \u00b7 " + vm.apps.length + " apps \u00b7 " + vm.sources.length + " inputs";
            vm.clamp();
            vm.watchSignals();
            });
            this._platform.start();
          } catch (error) {
            root.AlvidaaHomeError = "start: " + String(error && error.message || error);
            this.status = "Failed to start: " + String(error && error.message || error);
          }
          // the clock shows minutes; only touching `now` on a new minute avoids re-rendering every second
          this._clock = setInterval(function () {
            var d = new Date();
            if (d.getMinutes() !== vm.now.getMinutes()) vm.now = d;
          }, 1000);
          this._rotateTimer = setInterval(function () { vm.rotate(); }, ROTATE_MS);
          // Poll only the input list (local SDK) and touch `sources` only when a physical input's signal, name or
          // CEC device changes (green dot, tile name), so an idle home does not re-render every poll
          function inputsSignature(list) {
            return list.filter(function (input) { return input && input.sourceId != null && isPhysical(input); })
              .map(function (input) { return [input.sourceId, signalOf(input), input.rename, input.deviceName].join("|"); }).join(";");
          }
          this._signalPoll = setInterval(function () {
            if (!vm._running) return;
            try {
              var response = sdk.me.req("all-inputs").getData("getAllInputsData");
              var list = response && response.result;
              if (!Array.isArray(list)) return;
              vm.watchSignals(list);
              if (inputsSignature(list) !== inputsSignature(vm.sources)) {
                vm.sources = list.filter(function (input) { return input && input.sourceId != null; });
              }
            } catch (error) { root.AlvidaaHomeError = "signal poll: " + String(error && error.message || error); }
          }, SIGNAL_POLL_MS);
          this._resize = function () { vm.width = root.innerWidth || 1920; };
          if (root.addEventListener) root.addEventListener("resize", this._resize);
          this.routeFocus();
          // One key = one step: every home instance (and every start) replaces the single body listener,
          // and an event that already moved the focus is ignored (a remote tap once jumped up to 5 tiles).
          this._keyDown = function (event) {
            if (event.alvidaaHandled || root.AlvidaaKeyDown !== vm._keyDown) return;
            event.alvidaaHandled = true;
            if (sdk.router.isCurrentPathEqualTo("/Launcher") && vm.handleKey(event.keyCode)) {
              event.stopPropagation();
              vm.announce();
            }
          };
          if (root.document && root.document.body) {
            if (root.AlvidaaKeyDown) root.document.body.removeEventListener("key-down", root.AlvidaaKeyDown);
            root.AlvidaaKeyDown = this._keyDown;
            root.document.body.addEventListener("key-down", this._keyDown);
          }
          root.AlvidaaNativeActive = this;
          watchConsent();
        },
        rotate: function () {
          if (this.wallMode !== "gallery") return;
          var vm = this;
          this.wallIndex = this.wallIndex + 1;
          var file = galleryFile(this.wallIndex);
          if (!file || file === this.bgA) return;
          // B layers first render transparent, then fade in; A takes over once B is opaque
          this.cancelFade();
          this.bgB = file; this.bgBop = 0;
          this._fade = [
            setTimeout(function () { vm.bgBop = 1; }, 60),
            setTimeout(function () { vm.bgA = file; vm.bgBop = 0; }, 1600)
          ];
          this.save();
        },
        // Settings over the home instead of the last source: setting.open() and the core's launcher->setting
        // hook both switch to the last source; a direct push with needProcess=F skips the core hook (861.js)
        // and setting.open()'s own HDMI/AV switch. Falls back to open() if the Setting module is not ready.
        openSettingsOver: function (page) {
          var vm = this, R = root._V_SDK_ && root._V_SDK_.router;
          var prefix = R && R.MODULE_ROUTE_MAP && R.MODULE_ROUTE_MAP.setting;
          root.AlvidaaFromSettings = true;
          function inSettings() {
            try { return R.parseRoute(R.router.currentRoute).moduleName === "setting"; }
            catch (error) { return false; }
          }
          function fallback() {
            vm.hideBackdrop();
            vm.run(function () {
              return page === "quickSetting" ? sdk.me.req("setting").open("settings", { type: "quickSettings" })
                : vm._platform.openSettings();
            });
          }
          if (!R || typeof R.push !== "function" || !prefix) { fallback(); return; }
          this.hookSettings(R);
          var query = { needProcess: "F", from: "launcher" };
          if (page === "settings") query.timeToken = String(new Date().getTime());
          if (SETTINGS_BACKDROP) this.showBackdrop();
          try {
            var pushed = R.push({ path: "/" + prefix + "/setting/" + page, query: query });
            // a rejected push that still landed in settings (duplicate) needs no fallback
            if (pushed && typeof pushed.catch === "function") pushed.catch(function () { if (!inSettings()) fallback(); });
          } catch (error) {
            root.AlvidaaHomeError = "openSettingsOver: " + String(error && error.message || error);
            fallback();
          }
        },
        // Registered once: clear the backdrop when the route leaves the setting module, or when the source
        // or the running app really changes (the vendor re-sends these keys with unchanged values).
        hookSettings: function (R) {
          var vm = this;
          if (root.AlvidaaSettingsHooked) return;
          root.AlvidaaSettingsHooked = true;
          if (R.router && typeof R.router.afterEach === "function" && typeof R.parseRoute === "function") {
            R.router.afterEach(function (to) {
              var module = R.parseRoute(to).moduleName;
              if (module === "setting") return;
              if (module !== "launcher") root.AlvidaaFromSettings = false;
              vm.hideBackdrop();
            });
          }
          var biz = root._V_SDK_ && root._V_SDK_.biz;
          if (!biz || !biz.model || typeof biz.model.on !== "function") return;
          ["kilby.sl2.str.source.current.path", "kilby.sl2.str.source.app.current"].forEach(function (key) {
            biz.model.on(key, function (value) {
              if (root.AlvidaaBackdrop && value !== root.AlvidaaBackdropSource[key]) vm.hideBackdrop();
            });
          });
        },
        // Paint the home's blurred wallpaper behind the router-view while the setting module is showing.
        showBackdrop: function () {
          var el = root.document && root.document.querySelector(".global-wrapper");
          var biz = root._V_SDK_ && root._V_SDK_.biz;
          if (!el || !this.bgA) return;
          el.style.backgroundColor = "#0B0C0F";
          el.style.backgroundImage = "url(" + JSON.stringify(this.bgA.replace(WALL_BASE, WALL_BASE + "blur/")) + ")";
          el.style.backgroundSize = "cover";
          el.style.backgroundPosition = "center";
          root.AlvidaaBackdropSource = {};
          try {
            root.AlvidaaBackdropSource["kilby.sl2.str.source.current.path"] = biz.source.getCurrentPath();
            root.AlvidaaBackdropSource["kilby.sl2.str.source.app.current"] = biz.source.getCurrentAppSource();
          } catch (error) { root.AlvidaaHomeError = "backdrop source: " + String(error); }
          root.AlvidaaBackdrop = true;
        },
        hideBackdrop: function () {
          var el = root.document && root.document.querySelector(".global-wrapper");
          root.AlvidaaBackdrop = false;
          if (!el) return;
          el.style.backgroundImage = "";
          el.style.backgroundColor = "";
        },
        cancelFade: function () {
          if (this._fade) this._fade.forEach(clearTimeout);
          this._fade = null;
        },
        // Auto switch (Preferences > Auto switch): an auto-eligible input (see AUTO_INPUTS) that gains signal while
        // the home is on screen gets a toast, then its input after AUTO_SWITCH_MS. OK switches now, any other key cancels.
        liveAutoInputs: function (sources) {
          var vm = this, live = {}, order = [];
          (sources || []).forEach(function (source) {
            if (!autoEligible(source) || !signalOf(source)) return;
            var key = String(source.sourceId);
            if (live[key]) return;
            live[key] = { key: key, sourceId: source.sourceId, name: vm.sourceName(source) };
            order.push(key);
          });
          live.__order = order;
          return live;
        },
        // Names of the inputs auto switch watches, for the Preferences pane
        autoInputNames: function () {
          var vm = this;
          return this.sources.filter(autoEligible).map(function (source) { return vm.sourceName(source); });
        },
        watchSignals: function (sources) {
          var live = this.liveAutoInputs(sources || this.sources), previous = this._live;
          this._live = live;
          if (!previous) return;   // baseline: a device already on when the home appeared never switches
          if (this.pendingInput && !live[this.pendingInput.key]) this.cancelAutoSwitch(false);
          if (!this._running || !this.autoSwitch || this.pendingInput) return;
          if (!sdk.router.isCurrentPathEqualTo("/Launcher")) return;
          for (var i = 0; i < live.__order.length; i++) {
            var key = live.__order[i];
            if (!previous[key]) { this.startAutoSwitch(live[key]); return; }
          }
        },
        startAutoSwitch: function (input) {
          var vm = this;
          this.cancelAutoSwitch(false);
          this.pendingInput = input;
          this._autoTimer = setTimeout(function () {
            vm._autoTimer = null;
            if (vm.pendingInput !== input) return;
            // settings opened over the home in the meantime: the home is not showing, so do not switch
            vm.cancelAutoSwitch(sdk.router.isCurrentPathEqualTo("/Launcher"));
          }, AUTO_SWITCH_MS);
        },
        cancelAutoSwitch: function (now) {
          var vm = this, input = this.pendingInput;
          clearTimeout(this._autoTimer);
          this._autoTimer = null;
          this.pendingInput = null;
          if (now && input && this._platform) this.run(function () { return vm._platform.changeSource(input.sourceId); });
        },
        announce: function () {
          try {
            if (!sdk.tts || !sdk.tts.isEnable() || !sdk.router.isCurrentPathEqualTo("/Launcher")) return;
            var item = this.zone === "top" ? TOP[this.index] : this.list()[this.index];
            var label = typeof item === "string" ? item : item && (item.appName || this.sourceName(item));
            if (label) sdk.tts.speak((this.moving ? "Moving " : "") + label);
          } catch (error) { root.AlvidaaHomeError = "announce: " + String(error); return undefined; }
        },
        stop: function () {
          this._running = false;
          this.cancelAutoSwitch(false);
          if (this._platform) this._platform.stop();
          clearInterval(this._clock);
          clearInterval(this._rotateTimer);
          clearInterval(this._signalPoll);
          if (root.document && root.document.body) root.document.body.removeEventListener("key-down", this._keyDown);
          if (root.AlvidaaKeyDown === this._keyDown) root.AlvidaaKeyDown = null;
          if (root.removeEventListener) root.removeEventListener("resize", this._resize);
          if (root.AlvidaaNativeActive === this) root.AlvidaaNativeActive = null;
        },
        routeFocus: function () {
          try {
            var q = this.$route && this.$route.query || {};
            if (q.focusArea === "input" || Number(q.value) === keys.SOURCE || Number(q.value) === keys.KEYPAD_INPUT ||
                (sdk.apc.CMDMETHOD.KEY_INPUT_START != null && q.startLauncherFrom === sdk.apc.CMDMETHOD.KEY_INPUT_START)) {
              // the remote's source key: All, focused on the first input (they follow the favorites)
              this.show("apps");
              this.index = this.shelf().length;
              this.clamp();
            }
            else { this.view = "home"; this.zone = "shelf"; this.index = 0; this.moving = false; }
          } catch (error) {
            root.AlvidaaHomeError = "routeFocus: " + String(error);
            this.view = "home"; this.zone = "shelf"; this.index = 0; this.moving = false;
          }
        },
        save: function () {
          try {
            sdk.storage.set("alvidaa.freeMyTV", {
              favorites: this.favorites, hidden: this.hidden,
              wallMode: this.wallMode, wallIndex: this.wallIndex, autoSwitch: this.autoSwitch
            });
          } catch (error) { this.status = "Couldn't save preferences: " + error.message; }
        },
        localIcon: function (app) {
          var own = APP_ICONS[appKey(app)];
          if (own && !app.__alvidaaSource) return WALL_BASE + "apps/" + own;
          var candidates = [app.img, app.httpIcon, app.icon_web_url, app.icon_local_url,
            app.presetImg, app.icon, app.appIcon];
          for (var i = 0; i < candidates.length; i++) {
            var value = candidates[i];
            if (typeof value !== "string" || !value) continue;
            if (VENDOR_ICON.test(value)) return value;
            if (LOCAL_ICON.test(value)) {
              return value.indexOf("var/local/storeAppIcon/") === 0 ? "file:///hisenseUI/" + value : value;
            }
          }
          return "";
        },
        // A TV string that may be an i18n code ("LA0159" -> "Screen Sharing"); "HDMI1" reads "HDMI 1"
        tvText: function (value, fallback) {
          var text = String(value || "");
          if (/^[A-Z]{2,4}[0-9]{4,}$/.test(text) && sdk.i18n && sdk.i18n.t) {
            try { var translated = sdk.i18n.t(text); if (translated && translated !== text) return translated; }
            catch (error) { root.AlvidaaHomeError = "i18n: " + String(error); }
            return fallback || text;
          }
          return text.replace(/^HDMI\s*(\d+)$/i, "HDMI $1");
        },
        // Your name for the input (TV settings) > the HDMI-CEC device name > the port ("HDMI 1")
        sourceName: function (input) {
          var name = input.name || String(input.sourceId);
          var renamed = input.rename && input.rename !== input.name;
          if (renamed) return this.tvText(input.rename, this.tvText(name));
          if (typeof input.deviceName === "string" && input.deviceName.trim()) return input.deviceName.trim();
          return this.tvText(name);
        },
        // The port under the name, when the name is not the port itself ("PS5" over "HDMI 1")
        sourcePort: function (input, label) {
          if (!isHdmi(input)) return "";
          var port = this.tvText(input.name || String(input.sourceId));
          return port !== label ? port : "";
        },
        inputGlyph: function (input) {
          var glyph = INPUT_GLYPHS[input.icon];
          if (!glyph) {
            var hint = String(input.icon || "") + " " + String(input.deviceName || "");
            glyph = /game|console|playstation|xbox|nintendo|switch/i.test(hint) ? "game"
              : /\bpc\b|computer|laptop|monitor/i.test(hint) ? "pc"
              : isHdmi(input) ? "hdmi" : /^AVS?$/i.test(input.sourceId) ? "av" : "media";
          }
          return INPUT_ICONS + "glyph-" + glyph + ".png";
        },
        inputTiles: function (all) {
          var vm = this;
          var tiles = this.sources.map(function (source, i) {
            var sid = String(source.sourceId), label = vm.sourceName(source);
            var pinned = INPUT_ORDER.indexOf(sid);
            var device = isHdmi(source) && !!(source.deviceName && String(source.deviceName).trim());
            return {
              appId: "__alvidaa_input__" + sid,
              appName: label,
              __port: vm.sourcePort(source, label),
              __glyph: vm.inputGlyph(source),
              __alvidaaSource: source,
              __named: true,   // input tiles draw their own name
              __key: sid, __live: isPhysical(source) && signalOf(source),
              __rank: pinned >= 0 ? pinned : (device ? 100 : 200) + i
            };
          }).filter(function (tile) { return all || vm.hidden.indexOf(id(tile)) < 0; });
          tiles.sort(function (a, b) { return a.__rank - b.__rank; });
          return tiles;
        },
        visibleApps: function () {
          var hidden = this.hidden;
          return this.apps.filter(function (app) { return hidden.indexOf(id(app)) < 0; });
        },
        shelf: function () {
          var apps = this.apps;
          if (this.favorites === null) return this.visibleApps().slice(0, 8);
          return this.favorites.map(function (key) {
            return apps.filter(function (app) { return id(app) === key; })[0];
          }).filter(Boolean);
        },
        list: function () {
          // All: the dock's favorites, then the inputs, then the other visible apps
          if (this.view === "apps") {
            var favs = this.shelf(), favIds = favs.map(id);
            var rest = this.visibleApps().filter(function (app) { return favIds.indexOf(id(app)) < 0; });
            var rowApps = rest.filter(function (app) { return INPUT_ROW_APPS.indexOf(appKey(app)) >= 0; });
            rest = rest.filter(function (app) { return rowApps.indexOf(app) < 0; });
            rest.sort(function (a, b) { return appRank(a) - appRank(b); });   // stable: unlisted apps keep the TV's order
            return favs.concat(this.inputTiles(), rowApps, rest);
          }
          // favorites are apps only: inputs always follow them on the dock
          if (this.view === "edit") return this.apps;
          if (this.view === "reorder") return this.shelf();
          if (this.view === "hide") return this.apps.concat(this.inputTiles(true));
          if (this.view === "prefs") return PREF_ROWS;
          if (this.view === "wall") return this.wallItems();
          return this.shelf();
        },
        // Wallpaper picker: the rotating gallery, each wallpaper, and no wallpaper
        wallItems: function () {
          return [{ wall: "gallery", label: "Gallery", thumb: "gallery.jpg" }].concat(GALLERY.map(function (g) {
            return { wall: g.id, label: g.label, thumb: g.file };
          }), [{ wall: "none", label: "None" }]);
        },
        applyWall: function (mode) {
          this.cancelFade();
          this.bgBop = 0;
          this.wallMode = mode;
          if (mode === "gallery") {
            this.wallIndex = Math.floor(Math.random() * GALLERY.length);
            this.bgA = galleryFile(this.wallIndex);
          } else {
            this.bgA = currentFile(mode, this.wallIndex);
          }
          this.save();
        },
        hiddenSummary: function () {
          var hidden = this.hidden, apps = 0, inputs = 0, names = [];
          this.apps.concat(this.inputTiles(true)).forEach(function (item) {
            if (hidden.indexOf(id(item)) < 0) return;
            if (item.__alvidaaSource) inputs++; else apps++;
            names.push(item.appName);
          });
          return { apps: apps, inputs: inputs, names: names };
        },
        // All: favorites, inputs and the other apps each start on their own row of 6
        appsLayout: function () {
          var favIds = this.shelf().map(id);
          var rowApps = this.visibleApps().filter(function (app) {
            return favIds.indexOf(id(app)) < 0 && INPUT_ROW_APPS.indexOf(appKey(app)) >= 0;
          });
          var sizes = [favIds.length, this.inputTiles().length + rowApps.length];
          sizes.push(this.list().length - sizes[0] - sizes[1]);
          var cells = [], row = 0;
          sizes.forEach(function (n) {
            for (var k = 0; k < n; k++) cells.push({ row: row + Math.floor(k / 6), col: k % 6 });
            if (n) row += Math.ceil(n / 6);
          });
          return cells;
        },
        clamp: function () {
          var count = this.zone === "top" ? TOP.length : this.list().length;
          this.index = Math.max(0, Math.min(this.index, count - 1));
        },
        show: function (view) { this.view = view; this.zone = "shelf"; this.index = 0; this.moving = false; },
        run: function (action) {
          var vm = this;
          try {
            var result = action();
            if (result && typeof result.then === "function") result.catch(function (error) { vm.status = "Failed: " + error.message; });
          } catch (error) { this.status = "Failed: " + error.message; }
        },
        isInput: function (item) { return !!(item && item.__alvidaaSource); },
        select: function () {
          var vm = this;
          if (this.zone === "top") {
            if (this.index === 2) this.openSettingsOver("settings");
            else this.show(["home", "apps", "", "prefs"][this.index]);
            return;
          }
          var item = this.list()[this.index];
          if (item == null) return;
          // hide toggles inputs too, so it must run before the input's change-source action
          if (this.view === "hide") {
            var at = this.hidden.indexOf(id(item));
            var hidden = this.hidden.slice();
            if (at < 0) hidden.push(id(item)); else hidden.splice(at, 1);
            this.hidden = hidden; this.save();
            return;
          }
          if (this.isInput(item)) {
            this.run(function () { return vm._platform.changeSource(item.__alvidaaSource.sourceId); });
            return;
          }
          if (this.view === "prefs") {
            // Auto switch (row 4) toggles in place; About (row 5) has no screen
            this._prefsIndex = this.index;
            if (this.index === 0) this.show("hide");
            else if (this.index === 1) this.show("edit");
            else if (this.index === 2) this.show("reorder");
            else if (this.index === 3) {
              var mode = this.wallMode;
              this.show("wall");
              this.index = Math.max(0, this.wallItems().map(function (w) { return w.wall; }).indexOf(mode));
            } else if (this.index === 4) { this.autoSwitch = !this.autoSwitch; this.save(); }
          } else if (this.view === "wall") this.applyWall(item.wall);
          else if (this.view === "edit") {
            var favoriteIds = this.shelf().map(id), at = favoriteIds.indexOf(id(item));
            if (at < 0) favoriteIds.push(id(item)); else favoriteIds.splice(at, 1);
            this.favorites = favoriteIds; this.save();
          } else if (this.view === "reorder") this.moving = !this.moving;
          else this.run(function () { return vm._platform.launchApp(item.appId); });
        },
        handleKey: function (code) {
          if (this.pendingInput) {
            var now = code === keys.ENTER;
            this.cancelAutoSwitch(now);
            if (now || code === keys.BACK || code === keys.BACKSPACE) return true;
          }
          if (code === keys.BACK || code === keys.BACKSPACE) {
            if (this.moving) { this.moving = false; return true; }
            if (SUB_SCREENS.indexOf(this.view) >= 0) { this.show("prefs"); this.index = this._prefsIndex || 0; return true; }
            if (this.view !== "home" || this.zone !== "shelf") { this.show("home"); return true; }
            return false;
          }
          if (code === keys.ENTER) { this.select(); return true; }
          // The remote's ≡ arrives as MENU_SRC; the Setting app only handles it in live TV and apps,
          // never on the launcher, so the home opens the quick-settings bar itself. SETTINGS is the gear key.
          if ((keys.MENU_SRC != null && code === keys.MENU_SRC) || (keys.SETTINGS != null && code === keys.SETTINGS)) {
            this.openSettingsOver("quickSetting");
            return true;
          }
          if ([keys.LEFT, keys.RIGHT, keys.UP, keys.DOWN].indexOf(code) < 0) return false;
          if (this.moving) {
            var ids = this.shelf().map(id), delta = code === keys.LEFT ? -1 : code === keys.RIGHT ? 1 : 0;
            var to = Math.max(0, Math.min(ids.length - 1, this.index + delta));
            if (ids.length && to !== this.index) { var item = ids.splice(this.index, 1)[0]; ids.splice(to, 0, item); this.index = to; this.favorites = ids; this.save(); }
            return true;
          }
          if (this.zone === "top") {
            if (code === keys.DOWN) { this.zone = "shelf"; this.index = 0; }
            else if (code === keys.LEFT) this.index--;
            else if (code === keys.RIGHT) this.index++;
          } else if (this.view === "apps" && (code === keys.UP || code === keys.DOWN)) {
            // move to the nearest column of the row above/below in the sectioned layout
            var cells = this.appsLayout(), cur = cells[this.index] || { row: 0, col: 0 };
            var target = cur.row + (code === keys.DOWN ? 1 : -1), best = -1;
            for (var j = 0; j < cells.length; j++) {
              if (cells[j].row === target && (best < 0 || Math.abs(cells[j].col - cur.col) < Math.abs(cells[best].col - cur.col))) best = j;
            }
            if (best >= 0) this.index = best;
            else if (target < 0) { this.zone = "top"; this.index = 0; }
          } else if (code === keys.UP) {
            if (["edit", "hide", "wall"].indexOf(this.view) >= 0 && this.index >= 6) this.index -= 6;
            else if (this.view === "prefs" && this.index > 0) this.index--;
            else { this.zone = "top"; this.index = 0; }
          } else if (code === keys.DOWN) {
            if (this.view === "home") this.show("apps");
            else if (["edit", "hide", "wall"].indexOf(this.view) >= 0) this.index += 6;
            else if (this.view === "prefs") this.index++;
          } else if (this.view === "prefs") return true;   // a vertical list: left/right do nothing
          else if (code === keys.LEFT) this.index--;
          else if (code === keys.RIGHT) this.index++;
          this.clamp(); return true;
        }
      },
      render: function (h) {
        try {
          var vm = this, scale = this.width / 1920;
          var ink = "#F2F3F5";
          function box(x, y, w, height, more) {
            var s = { position: "absolute", left: x * scale + "px", top: y * scale + "px" };
            if (w != null) s.width = w * scale + "px";
            if (height != null) s.height = height * scale + "px";
            Object.keys(more || {}).forEach(function (key) {
              var unitless = key === "opacity" || key === "fontWeight" || key === "zIndex";
              s[key] = typeof more[key] === "number" && !unitless ? more[key] * scale + "px" : more[key];
            });
            return s;
          }
          function text(x, y, size, value, color, weight) {
            return h("div", { style: box(x, y, null, null, { fontSize: size, color: color || ink, fontWeight: weight || 400 }) }, [value]);
          }
          var nodes = [];

          // --- wallpaper: two layers + crossfade + readability veil ---
          if (this.bgA) {
            nodes.push(h("div", { style: {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
              backgroundImage: "url(" + JSON.stringify(this.bgA) + ")", backgroundSize: "cover",
              backgroundPosition: "center", backgroundRepeat: "no-repeat"
            } }, []));
          }
          // always rendered so the vnode list keeps its shape and the opacity transition runs
          var fadeB = {
            position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
            backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat",
            opacity: this.bgB && this.bgBop ? 1 : 0, transition: "opacity 1.4s ease"
          };
          if (this.bgB) fadeB.backgroundImage = "url(" + JSON.stringify(this.bgB) + ")";
          nodes.push(h("div", { style: fadeB }, []));
          function blurOf(url) { return url ? url.replace(WALL_BASE, WALL_BASE + "blur/") : ""; }
          var blur = blurOf(this.bgA), blurB = blurOf(this.bgB), showB = !!(this.bgB && this.bgBop);
          var home = this.view === "home";
          function glass(url, x, y, w, hgt, radius, more) {
            var s = box(x, y, w, hgt, more);
            s.borderRadius = radius * scale + "px";
            if (url) {
              s.backgroundImage = "url(" + JSON.stringify(url) + ")";
              s.backgroundSize = 1920 * scale + "px " + 1080 * scale + "px";
              s.backgroundPosition = -x * scale + "px " + -y * scale + "px";
              s.backgroundRepeat = "no-repeat";
            }
            return h("div", { style: s }, []);
          }
          // frosted glass without backdrop-filter: the pre-blurred wallpaper cropped to the surface
          // position; a second copy fades with the wallpaper crossfade, then the tint on top
          function frost(x, y, w, hgt, radius, tint) {
            nodes.push(glass(blur, x, y, w, hgt, radius, { backgroundColor: "rgba(12,14,20,.55)" }));
            nodes.push(glass(blurB, x, y, w, hgt, radius, { opacity: showB ? 1 : 0, transition: "opacity 1.4s ease" }));
            nodes.push(h("div", { style: box(x, y, w, hgt, { borderRadius: radius, backgroundColor: tint }) }, []));
          }
          var TS = "0 1px 6px rgba(0,0,0,.55)";
          if (home) {
            nodes.push(h("div", { style: {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
              background: "linear-gradient(180deg, rgba(8,10,14,.30) 0%, rgba(8,10,14,0) 24%, rgba(8,10,14,0) 62%, rgba(8,10,14,.35) 100%)"
            } }, []));
          } else {
            if (blur) {
              nodes.push(h("div", { style: {
                position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
                backgroundImage: "url(" + JSON.stringify(blur) + ")", backgroundSize: "cover",
                backgroundPosition: "center", backgroundRepeat: "no-repeat"
              } }, []));
            }
            var fadeBlur = {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
              backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat",
              opacity: showB ? 1 : 0, transition: "opacity 1.4s ease"
            };
            if (blurB) fadeBlur.backgroundImage = "url(" + JSON.stringify(blurB) + ")";
            nodes.push(h("div", { style: fadeBlur }, []));
            nodes.push(h("div", { style: {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
              background: "rgba(8,10,14,.32)"
            } }, []));
          }
          if (!this.bgA) {
            nodes.push(h("div", { style: {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%", backgroundColor: "#0B0C0F"
            } }, []));
          }

          // --- home: clean corner clock, legible through a soft diagonal shade ---
          if (home) {
            var time = ("0" + this.now.getHours()).slice(-2) + ":" + ("0" + this.now.getMinutes()).slice(-2);
            var longDate = DAYS[this.now.getDay()] + ", " + MONTHS[this.now.getMonth()] + " " + this.now.getDate();
            nodes.push(h("div", { style: {
              position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
              background: "linear-gradient(240deg, rgba(8,10,14,.62) 0%, rgba(8,10,14,.25) 18%, rgba(8,10,14,0) 34%)"
            } }, []));
            nodes.push(h("div", { style: box(1240, 52, 600, 120, {
              textAlign: "right", fontSize: 110, lineHeight: 120, letterSpacing: -2, color: "#FFFFFF",
              textShadow: "0 2px 12px rgba(0,0,0,.55)"
            }) }, [time]));
            nodes.push(h("div", { style: box(1240, 172, 600, 36, {
              textAlign: "right", fontSize: 28, lineHeight: 36, color: "rgba(255,255,255,.88)",
              textShadow: "0 2px 12px rgba(0,0,0,.55)"
            }) }, [longDate]));
          }

          // --- top nav: frosted capsule, tab width follows its label ---
          var currentTab = { home: 0, apps: 1 }[this.view];
          if (currentTab == null) currentTab = 3;
          var tabW = TOP.map(function (label) { return Math.round(label.length * 13.5 + 48); });
          var capsuleW = 12;
          tabW.forEach(function (w) { capsuleW += w; });
          if (home) frost(80, 72, capsuleW, 64, 32, "rgba(12,14,20,.42)");
          else nodes.push(h("div", { style: box(80, 72, capsuleW, 64, { borderRadius: 32, backgroundColor: "rgba(12,14,20,.30)" }) }, []));
          var tabX = 86;
          TOP.forEach(function (label, i) {
            var active = vm.zone === "top" && vm.index === i;
            var current = i === currentTab;
            nodes.push(h("div", {
              attrs: { role: "button", "aria-label": label, tabindex: active ? "0" : "-1" },
              style: box(tabX, 78, tabW[i], 52, {
                fontSize: 27, color: active ? "#12141A" : current ? "#FFFFFF" : "rgba(242,243,245,.8)",
                textShadow: active ? "none" : TS,
                textAlign: "center", lineHeight: 52, borderRadius: 26, overflow: "hidden",
                backgroundColor: active ? "rgba(255,255,255,.92)" : current ? "rgba(255,255,255,.22)" : "rgba(255,255,255,0)",
                transform: active ? "scale(1.06)" : "scale(1)",
                transition: "transform .22s ease-out, background-color .22s ease"
              }),
              on: { click: function () { vm.zone = "top"; vm.index = i; vm.select(); } }
            }, [label]));
            tabX += tabW[i];
          });

          var items = this.list();
          var shelf = this.view === "home" || this.view === "reorder";
          var perRow = 6;
          var start = Math.floor(this.index / perRow) * perRow;

          // --- Preferences sub-screens: title and counter on top, a key legend at the bottom ---
          var summary = this.hiddenSummary();
          var currentLabel = this.wallMode === "gallery"
            ? GALLERY[((this.wallIndex % GALLERY.length) + GALLERY.length) % GALLERY.length].label : wallpaperLabel(this.wallMode);
          var headers = {
            hide: ["Hide apps", (summary.apps + summary.inputs) + " hidden", "OK hides or shows \u00b7 Back returns"],
            edit: ["Favorites", this.shelf().length + " in the dock", "OK adds or removes \u00b7 Back returns"],
            reorder: ["Reorder favorites", this.moving ? "Moving" : "", "OK picks up or drops \u00b7 left and right move \u00b7 Back returns"],
            wall: ["Wallpaper", "Current: " + wallpaperLabel(this.wallMode), "OK applies \u00b7 Back returns"]
          };
          var header = headers[this.view];
          if (header) {
            nodes.push(h("div", { style: box(105, 168, 900, 52, { fontSize: 40, lineHeight: 52, color: "#FFFFFF", textShadow: TS }) }, [header[0]]));
            nodes.push(h("div", { style: box(1015, 168, 800, 52, { textAlign: "right", fontSize: 26, lineHeight: 56, color: "rgba(255,255,255,.65)", textShadow: TS }) }, [header[1]]));
            nodes.push(h("div", { style: box(105, this.view === "reorder" ? 1024 : 1000, 1700, 34, { fontSize: 24, lineHeight: 34, color: "rgba(255,255,255,.6)", textShadow: TS }) }, [header[2]]));
          }

          // --- Preferences: a tvOS Settings list on the left, a preview of the focused row on the right ---
          if (this.view === "prefs") {
            var row = this.zone === "shelf" ? this.index : 0;
            var values = [(summary.apps + summary.inputs) + " hidden", this.shelf().length + " in the dock", "", wallpaperLabel(this.wallMode), this.autoSwitch ? "On" : "Off", VERSION];
            PREF_ROWS.forEach(function (label, i) {
              var f = vm.zone === "shelf" && vm.index === i, y = 200 + i * 108, last = i >= 4;   // no sub-screen behind these rows
              nodes.push(h("div", {
                attrs: { role: "button", "aria-label": label, tabindex: f ? "0" : "-1" },
                style: box(105, y, 780, 96, {
                  borderRadius: 20, backgroundColor: f ? "rgba(255,255,255,.92)" : "rgba(255,255,255,.08)",
                  boxShadow: f ? "0 18px 36px rgba(0,0,0,.4)" : "0 0 0 rgba(0,0,0,0)",
                  transform: f ? "scale(1.03)" : "scale(1)", transition: "transform .22s ease-out, background-color .22s ease"
                }),
                on: { click: function () { vm.zone = "shelf"; vm.index = i; vm.select(); } }
              }, [
                h("div", { style: box(32, 0, 500, 96, { fontSize: 30, lineHeight: 96, color: f ? "#12141A" : "#F2F3F5", whiteSpace: "nowrap" }) }, [label]),
                h("div", { style: box(0, 0, last ? 740 : 708, 96, { textAlign: "right", fontSize: 26, lineHeight: 96, color: f ? "rgba(18,20,26,.6)" : "rgba(242,243,245,.6)" }) }, [values[i]]),
                last ? null : h("div", { style: box(730, 0, 30, 96, { fontSize: 40, lineHeight: 92, color: f ? "rgba(18,20,26,.7)" : "rgba(242,243,245,.5)" }) }, ["\u203a"])
              ].filter(Boolean)));
            });
            nodes.push(h("div", { style: box(945, 200, 870, 528, { borderRadius: 28, backgroundColor: "rgba(12,14,20,.35)" }) }, []));
            var px = 976, py = 231;
            if (row === 0) {
              nodes.push(h("div", { style: box(px, py, 700, 130, { fontSize: 120, lineHeight: 130, letterSpacing: -3, color: "#FFFFFF", textShadow: TS }) }, [String(summary.apps + summary.inputs)]));
              nodes.push(text(px + 4, py + 150, 28, "hidden \u00b7 " + summary.apps + " apps and " + summary.inputs + " inputs", "rgba(255,255,255,.8)"));
              nodes.push(h("div", { style: box(px + 4, py + 210, 800, 260, {
                fontSize: 23, lineHeight: 36, color: "rgba(255,255,255,.5)", whiteSpace: "normal", overflow: "hidden"
              }) }, [summary.names.join(" \u00b7 ")]));
            } else if (row === 1 || row === 2) {
              this.shelf().slice(0, 6).forEach(function (app, i) {
                var tx = px + (i % 3) * 279, ty = py + Math.floor(i / 3) * (row === 2 ? 214 : 179);
                var img = vm.localIcon(app);
                nodes.push(h("div", { style: box(tx, ty, 250, 150, {
                  borderRadius: 18, overflow: "hidden", backgroundColor: "rgba(255,255,255,.07)",
                  backgroundImage: img ? "url(" + JSON.stringify(img) + ")" : "none", backgroundSize: "cover", backgroundPosition: "center",
                  boxShadow: "0 2px 6px rgba(0,0,0,.25)"
                }) }, []));
                if (row === 2) nodes.push(h("div", { style: box(tx, ty + 160, 250, 36, { textAlign: "center", fontSize: 26, lineHeight: 36, color: "rgba(255,255,255,.75)" }) }, [String(i + 1)]));
              });
              nodes.push(text(px, 658, 24, row === 2 ? "The order they appear in the dock" : "The apps shown in the Home dock", "rgba(255,255,255,.55)"));
            } else if (row === 3) {
              var thumb = this.bgA ? this.bgA.replace(WALL_BASE, WALL_BASE + "thumb/") : "";
              nodes.push(h("div", { style: box(px, py, 720, 405, {
                borderRadius: 18, overflow: "hidden", backgroundColor: "#0B0C0F",
                backgroundImage: thumb ? "url(" + JSON.stringify(thumb) + ")" : "none", backgroundSize: "cover", backgroundPosition: "center"
              }) }, []));
              nodes.push(text(px, py + 421, 28, this.wallMode === "gallery" ? "Gallery \u00b7 now: " + currentLabel : this.wallMode === "none" ? "No wallpaper" : currentLabel, "#FFFFFF"));
              nodes.push(text(px, py + 461, 23, this.wallMode === "gallery" ? "Changes every 10 min and when you leave an app" : "Fixed wallpaper", "rgba(255,255,255,.55)"));
            } else if (row === 4) {
              nodes.push(text(px, py + 10, 40, this.autoSwitch ? "On" : "Off", "#FFFFFF"));
              var watched = this.autoInputNames();
              nodes.push(text(px, py + 100, 25, watched.length ? "When " + watched.join(" or ") + " turns on while the home is up,"
                : "No HDMI device with HDMI-CEC found yet.", "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 140, 25, "the TV switches to its input after " + AUTO_SWITCH_MS / 1000 + " seconds.", "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 196, 24, "OK switches now \u00b7 any other key cancels", "rgba(255,255,255,.55)"));
              nodes.push(text(px, py + 264, 24, "OK turns it on or off", "rgba(255,255,255,.5)"));
            } else {
              nodes.push(text(px, py + 10, 40, "Minimal Glass " + VERSION, "#FFFFFF"));
              nodes.push(text(px, py + 100, 25, "Custom native home built on the MIT-licensed Free My TV", "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 148, 25, GALLERY.length + " wallpapers stored on the TV itself", "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 196, 25, "Offline: data from the engine's local SDK", "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 264, 24, this.status, "rgba(255,255,255,.5)"));
              var log = this.eulaLog;
              if (log) {
                var what = log.page === "privacyPolicy"
                  ? "privacyPolicy (" + (log.from || "?") + ") \u00b7 new: " + JSON.stringify(log.newIds || []) + " \u00b7 updated: " + JSON.stringify(log.updatedIds || [])
                  : "eulaNotice \u00b7 " + (log.closed ? "closed automatically" : "left open") + " after " + log.tries + " checks";
                nodes.push(h("div", { style: box(px, py + 360, 820, 130, { fontSize: 22, lineHeight: 32, color: "rgba(255,255,255,.5)", whiteSpace: "normal", overflow: "hidden" }) },
                  ["VIDAA consents " + log.at + ": " + what]));
              }
              var live = this.inputTiles(true).filter(function (t) { return t.__live; }).map(function (t) { return t.appName; });
              nodes.push(text(px, py + 312, 24, "Inputs with signal: " + (live.join(", ") || "none"), "rgba(255,255,255,.5)"));
            }
          }

          // --- tiles: Apple TV style, the app icon is the whole 5:3 tile ---
          var favoriteIds = this.shelf().map(id);
          if (shelf) frost(80, 786, 1760, 220, 40, "rgba(255,255,255,.14)");
          var layout = this.view === "apps" ? this.appsLayout() : null;
          var rowStart = layout && layout[this.index] ? Math.max(0, layout[this.index].row - 3) : 0;
          var sub = ["hide", "edit", "wall"].indexOf(this.view) >= 0;   // grids under a sub-screen header: 3 rows from y=260
          (this.view === "prefs" ? [] : layout ? items : items.slice(start, start + (shelf ? perRow : sub ? 18 : 24))).forEach(function (item, i) {
            var index = layout ? i : start + i;
            var cell = layout && layout[index];
            if (cell && (cell.row < rowStart || cell.row >= rowStart + 4)) return;
            var isApp = typeof item === "object" && item.appId != null;
            var label = typeof item === "string" ? item : item.wall ? item.label : isApp ? item.appName : vm.sourceName(item);
            var isFavorite = vm.view === "edit" && isApp && favoriteIds.indexOf(id(item)) >= 0;
            var isHidden = vm.view === "hide" && isApp && vm.hidden.indexOf(id(item)) >= 0;
            var isCurrentWall = vm.view === "wall" && item.wall === vm.wallMode;
            var value = "";
            var focused = vm.zone === "shelf" && vm.index === index;
            var tw = 250, th = 150;
            var tx = 105 + (cell ? cell.col : shelf ? i : i % 6) * 292;
            var ty = cell ? 200 + (cell.row - rowStart) * 212 : shelf ? 821 : (sub ? 260 : 200) + Math.floor(i / 6) * 212;
            var input = isApp && item.__alvidaaSource ? item : null;
            var icon = item.wall ? (item.thumb ? WALL_BASE + "thumb/" + item.thumb : "") : isApp && !input && vm.localIcon(item);
            var lifted = vm.view === "reorder" && vm.moving && focused;
            var more = {
              borderRadius: 18, textAlign: "center", overflow: "hidden",
              backgroundColor: input ? (focused ? "#2C2C2E" : "#1C1C1E") :   // the app tiles' dark style
                icon ? "rgba(255,255,255,.07)" : focused ? "rgba(255,255,255,.30)" : "rgba(255,255,255,.10)",
              boxShadow: focused ? "0 28px 48px rgba(0,0,0,.45)" : "0 2px 6px rgba(0,0,0,.22)",
              opacity: isHidden ? (focused ? 0.7 : 0.35) : vm.view === "reorder" && vm.moving && !focused ? 0.55 : 1,
              transform: lifted ? "translateY(" + -18 * scale + "px) scale(1.16)" : focused ? "scale(1.10)" : "scale(1)",
              transition: "transform .22s ease-out, opacity .22s ease, background-color .22s ease",
              color: "#F2F3F5"
            };
            var children = [];
            var ink2 = focused ? "#FFFFFF" : "rgba(242,243,245,.78)";
            if (input) {
              // the TV's own name for what is plugged in, over the device-type glyph; the port underneath
              // a name longer than one line (~16 characters at 26px in 230px) wraps to two smaller lines
              // when there is no port line under it (translated sharing inputs, e.g. "Screen Sharing over Wi-Fi")
              var twoLines = !input.__port && String(label).length > 15;
              var nameY = input.__port ? 80 : twoLines ? 72 : 90;
              children.push(h("div", { style: box((tw - 56) / 2, input.__port ? 18 : twoLines ? 14 : 24, 56, 56, {
                backgroundImage: "url(" + JSON.stringify(input.__glyph) + ")",
                backgroundSize: "100% 100%", backgroundRepeat: "no-repeat"
              }) }, []));
              children.push(h("div", { style: box(10, nameY, tw - 20, twoLines ? 54 : 34, twoLines
                ? { fontSize: 21, lineHeight: 27, color: "#FFFFFF", whiteSpace: "normal", overflow: "hidden" }
                : { fontSize: 26, lineHeight: 34, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" })
              }, [label]));
              if (input.__port) children.push(h("div", { style: box(10, nameY + 34, tw - 20, 26, {
                fontSize: 19, lineHeight: 26, color: "rgba(242,243,245,.55)", whiteSpace: "nowrap", overflow: "hidden"
              }) }, [input.__port]));
            } else if (!icon && value) {
              children.push(h("div", { style: box(8, th / 2 - 40, tw - 16, 40, {
                fontSize: 26, lineHeight: 40, color: ink2, whiteSpace: "nowrap", overflow: "hidden"
              }) }, [label]));
              children.push(h("div", { style: box(8, th / 2 + 2, tw - 16, 34, {
                fontSize: 22, lineHeight: 34, color: "rgba(242,243,245,.6)", whiteSpace: "nowrap", overflow: "hidden"
              }) }, [value]));
            } else {
              children.push(h("div", { style: box(8, (th - 40) / 2, tw - 16, 40, {
                fontSize: 26, lineHeight: 40, color: ink2, whiteSpace: "nowrap", overflow: "hidden",
                textOverflow: "ellipsis", textShadow: "0 1px 4px rgba(0,0,0,.5)"
              }) }, [label]));
            }
            if (icon) {
              // the icon covers the name; if it never loads (offline, bad URL) the name stays readable
              children.push(h("div", { style: box(0, 0, tw, th, {
                borderRadius: 18, backgroundImage: "url(" + JSON.stringify(icon) + ")",
                backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat"
              }) }, []));
            }
            // tvOS focus shine: a soft highlight that fades in over the focused tile
            children.push(h("div", { style: box(0, 0, tw, th, {
              borderRadius: 18, backgroundImage: "url(" + JSON.stringify(WALL_BASE + "shine.png") + ")",
              backgroundSize: "100% 100%", backgroundRepeat: "no-repeat",
              opacity: focused ? 1 : 0, transition: "opacity .22s ease"
            }) }, []));
            if (isHidden) {
              children.push(h("div", { style: box(tw - 44, 10, 34, 34, {
                borderRadius: 17, backgroundColor: "rgba(18,20,26,.85)", color: "#FFFFFF",
                fontSize: 24, lineHeight: 32, textAlign: "center"
              }) }, ["\u00d7"]));
            }
            if (item.__live && vm.view === "apps") {
              children.push(h("div", { style: box(tw - 32, 14, 18, 18, {
                borderRadius: 9, backgroundColor: "#34C759", boxShadow: "0 0 0 3px rgba(18,20,26,.6)"
              }) }, []));
            }
            if (isFavorite || isCurrentWall) {
              children.push(h("div", { style: box(tw - 44, 10, 34, 34, {
                borderRadius: 17, backgroundColor: "#FFFFFF", color: "#12141A",
                boxShadow: "0 0 0 2px rgba(18,20,26,.55), 0 2px 6px rgba(0,0,0,.45)",
                fontSize: 22, lineHeight: 34, textAlign: "center"
              }) }, ["✓"]));
            }
            nodes.push(h("div", {
              attrs: { role: "button", "aria-label": label, tabindex: focused ? "0" : "-1" },
              style: box(tx, ty, tw, th, more),
              on: { click: function () { vm.zone = "shelf"; vm.index = index; vm.select(); } }
            }, children));
            if (icon && focused && !shelf && !item.__named) {
              nodes.push(h("div", { style: box(tx - 30, ty + th + 18, tw + 60, 30, {
                fontSize: 24, lineHeight: 30, textAlign: "center", color: "#FFFFFF",
                whiteSpace: "nowrap", overflow: "hidden", textShadow: "0 1px 6px rgba(0,0,0,.8)"
              }) }, [label]));
            }
          });

          if (this.pendingInput) {
            nodes.push(h("div", { style: box(560, 1010, 800, 52, {
              borderRadius: 26, backgroundColor: "rgba(18,20,26,.85)", textAlign: "center",
              fontSize: 26, lineHeight: 52, color: "#FFFFFF", whiteSpace: "nowrap"
            }) }, [this.pendingInput.name + " is on \u00b7 OK switches now \u00b7 any other key cancels"]));
          }

          if (!items.length && this.view !== "prefs") {
            nodes.push(text(104, shelf ? 870 : 320, 28, "Nothing here yet \u00b7 All and Settings are up top", "rgba(242,243,245,.6)"));
          }

          return h("div", { attrs: { id: "minimal-glass-home" }, style: {
            position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
            overflow: "hidden", backgroundColor: "#0B0C0F",
            color: ink, fontFamily: "Arial, sans-serif"
          } }, nodes);
        } catch (error) {
          root.AlvidaaHomeError = "render: " + String(error && error.message || error);
          return h("div", { style: { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", backgroundColor: "#101318", color: "#F2F3F5", fontSize: "30px", fontFamily: "Arial, sans-serif", padding: "60px" } },
            ["Render error: " + String(error && error.message || error)]);
        }
      }
    };
  };
}(self));