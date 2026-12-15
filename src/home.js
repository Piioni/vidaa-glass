/* Hisense U7Q PRO (55U70QEVS / Q0804) \u2014 "Minimal Glass" native Home.
 *
 * Own design fork of the MIT Free My TV native component (JacksonDCollins,
 * via alvidaa's tools/launcher-host) with the 75U8QTUK build adjustments
 * (vendor vidaahub icons, guarded tts/routeFocus, merged apps+inputs).
 * Differences here are ours: rotating image wallpaper gallery (crossfade,
 * served over HTTP by the local bridge), glass capsule nav, dock rail and
 * glass panels, UI in ten languages. No XHR (SDK data only),
 * no WebGL, no canvas; animations restricted to transform/opacity/background-color.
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
  var SUB_SCREENS = ["hide", "edit", "reorder", "wall", "lang"];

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
  // First and last drawn row of each glyph in its 56px box (the HDMI plug is 26px tall, the phone 52px): an input
  // tile centres what is visible, not the box. Measured on the files scripts/input-icons.py writes.
  var GLYPH_INK = { hdmi: [15, 41], game: [14, 42], av: [19, 36], media: [7, 49], pc: [3, 53] };
  var AUTO_SWITCH_MS = 5000;
  var SIGNAL_POLL_MS = 2000;   // input list re-read while the home shows (a signal change is not known to emit an event)
  // Measured on Q0804: file:///hisenseUI/... paints (it resolves through the UI's var/local symlinks),
  // as do the bridge and PNG/JPEG data: URIs; direct file:///APPS/... paths do not.
  var LOCAL_ICON = /^(var\/local\/storeAppIcon\/|file:\/\/\/hisenseUI\/|http:\/\/127\.0\.0\.1:8770\/|data:image\/(png|jpeg|webp);base64,)/i;
  var VENDOR_ICON = /^https:\/\/img\.vidaahub\.com\//i;

  // UI text (Preferences > Language). Every language has the same keys; an entry that takes values is a function.
  // tabWidth: the average width of a nav label's character at 27px, which sizes the tabs (scripts/tv.sh mirrors it).
  function count(n, one, other) { return n + " " + (n === 1 ? one : other); }
  function countFr(n, one, other) { return n + " " + (n < 2 ? one : other); }   // French: 0 and 1 are singular
  // Ukrainian counts take three forms: 1 вхід, 2 входи, 5 входів
  function countUk(n, one, few, many) {
    var d = n % 10, dd = n % 100;
    return n + " " + (d === 1 && dd !== 11 ? one : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many);
  }
  // The order of the Language picker. Arabic reads right to left (rtl): its text runs that way, the layout stays put.
  var LANGS = ["en", "es", "uk", "de", "fr", "pt", "zh", "ja", "hi", "ar"];
  var STRINGS = {
    en: {
      name: "English", tabWidth: 13.5,
      tabs: ["Home", "All", "Settings", "Preferences"],
      prefRows: ["Hide apps", "Favorites", "Reorder favorites", "Wallpaper", "Auto switch", "Language", "About"],
      days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
      date: function (day, date, month) { return day + ", " + month + " " + date; },
      starting: "Starting services…",
      waiting: "Waiting for TV data…",
      native: function (apps, inputs) { return "Native · " + count(apps, "app", "apps") + " · " + count(inputs, "input", "inputs"); },
      startFailed: function (why) { return "Failed to start: " + why; },
      saveFailed: function (why) { return "Couldn't save preferences: " + why; },
      failed: function (why) { return "Failed: " + why; },
      moving: "Moving",
      movingItem: function (label) { return "Moving " + label; },
      gallery: "Gallery", none: "None", on: "On", off: "Off",
      hidden: function (n) { return n + " hidden"; },
      inDock: function (n) { return n + " in the dock"; },
      current: function (label) { return "Current: " + label; },
      hideKeys: "OK hides or shows · Back returns",
      editKeys: "OK adds or removes · Back returns",
      reorderKeys: "OK picks up or drops · left and right move · Back returns",
      applyKeys: "OK applies · Back returns",
      hiddenDetail: function (apps, inputs) { return "hidden · " + count(apps, "app", "apps") + " and " + count(inputs, "input", "inputs"); },
      dockApps: "The apps shown in the Home dock",
      dockOrder: "The order they appear in the dock",
      galleryNow: function (label) { return "Gallery · now: " + label; },
      galleryHint: "Changes every 10 min and when you leave an app",
      noWallpaper: "No wallpaper", fixedWallpaper: "Fixed wallpaper",
      autoOn: "On", autoOff: "Off",
      autoWhen: function (names, seconds) {
        return "When " + names.join(" or ") + " turns on while the home is up, the TV switches to its input after " +
          count(seconds, "second", "seconds") + ".";
      },
      autoNone: "No HDMI device with HDMI-CEC found yet.",
      autoKeys: "OK switches now · any other key cancels",
      autoToggle: "OK turns it on or off",
      autoToast: function (name) { return name + " is on · OK switches now · any other key cancels"; },
      aboutBuilt: "Custom native home built on the MIT-licensed Free My TV",
      aboutWallpapers: function (n) { return count(n, "wallpaper", "wallpapers") + " stored on the TV itself"; },
      aboutOffline: "Offline: data from the engine's local SDK",
      liveInputs: function (names) { return "Inputs with signal: " + (names.join(", ") || "none"); },
      consents: function (at, what) { return "VIDAA consents " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · new: " + added + " · updated: " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "closed automatically" : "left open") + " after " + count(tries, "check", "checks");
      },
      empty: "Nothing here yet · All and Settings are up top"
    },
    es: {
      name: "Español", tabWidth: 13.5,
      tabs: ["Inicio", "Todas", "Ajustes", "Preferencias"],
      prefRows: ["Ocultar apps", "Favoritas", "Reordenar favoritas", "Fondo", "Cambio automático", "Idioma", "Acerca de"],
      days: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
      months: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
      date: function (day, date, month) { return day + ", " + date + " de " + month; },
      starting: "Arrancando servicios…",
      waiting: "Esperando datos de la TV…",
      native: function (apps, inputs) { return "Nativo · " + count(apps, "app", "apps") + " · " + count(inputs, "entrada", "entradas"); },
      startFailed: function (why) { return "Fallo al iniciar: " + why; },
      saveFailed: function (why) { return "No pude guardar preferencias: " + why; },
      failed: function (why) { return "Fallo: " + why; },
      moving: "Moviendo",
      movingItem: function (label) { return "Moviendo " + label; },
      gallery: "Galería", none: "Ninguno", on: "Sí", off: "No",
      hidden: function (n) { return count(n, "oculta", "ocultas"); },
      inDock: function (n) { return n + " en el dock"; },
      current: function (label) { return "Actual: " + label; },
      hideKeys: "OK oculta o muestra · Atrás vuelve",
      editKeys: "OK añade o quita · Atrás vuelve",
      reorderKeys: "OK coge o suelta · izquierda y derecha mueven · Atrás vuelve",
      applyKeys: "OK aplica · Atrás vuelve",
      hiddenDetail: function (apps, inputs) { return "ocultas · " + count(apps, "app", "apps") + " y " + count(inputs, "entrada", "entradas"); },
      dockApps: "Las apps que aparecen en el dock de Inicio",
      dockOrder: "El orden en que aparecen en el dock",
      galleryNow: function (label) { return "Galería · ahora: " + label; },
      galleryHint: "Cambia cada 10 min y al volver de una app",
      noWallpaper: "Sin fondo", fixedWallpaper: "Fondo fijo",
      autoOn: "Activado", autoOff: "Desactivado",
      autoWhen: function (names, seconds) {
        return "Al encenderse " + names.join(" o ") + " con el home en pantalla, la TV cambia a su entrada a los " +
          count(seconds, "segundo", "segundos") + ".";
      },
      autoNone: "Aún no hay ningún dispositivo HDMI con HDMI-CEC.",
      autoKeys: "OK cambia ya · cualquier otra tecla lo cancela",
      autoToggle: "OK activa o desactiva",
      autoToast: function (name) { return name + " se ha encendido · OK cambia ya · otra tecla cancela"; },
      aboutBuilt: "Home nativo propio sobre la base MIT de Free My TV",
      aboutWallpapers: function (n) { return count(n, "fondo guardado", "fondos guardados") + " en la propia TV"; },
      aboutOffline: "Sin red: datos del SDK local del motor",
      liveInputs: function (names) { return "Entradas con señal: " + (names.join(", ") || "ninguna"); },
      consents: function (at, what) { return "Consentimientos VIDAA " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · nuevos: " + added + " · actualizados: " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "cerrado solo" : "se dejó abierto") + " tras " + count(tries, "comprobación", "comprobaciones");
      },
      empty: "Nada por aquí todavía · arriba están Todas y Ajustes"
    },
    uk: {
      name: "Українська", tabWidth: 16,
      tabs: ["Головна", "Усі", "Налаштування", "Параметри"],
      prefRows: ["Приховати застосунки", "Обране", "Порядок обраного", "Шпалери", "Автоперемикання", "Мова", "Про програму"],
      days: ["неділя", "понеділок", "вівторок", "середа", "четвер", "п'ятниця", "субота"],
      months: ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"],
      date: function (day, date, month) { return day + ", " + date + " " + month; },
      starting: "Запуск служб…",
      waiting: "Очікування даних від телевізора…",
      native: function (apps, inputs) {
        return "Нативний · " + countUk(apps, "застосунок", "застосунки", "застосунків") + " · " + countUk(inputs, "вхід", "входи", "входів");
      },
      startFailed: function (why) { return "Не вдалося запустити: " + why; },
      saveFailed: function (why) { return "Не вдалося зберегти параметри: " + why; },
      failed: function (why) { return "Помилка: " + why; },
      moving: "Переміщення",
      movingItem: function (label) { return "Переміщення: " + label; },
      gallery: "Галерея", none: "Немає", on: "Увімкнено", off: "Вимкнено",
      hidden: function (n) { return "Приховано: " + n; },
      inDock: function (n) { return "У доку: " + n; },
      current: function (label) { return "Зараз: " + label; },
      hideKeys: "OK приховує або показує · «Назад» повертає",
      editKeys: "OK додає або прибирає · «Назад» повертає",
      reorderKeys: "OK бере або відпускає · ліворуч і праворуч пересувають · «Назад» повертає",
      applyKeys: "OK застосовує · «Назад» повертає",
      hiddenDetail: function (apps, inputs) {
        return "приховано · " + countUk(apps, "застосунок", "застосунки", "застосунків") + " і " + countUk(inputs, "вхід", "входи", "входів");
      },
      dockApps: "Застосунки, що показуються в доку на головній",
      dockOrder: "Порядок, у якому вони стоять у доку",
      galleryNow: function (label) { return "Галерея · зараз: " + label; },
      galleryHint: "Змінюються кожні 10 хв і після виходу із застосунку",
      noWallpaper: "Без шпалер", fixedWallpaper: "Фіксовані шпалери",
      autoOn: "Увімкнено", autoOff: "Вимкнено",
      autoWhen: function (names, seconds) {
        return "Коли " + names.join(" або ") + " вмикається, поки на екрані головна, телевізор перемикається на цей вхід через " +
          countUk(seconds, "секунду", "секунди", "секунд") + ".";
      },
      autoNone: "Пристроїв HDMI з HDMI-CEC поки не знайдено.",
      autoKeys: "OK перемикає одразу · будь-яка інша кнопка скасовує",
      autoToggle: "OK вмикає або вимикає",
      autoToast: function (name) { return name + " увімкнено · OK перемикає одразу · інша кнопка скасовує"; },
      aboutBuilt: "Нативний головний екран на основі Free My TV (MIT)",
      aboutWallpapers: function (n) { return "Шпалер на самому телевізорі: " + n; },
      aboutOffline: "Без мережі: дані з локального SDK рушія",
      liveInputs: function (names) { return "Входи із сигналом: " + (names.join(", ") || "немає"); },
      consents: function (at, what) { return "Згоди VIDAA " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · нові: " + added + " · оновлені: " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "закрито автоматично" : "залишено відкритим") + " після " + countUk(tries, "перевірки", "перевірок", "перевірок");
      },
      empty: "Тут поки порожньо · «Усі» та «Налаштування» вгорі"
    },
    de: {
      name: "Deutsch", tabWidth: 13.5,
      tabs: ["Start", "Alle", "Einstellungen", "Optionen"],
      prefRows: ["Apps ausblenden", "Favoriten", "Favoriten sortieren", "Hintergrund", "Auto-Umschaltung", "Sprache", "Info"],
      days: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
      months: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
      date: function (day, date, month) { return day + ", " + date + ". " + month; },
      starting: "Dienste werden gestartet…",
      waiting: "Warten auf TV-Daten…",
      native: function (apps, inputs) { return "Nativ · " + count(apps, "App", "Apps") + " · " + count(inputs, "Eingang", "Eingänge"); },
      startFailed: function (why) { return "Start fehlgeschlagen: " + why; },
      saveFailed: function (why) { return "Einstellungen konnten nicht gespeichert werden: " + why; },
      failed: function (why) { return "Fehlgeschlagen: " + why; },
      moving: "Wird verschoben",
      movingItem: function (label) { return label + " wird verschoben"; },
      gallery: "Galerie", none: "Keiner", on: "Ein", off: "Aus",
      hidden: function (n) { return n + " ausgeblendet"; },
      inDock: function (n) { return n + " im Dock"; },
      current: function (label) { return "Aktuell: " + label; },
      hideKeys: "OK blendet aus oder ein · Zurück schließt",
      editKeys: "OK fügt hinzu oder entfernt · Zurück schließt",
      reorderKeys: "OK nimmt auf oder legt ab · links und rechts verschieben · Zurück schließt",
      applyKeys: "OK übernimmt · Zurück schließt",
      hiddenDetail: function (apps, inputs) { return "ausgeblendet · " + count(apps, "App", "Apps") + " und " + count(inputs, "Eingang", "Eingänge"); },
      dockApps: "Die Apps im Dock des Startbildschirms",
      dockOrder: "Die Reihenfolge, in der sie im Dock stehen",
      galleryNow: function (label) { return "Galerie · jetzt: " + label; },
      galleryHint: "Wechselt alle 10 Min. und nach dem Verlassen einer App",
      noWallpaper: "Kein Hintergrund", fixedWallpaper: "Fester Hintergrund",
      autoOn: "Ein", autoOff: "Aus",
      autoWhen: function (names, seconds) {
        return "Wird " + names.join(" oder ") + " eingeschaltet, während der Startbildschirm zu sehen ist, wechselt der Fernseher nach " +
          count(seconds, "Sekunde", "Sekunden") + " zu diesem Eingang.";
      },
      autoNone: "Noch kein HDMI-Gerät mit HDMI-CEC gefunden.",
      autoKeys: "OK wechselt sofort · jede andere Taste bricht ab",
      autoToggle: "OK schaltet ein oder aus",
      autoToast: function (name) { return name + " ist an · OK wechselt sofort · jede andere Taste bricht ab"; },
      aboutBuilt: "Eigener nativer Startbildschirm auf Basis von Free My TV (MIT)",
      aboutWallpapers: function (n) { return count(n, "Hintergrund", "Hintergründe") + " direkt auf dem Fernseher gespeichert"; },
      aboutOffline: "Offline: Daten aus dem lokalen SDK der Engine",
      liveInputs: function (names) { return "Eingänge mit Signal: " + (names.join(", ") || "keine"); },
      consents: function (at, what) { return "VIDAA-Einwilligungen " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · neu: " + added + " · aktualisiert: " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "automatisch geschlossen" : "offen gelassen") + " nach " + count(tries, "Prüfung", "Prüfungen");
      },
      empty: "Noch nichts hier · Alle und Einstellungen sind oben"
    },
    fr: {
      name: "Français", tabWidth: 13.5,
      tabs: ["Accueil", "Toutes", "Réglages", "Préférences"],
      prefRows: ["Masquer des apps", "Favoris", "Réorganiser les favoris", "Fond d'écran", "Bascule automatique", "Langue", "À propos"],
      days: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
      months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
      date: function (day, date, month) { return day + " " + date + " " + month; },
      starting: "Démarrage des services…",
      waiting: "En attente des données du téléviseur…",
      native: function (apps, inputs) { return "Natif · " + countFr(apps, "app", "apps") + " · " + countFr(inputs, "entrée", "entrées"); },
      startFailed: function (why) { return "Échec du démarrage : " + why; },
      saveFailed: function (why) { return "Impossible d'enregistrer les préférences : " + why; },
      failed: function (why) { return "Échec : " + why; },
      moving: "Déplacement",
      movingItem: function (label) { return "Déplacement de " + label; },
      gallery: "Galerie", none: "Aucun", on: "Oui", off: "Non",
      hidden: function (n) { return countFr(n, "masquée", "masquées"); },
      inDock: function (n) { return n + " dans le dock"; },
      current: function (label) { return "Actuel : " + label; },
      hideKeys: "OK masque ou affiche · Retour pour revenir",
      editKeys: "OK ajoute ou retire · Retour pour revenir",
      reorderKeys: "OK prend ou dépose · gauche et droite déplacent · Retour pour revenir",
      applyKeys: "OK applique · Retour pour revenir",
      hiddenDetail: function (apps, inputs) { return "masquées · " + countFr(apps, "app", "apps") + " et " + countFr(inputs, "entrée", "entrées"); },
      dockApps: "Les apps affichées dans le dock de l'accueil",
      dockOrder: "L'ordre dans lequel elles apparaissent dans le dock",
      galleryNow: function (label) { return "Galerie · en ce moment : " + label; },
      galleryHint: "Change toutes les 10 min et quand vous quittez une app",
      noWallpaper: "Sans fond d'écran", fixedWallpaper: "Fond d'écran fixe",
      autoOn: "Activée", autoOff: "Désactivée",
      autoWhen: function (names, seconds) {
        return "Quand " + names.join(" ou ") + " s'allume alors que l'accueil est affiché, le téléviseur passe sur son entrée après " +
          countFr(seconds, "seconde", "secondes") + ".";
      },
      autoNone: "Aucun appareil HDMI avec HDMI-CEC trouvé pour l'instant.",
      autoKeys: "OK bascule tout de suite · toute autre touche annule",
      autoToggle: "OK active ou désactive",
      autoToast: function (name) { return name + " est allumé · OK bascule tout de suite · toute autre touche annule"; },
      aboutBuilt: "Accueil natif maison, basé sur Free My TV (licence MIT)",
      aboutWallpapers: function (n) { return countFr(n, "fond d'écran stocké", "fonds d'écran stockés") + " sur le téléviseur"; },
      aboutOffline: "Hors ligne : données du SDK local du moteur",
      liveInputs: function (names) { return "Entrées avec signal : " + (names.join(", ") || "aucune"); },
      consents: function (at, what) { return "Consentements VIDAA " + at + " : " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · nouveaux : " + added + " · mis à jour : " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "fermé automatiquement" : "laissé ouvert") + " après " + countFr(tries, "vérification", "vérifications");
      },
      empty: "Rien ici pour l'instant · Toutes et Réglages sont en haut"
    },
    pt: {
      name: "Português", tabWidth: 13.5,
      tabs: ["Início", "Todos", "Ajustes", "Preferências"],
      prefRows: ["Ocultar apps", "Favoritos", "Reordenar favoritos", "Papel de parede", "Troca automática", "Idioma", "Sobre"],
      days: ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
      months: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
      date: function (day, date, month) { return day + ", " + date + " de " + month; },
      starting: "Iniciando serviços…",
      waiting: "Aguardando dados da TV…",
      native: function (apps, inputs) { return "Nativo · " + count(apps, "app", "apps") + " · " + count(inputs, "entrada", "entradas"); },
      startFailed: function (why) { return "Falha ao iniciar: " + why; },
      saveFailed: function (why) { return "Não foi possível salvar as preferências: " + why; },
      failed: function (why) { return "Falha: " + why; },
      moving: "Movendo",
      movingItem: function (label) { return "Movendo " + label; },
      gallery: "Galeria", none: "Nenhum", on: "Sim", off: "Não",
      hidden: function (n) { return count(n, "oculto", "ocultos"); },
      inDock: function (n) { return n + " no dock"; },
      current: function (label) { return "Atual: " + label; },
      hideKeys: "OK oculta ou mostra · Voltar retorna",
      editKeys: "OK adiciona ou remove · Voltar retorna",
      reorderKeys: "OK pega ou solta · esquerda e direita movem · Voltar retorna",
      applyKeys: "OK aplica · Voltar retorna",
      hiddenDetail: function (apps, inputs) { return "ocultos · " + count(apps, "app", "apps") + " e " + count(inputs, "entrada", "entradas"); },
      dockApps: "Os apps que aparecem no dock do Início",
      dockOrder: "A ordem em que aparecem no dock",
      galleryNow: function (label) { return "Galeria · agora: " + label; },
      galleryHint: "Muda a cada 10 min e ao sair de um app",
      noWallpaper: "Sem papel de parede", fixedWallpaper: "Papel de parede fixo",
      autoOn: "Ativada", autoOff: "Desativada",
      autoWhen: function (names, seconds) {
        return "Quando " + names.join(" ou ") + " é ligado com o Início na tela, a TV muda para essa entrada após " +
          count(seconds, "segundo", "segundos") + ".";
      },
      autoNone: "Nenhum dispositivo HDMI com HDMI-CEC encontrado ainda.",
      autoKeys: "OK troca agora · qualquer outra tecla cancela",
      autoToggle: "OK ativa ou desativa",
      autoToast: function (name) { return name + " foi ligado · OK troca agora · qualquer outra tecla cancela"; },
      aboutBuilt: "Tela inicial nativa própria, baseada no Free My TV (licença MIT)",
      aboutWallpapers: function (n) { return count(n, "papel de parede guardado", "papéis de parede guardados") + " na própria TV"; },
      aboutOffline: "Offline: dados do SDK local do motor",
      liveInputs: function (names) { return "Entradas com sinal: " + (names.join(", ") || "nenhuma"); },
      consents: function (at, what) { return "Consentimentos VIDAA " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · novos: " + added + " · atualizados: " + updated; },
      consentNotice: function (closed, tries) {
        return "eulaNotice · " + (closed ? "fechado automaticamente" : "deixado aberto") + " após " + count(tries, "verificação", "verificações");
      },
      empty: "Nada aqui ainda · Todos e Ajustes ficam no topo"
    },
    zh: {
      name: "简体中文", tabWidth: 27,
      tabs: ["主页", "全部", "设置", "偏好设置"],
      prefRows: ["隐藏应用", "收藏", "调整收藏顺序", "壁纸", "自动切换", "语言", "关于"],
      days: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
      months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
      date: function (day, date, month) { return month + date + "日 " + day; },
      starting: "正在启动服务…",
      waiting: "正在等待电视数据…",
      native: function (apps, inputs) { return "原生 · " + apps + " 个应用 · " + inputs + " 个输入源"; },
      startFailed: function (why) { return "启动失败：" + why; },
      saveFailed: function (why) { return "无法保存偏好设置：" + why; },
      failed: function (why) { return "失败：" + why; },
      moving: "移动中",
      movingItem: function (label) { return "正在移动 " + label; },
      gallery: "图库", none: "无", on: "开", off: "关",
      hidden: function (n) { return "已隐藏 " + n + " 项"; },
      inDock: function (n) { return "Dock 中有 " + n + " 个"; },
      current: function (label) { return "当前：" + label; },
      hideKeys: "OK 隐藏或显示 · 返回键退出",
      editKeys: "OK 添加或移除 · 返回键退出",
      reorderKeys: "OK 拿起或放下 · 左右键移动 · 返回键退出",
      applyKeys: "OK 应用 · 返回键退出",
      hiddenDetail: function (apps, inputs) { return "已隐藏 · " + apps + " 个应用和 " + inputs + " 个输入源"; },
      dockApps: "显示在主页 Dock 中的应用",
      dockOrder: "它们在 Dock 中的排列顺序",
      galleryNow: function (label) { return "图库 · 当前：" + label; },
      galleryHint: "每 10 分钟以及离开应用时更换",
      noWallpaper: "无壁纸", fixedWallpaper: "固定壁纸",
      autoOn: "已开启", autoOff: "已关闭",
      autoWhen: function (names, seconds) {
        return "主页显示时，如果 " + names.join(" 或 ") + " 开机，电视会在 " + seconds + " 秒后切换到它的输入源。";
      },
      autoNone: "尚未发现支持 HDMI-CEC 的 HDMI 设备。",
      autoKeys: "OK 立即切换 · 按其他任意键取消",
      autoToggle: "OK 开启或关闭",
      autoToast: function (name) { return name + " 已开机 · OK 立即切换 · 按其他键取消"; },
      aboutBuilt: "基于 MIT 许可的 Free My TV 打造的原生主页",
      aboutWallpapers: function (n) { return "电视本机存有 " + n + " 张壁纸"; },
      aboutOffline: "离线：数据来自引擎的本地 SDK",
      liveInputs: function (names) { return "有信号的输入源：" + (names.join("、") || "无"); },
      consents: function (at, what) { return "VIDAA 许可 " + at + "：" + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · 新增：" + added + " · 更新：" + updated; },
      consentNotice: function (closed, tries) { return "eulaNotice · " + (closed ? "已自动关闭" : "保持打开") + " · 检查了 " + tries + " 次"; },
      empty: "这里还没有内容 · “全部”和“设置”在上方"
    },
    ja: {
      name: "日本語", tabWidth: 27,
      tabs: ["ホーム", "すべて", "設定", "環境設定"],
      prefRows: ["アプリを隠す", "お気に入り", "お気に入りの並べ替え", "壁紙", "自動切り替え", "言語", "情報"],
      days: ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"],
      months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
      date: function (day, date, month) { return month + date + "日 " + day; },
      starting: "サービスを起動中…",
      waiting: "テレビのデータを待っています…",
      native: function (apps, inputs) { return "ネイティブ · アプリ " + apps + " 個 · 入力 " + inputs + " 個"; },
      startFailed: function (why) { return "起動に失敗しました: " + why; },
      saveFailed: function (why) { return "設定を保存できませんでした: " + why; },
      failed: function (why) { return "失敗しました: " + why; },
      moving: "移動中",
      movingItem: function (label) { return label + " を移動中"; },
      gallery: "ギャラリー", none: "なし", on: "オン", off: "オフ",
      hidden: function (n) { return n + " 個を非表示"; },
      inDock: function (n) { return "Dock に " + n + " 個"; },
      current: function (label) { return "現在: " + label; },
      hideKeys: "OK で表示/非表示 · 戻るで終了",
      editKeys: "OK で追加/削除 · 戻るで終了",
      reorderKeys: "OK でつかむ/置く · 左右で移動 · 戻るで終了",
      applyKeys: "OK で適用 · 戻るで終了",
      hiddenDetail: function (apps, inputs) { return "非表示 · アプリ " + apps + " 個、入力 " + inputs + " 個"; },
      dockApps: "ホームの Dock に表示するアプリ",
      dockOrder: "Dock に並ぶ順番",
      galleryNow: function (label) { return "ギャラリー · 現在: " + label; },
      galleryHint: "10 分ごと、およびアプリを終了したときに切り替わります",
      noWallpaper: "壁紙なし", fixedWallpaper: "固定の壁紙",
      autoOn: "オン", autoOff: "オフ",
      autoWhen: function (names, seconds) {
        return "ホーム表示中に " + names.join(" または ") + " の電源が入ると、" + seconds + " 秒後にその入力へ切り替わります。";
      },
      autoNone: "HDMI-CEC 対応の HDMI 機器がまだ見つかりません。",
      autoKeys: "OK ですぐ切り替え · ほかのキーでキャンセル",
      autoToggle: "OK でオン/オフ",
      autoToast: function (name) { return name + " の電源が入りました · OK ですぐ切り替え · ほかのキーでキャンセル"; },
      aboutBuilt: "MIT ライセンスの Free My TV をもとにした独自のネイティブホーム",
      aboutWallpapers: function (n) { return "テレビ本体に壁紙を " + n + " 枚保存"; },
      aboutOffline: "オフライン: エンジンのローカル SDK のデータを使用",
      liveInputs: function (names) { return "信号のある入力: " + (names.join("、") || "なし"); },
      consents: function (at, what) { return "VIDAA の同意 " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · 新規: " + added + " · 更新: " + updated; },
      consentNotice: function (closed, tries) { return "eulaNotice · " + tries + " 回の確認後、" + (closed ? "自動で閉じました" : "開いたままにしました"); },
      empty: "まだ何もありません · 「すべて」と「設定」は上にあります"
    },
    hi: {
      name: "हिन्दी", tabWidth: 11,
      tabs: ["होम", "सभी", "सेटिंग्स", "प्राथमिकताएँ"],
      prefRows: ["ऐप्स छिपाएँ", "पसंदीदा", "पसंदीदा का क्रम", "वॉलपेपर", "ऑटो स्विच", "भाषा", "परिचय"],
      days: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
      months: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
      date: function (day, date, month) { return day + ", " + date + " " + month; },
      starting: "सेवाएँ शुरू हो रही हैं…",
      waiting: "टीवी के डेटा की प्रतीक्षा…",
      native: function (apps, inputs) { return "नेटिव · " + apps + " ऐप · " + inputs + " इनपुट"; },
      startFailed: function (why) { return "शुरू नहीं हो सका: " + why; },
      saveFailed: function (why) { return "प्राथमिकताएँ सहेजी नहीं जा सकीं: " + why; },
      failed: function (why) { return "विफल: " + why; },
      moving: "ले जा रहे हैं",
      movingItem: function (label) { return label + " को ले जा रहे हैं"; },
      gallery: "गैलरी", none: "कोई नहीं", on: "चालू", off: "बंद",
      hidden: function (n) { return n + " छिपे हुए"; },
      inDock: function (n) { return "डॉक में " + n; },
      current: function (label) { return "अभी: " + label; },
      hideKeys: "OK से छिपाएँ या दिखाएँ · वापस जाने के लिए Back",
      editKeys: "OK से जोड़ें या हटाएँ · वापस जाने के लिए Back",
      reorderKeys: "OK से उठाएँ या रखें · बाएँ और दाएँ से खिसकाएँ · वापस जाने के लिए Back",
      applyKeys: "OK से लागू करें · वापस जाने के लिए Back",
      hiddenDetail: function (apps, inputs) { return "छिपे हुए · " + apps + " ऐप और " + inputs + " इनपुट"; },
      dockApps: "होम के डॉक में दिखने वाले ऐप",
      dockOrder: "डॉक में उनके दिखने का क्रम",
      galleryNow: function (label) { return "गैलरी · अभी: " + label; },
      galleryHint: "हर 10 मिनट में और किसी ऐप से बाहर आने पर बदलता है",
      noWallpaper: "कोई वॉलपेपर नहीं", fixedWallpaper: "स्थिर वॉलपेपर",
      autoOn: "चालू", autoOff: "बंद",
      autoWhen: function (names, seconds) {
        return "होम स्क्रीन दिखते समय " + names.join(" या ") + " चालू होने पर टीवी " + seconds + " सेकंड बाद उसके इनपुट पर चला जाता है।";
      },
      autoNone: "HDMI-CEC वाला कोई HDMI डिवाइस अभी नहीं मिला।",
      autoKeys: "OK से तुरंत स्विच करें · कोई और बटन रद्द करता है",
      autoToggle: "OK से चालू या बंद करें",
      autoToast: function (name) { return name + " चालू है · OK से तुरंत स्विच करें · कोई और बटन रद्द करता है"; },
      aboutBuilt: "MIT लाइसेंस वाले Free My TV पर बना अपना नेटिव होम",
      aboutWallpapers: function (n) { return "टीवी में ही " + n + " वॉलपेपर सहेजे हैं"; },
      aboutOffline: "ऑफ़लाइन: डेटा इंजन के लोकल SDK से",
      liveInputs: function (names) { return "सिग्नल वाले इनपुट: " + (names.join(", ") || "कोई नहीं"); },
      consents: function (at, what) { return "VIDAA सहमतियाँ " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · नए: " + added + " · अपडेट किए गए: " + updated; },
      consentNotice: function (closed, tries) { return "eulaNotice · " + tries + " जाँच के बाद " + (closed ? "अपने-आप बंद हुआ" : "खुला छोड़ा गया"); },
      empty: "यहाँ अभी कुछ नहीं है · «सभी» और «सेटिंग्स» ऊपर हैं"
    },
    ar: {
      name: "العربية", tabWidth: 13.5, rtl: true,
      tabs: ["الرئيسية", "الكل", "الإعدادات", "التفضيلات"],
      prefRows: ["إخفاء التطبيقات", "المفضلة", "ترتيب المفضلة", "الخلفية", "التبديل التلقائي", "اللغة", "حول"],
      days: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
      months: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
      date: function (day, date, month) { return day + "، " + date + " " + month; },
      starting: "جارٍ بدء الخدمات…",
      waiting: "في انتظار بيانات التلفزيون…",
      native: function (apps, inputs) { return "أصلي · التطبيقات: " + apps + " · المداخل: " + inputs; },
      startFailed: function (why) { return "تعذّر البدء: " + why; },
      saveFailed: function (why) { return "تعذّر حفظ التفضيلات: " + why; },
      failed: function (why) { return "فشل: " + why; },
      moving: "جارٍ النقل",
      movingItem: function (label) { return "جارٍ نقل " + label; },
      gallery: "المعرض", none: "بدون", on: "مفعّل", off: "متوقف",
      hidden: function (n) { return "المخفية: " + n; },
      inDock: function (n) { return "في الشريط: " + n; },
      current: function (label) { return "الحالي: " + label; },
      hideKeys: "OK يخفي أو يُظهر · زر الرجوع للعودة",
      editKeys: "OK يضيف أو يزيل · زر الرجوع للعودة",
      reorderKeys: "OK يلتقط أو يضع · اليسار واليمين للتحريك · زر الرجوع للعودة",
      applyKeys: "OK يطبّق · زر الرجوع للعودة",
      hiddenDetail: function (apps, inputs) { return "مخفية · التطبيقات: " + apps + " · المداخل: " + inputs; },
      dockApps: "التطبيقات الظاهرة في شريط الصفحة الرئيسية",
      dockOrder: "ترتيب ظهورها في الشريط",
      galleryNow: function (label) { return "المعرض · الآن: " + label; },
      galleryHint: "تتغيّر كل 10 دقائق وعند الخروج من تطبيق",
      noWallpaper: "بدون خلفية", fixedWallpaper: "خلفية ثابتة",
      autoOn: "مفعّل", autoOff: "متوقف",
      autoWhen: function (names, seconds) {
        // 1 ثانية، 2 ثانيتان، 3-10 ثوانٍ، 11+ ثانية
        var wait = seconds === 1 ? "ثانية واحدة" : seconds === 2 ? "ثانيتين"
          : seconds + (seconds % 100 >= 3 && seconds % 100 <= 10 ? " ثوانٍ" : " ثانية");
        return "عند تشغيل " + names.join(" أو ") + " أثناء عرض الصفحة الرئيسية، ينتقل التلفزيون إلى مدخله بعد " + wait + ".";
      },
      autoNone: "لم يُعثر بعد على جهاز HDMI يدعم HDMI-CEC.",
      autoKeys: "OK يبدّل الآن · أي زر آخر يلغي",
      autoToggle: "OK يفعّل أو يوقف",
      autoToast: function (name) { return name + " يعمل الآن · OK يبدّل الآن · أي زر آخر يلغي"; },
      aboutBuilt: "شاشة رئيسية أصلية خاصة مبنية على Free My TV برخصة MIT",
      aboutWallpapers: function (n) { return "الخلفيات المحفوظة على التلفزيون نفسه: " + n; },
      aboutOffline: "بلا اتصال: البيانات من SDK المحلي للمحرّك",
      liveInputs: function (names) { return "المداخل ذات الإشارة: " + (names.join("، ") || "لا يوجد"); },
      consents: function (at, what) { return "موافقات VIDAA " + at + ": " + what; },
      consentPolicy: function (from, added, updated) { return "privacyPolicy (" + from + ") · جديدة: " + added + " · محدّثة: " + updated; },
      consentNotice: function (closed, tries) { return "eulaNotice · " + (closed ? "أُغلق تلقائيًا" : "تُرك مفتوحًا") + " · عدد الفحوص: " + tries; },
      empty: "لا شيء هنا بعد · «الكل» و«الإعدادات» في الأعلى"
    }
  };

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
    var TOP_COUNT = STRINGS.en.tabs.length;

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
    function wallpaperLabel(mode, L) {
      if (mode === "none") return L.none;
      for (var i = 0; i < GALLERY.length; i++) if (GALLERY[i].id === mode) return GALLERY[i].label;
      return L.gallery;
    }

    // The TV's local time. The engine's own time zone is not the TV's (the vendor UI never reads it: it works local
    // time out from the TV's settings), so the offset comes from the SDK; the engine's zone is only the fallback.
    // tvNow() is a Date whose UTC fields hold the TV's local time, the way the SDK's own dates do.
    var clockOffset = null;
    function syncClock() {
      var engine = new Date();
      clockOffset = -engine.getTimezoneOffset() * 60000;
      try {
        var date = root._V_SDK_ && root._V_SDK_.biz && root._V_SDK_.biz.date;
        var local = date && typeof date.getLocalLongTime === "function" ? Number(date.getLocalLongTime()) : NaN;   // seconds
        if (isFinite(local) && local > 0) clockOffset = (local - Math.ceil(engine.getTime() / 1000)) * 1000;
      } catch (error) { root.AlvidaaHomeError = "clock: " + String(error && error.message || error); }
    }
    function tvNow() {
      if (clockOffset === null) syncClock();
      return new Date(new Date().getTime() + clockOffset);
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
        var d = tvNow();
        entry.at = ("0" + d.getUTCHours()).slice(-2) + ":" + ("0" + d.getUTCMinutes()).slice(-2) + " " + d.getUTCDate() + "/" + (d.getUTCMonth() + 1);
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
          now: tvNow(), width: root.innerWidth || 1920,
          lang: LANGS.indexOf(prefs.lang) >= 0 ? prefs.lang : "en",
          status: ["starting"],   // a STRINGS key and its values, or plain text from the TV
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
              data.waiting ? ["waiting"] : ["native", vm.apps.length, vm.sources.length];
            vm.clamp();
            vm.watchSignals();
            });
            this._platform.start();
          } catch (error) {
            root.AlvidaaHomeError = "start: " + String(error && error.message || error);
            this.status = ["startFailed", String(error && error.message || error)];
          }
          // the clock shows minutes; only touching `now` on a new minute avoids re-rendering every second.
          // The offset is read again then, so a change of the TV's time settings shows within a minute.
          syncClock();
          this.now = tvNow();
          this._clock = setInterval(function () {
            if (tvNow().getUTCMinutes() === vm.now.getUTCMinutes()) return;
            syncClock();
            vm.now = tvNow();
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
            var L = this.strings();
            var item = this.zone === "top" ? L.tabs[this.index] : this.list()[this.index];
            var label = typeof item === "string" ? item : item && (item.label || item.appName || this.sourceName(item));
            if (label) sdk.tts.speak(this.moving ? L.movingItem(label) : label);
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
              wallMode: this.wallMode, wallIndex: this.wallIndex, autoSwitch: this.autoSwitch, lang: this.lang
            });
          } catch (error) { this.status = ["saveFailed", error.message]; }
        },
        strings: function () { return STRINGS[this.lang] || STRINGS.en; },
        statusText: function () {
          var status = this.status, entry = typeof status === "string" ? status : this.strings()[status[0]];
          return typeof entry === "function" ? entry.apply(null, status.slice(1)) : entry;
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
          return glyph;
        },
        inputTiles: function (all) {
          var vm = this;
          var tiles = this.sources.map(function (source, i) {
            var sid = String(source.sourceId), label = vm.sourceName(source);
            var pinned = INPUT_ORDER.indexOf(sid);
            var device = isHdmi(source) && !!(source.deviceName && String(source.deviceName).trim());
            var glyph = vm.inputGlyph(source);
            return {
              appId: "__alvidaa_input__" + sid,
              appName: label,
              __port: vm.sourcePort(source, label),
              __glyph: INPUT_ICONS + "glyph-" + glyph + ".png",
              __ink: GLYPH_INK[glyph] || [2, 54],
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
          if (this.view === "prefs") return this.strings().prefRows;
          if (this.view === "wall") return this.wallItems();
          if (this.view === "lang") return LANGS.map(function (code) { return { lang: code, label: STRINGS[code].name }; });
          return this.shelf();
        },
        // Wallpaper picker: the rotating gallery, each wallpaper, and no wallpaper
        wallItems: function () {
          var L = this.strings();
          return [{ wall: "gallery", label: L.gallery, thumb: "gallery.jpg" }].concat(GALLERY.map(function (g) {
            return { wall: g.id, label: g.label, thumb: g.file };
          }), [{ wall: "none", label: L.none }]);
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
          var size = this.zone === "top" ? TOP_COUNT : this.list().length;
          this.index = Math.max(0, Math.min(this.index, size - 1));
        },
        show: function (view) { this.view = view; this.zone = "shelf"; this.index = 0; this.moving = false; },
        run: function (action) {
          var vm = this;
          try {
            var result = action();
            if (result && typeof result.then === "function") result.catch(function (error) { vm.status = ["failed", error.message]; });
          } catch (error) { this.status = ["failed", error.message]; }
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
            // Auto switch (row 4) toggles in place; About (row 6) has no screen
            this._prefsIndex = this.index;
            if (this.index === 0) this.show("hide");
            else if (this.index === 1) this.show("edit");
            else if (this.index === 2) this.show("reorder");
            else if (this.index === 3) {
              var mode = this.wallMode;
              this.show("wall");
              this.index = Math.max(0, this.wallItems().map(function (w) { return w.wall; }).indexOf(mode));
            } else if (this.index === 4) { this.autoSwitch = !this.autoSwitch; this.save(); }
            else if (this.index === 5) {
              var lang = this.lang;
              this.show("lang");
              this.index = Math.max(0, LANGS.indexOf(lang));
            }
          } else if (this.view === "wall") this.applyWall(item.wall);
          else if (this.view === "lang") { this.lang = item.lang; this.save(); }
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
            if (["edit", "hide", "wall", "lang"].indexOf(this.view) >= 0 && this.index >= 6) this.index -= 6;
            else if (this.view === "prefs" && this.index > 0) this.index--;
            else { this.zone = "top"; this.index = 0; }
          } else if (code === keys.DOWN) {
            if (this.view === "home") this.show("apps");
            else if (["edit", "hide", "wall", "lang"].indexOf(this.view) >= 0) this.index += 6;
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
          var L = this.strings();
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
            var time = ("0" + this.now.getUTCHours()).slice(-2) + ":" + ("0" + this.now.getUTCMinutes()).slice(-2);
            var longDate = L.date(L.days[this.now.getUTCDay()], this.now.getUTCDate(), L.months[this.now.getUTCMonth()]);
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
          var tabW = L.tabs.map(function (label) { return Math.round(label.length * L.tabWidth + 48); });
          var capsuleW = 12;
          tabW.forEach(function (w) { capsuleW += w; });
          if (home) frost(80, 72, capsuleW, 64, 32, "rgba(12,14,20,.42)");
          else nodes.push(h("div", { style: box(80, 72, capsuleW, 64, { borderRadius: 32, backgroundColor: "rgba(12,14,20,.30)" }) }, []));
          var tabX = 86;
          L.tabs.forEach(function (label, i) {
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
          // the language list scrolls only when the focus leaves its three rows
          if (this.view === "lang") start = Math.max(0, Math.floor(this.index / perRow) - 2) * perRow;

          // --- Preferences sub-screens: title and counter on top, a key legend at the bottom ---
          var summary = this.hiddenSummary();
          var currentLabel = this.wallMode === "gallery"
            ? GALLERY[((this.wallIndex % GALLERY.length) + GALLERY.length) % GALLERY.length].label : wallpaperLabel(this.wallMode, L);
          var headers = {
            hide: [L.prefRows[0], L.hidden(summary.apps + summary.inputs), L.hideKeys],
            edit: [L.prefRows[1], L.inDock(this.shelf().length), L.editKeys],
            reorder: [L.prefRows[2], this.moving ? L.moving : "", L.reorderKeys],
            wall: [L.prefRows[3], L.current(wallpaperLabel(this.wallMode, L)), L.applyKeys],
            lang: [L.prefRows[5], L.current(L.name), L.applyKeys]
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
            var values = [L.hidden(summary.apps + summary.inputs), L.inDock(this.shelf().length), "", wallpaperLabel(this.wallMode, L),
              this.autoSwitch ? L.on : L.off, L.name, VERSION];
            L.prefRows.forEach(function (label, i) {
              var f = vm.zone === "shelf" && vm.index === i, y = 200 + i * 108, last = i === 4 || i === 6;   // no sub-screen behind these rows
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
                last ? null : h("div", { style: box(730, 0, 30, 96, { direction: "ltr", fontSize: 40, lineHeight: 92, color: f ? "rgba(18,20,26,.7)" : "rgba(242,243,245,.5)" }) }, ["\u203a"])
              ].filter(Boolean)));
            });
            nodes.push(h("div", { style: box(945, 200, 870, 528, { borderRadius: 28, backgroundColor: "rgba(12,14,20,.35)" }) }, []));
            var px = 976, py = 231;
            if (row === 0) {
              nodes.push(h("div", { style: box(px, py, 700, 130, { fontSize: 120, lineHeight: 130, letterSpacing: -3, color: "#FFFFFF", textShadow: TS }) }, [String(summary.apps + summary.inputs)]));
              nodes.push(text(px + 4, py + 150, 28, L.hiddenDetail(summary.apps, summary.inputs), "rgba(255,255,255,.8)"));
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
              nodes.push(text(px, 658, 24, row === 2 ? L.dockOrder : L.dockApps, "rgba(255,255,255,.55)"));
            } else if (row === 3) {
              var thumb = this.bgA ? this.bgA.replace(WALL_BASE, WALL_BASE + "thumb/") : "";
              nodes.push(h("div", { style: box(px, py, 720, 405, {
                borderRadius: 18, overflow: "hidden", backgroundColor: "#0B0C0F",
                backgroundImage: thumb ? "url(" + JSON.stringify(thumb) + ")" : "none", backgroundSize: "cover", backgroundPosition: "center"
              }) }, []));
              nodes.push(text(px, py + 421, 28, this.wallMode === "gallery" ? L.galleryNow(currentLabel) : this.wallMode === "none" ? L.noWallpaper : currentLabel, "#FFFFFF"));
              nodes.push(text(px, py + 461, 23, this.wallMode === "gallery" ? L.galleryHint : L.fixedWallpaper, "rgba(255,255,255,.55)"));
            } else if (row === 4) {
              nodes.push(text(px, py + 10, 40, this.autoSwitch ? L.autoOn : L.autoOff, "#FFFFFF"));
              var watched = this.autoInputNames();
              // one block in normal flow: the sentence wraps to as many lines as the language and the device names need
              function line(size, height, gap, color, value) {
                return h("div", { style: { marginTop: gap * scale + "px", fontSize: size * scale + "px", lineHeight: height * scale + "px", color: color } }, [value]);
              }
              nodes.push(h("div", { style: box(px, py + 95, 810, null, { whiteSpace: "normal" }) }, [
                line(25, 40, 0, "rgba(255,255,255,.75)", watched.length ? L.autoWhen(watched, AUTO_SWITCH_MS / 1000) : L.autoNone),
                watched.length ? line(24, 34, 16, "rgba(255,255,255,.55)", L.autoKeys) : null,
                line(24, 34, 34, "rgba(255,255,255,.5)", L.autoToggle)
              ].filter(Boolean)));
            } else if (row === 5) {
              nodes.push(text(px, py + 10, 40, L.name, "#FFFFFF"));
              // the same order in every language; each name is one unbreakable piece, so a line never ends inside it
              nodes.push(h("div", { style: box(px, py + 100, 800, 260, {
                fontSize: 25, lineHeight: 44, color: "rgba(255,255,255,.55)", whiteSpace: "normal", overflow: "hidden", direction: "ltr"
              }) }, LANGS.map(function (code, i) {
                return h("span", { style: { display: "inline-block", whiteSpace: "nowrap" } },
                  [STRINGS[code].name + (i < LANGS.length - 1 ? "\u00a0\u00b7\u00a0" : "")]);
              })));
            } else {
              nodes.push(text(px, py + 10, 40, "Minimal Glass " + VERSION, "#FFFFFF"));
              nodes.push(text(px, py + 100, 25, L.aboutBuilt, "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 148, 25, L.aboutWallpapers(GALLERY.length), "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 196, 25, L.aboutOffline, "rgba(255,255,255,.75)"));
              nodes.push(text(px, py + 264, 24, this.statusText(), "rgba(255,255,255,.5)"));
              var log = this.eulaLog;
              if (log) {
                var what = log.page === "privacyPolicy"
                  ? L.consentPolicy(log.from || "?", JSON.stringify(log.newIds || []), JSON.stringify(log.updatedIds || []))
                  : L.consentNotice(log.closed, log.tries);
                nodes.push(h("div", { style: box(px, py + 360, 820, 130, { fontSize: 22, lineHeight: 32, color: "rgba(255,255,255,.5)", whiteSpace: "normal", overflow: "hidden" }) },
                  [L.consents(log.at, what)]));
              }
              var live = this.inputTiles(true).filter(function (t) { return t.__live; }).map(function (t) { return t.appName; });
              nodes.push(text(px, py + 312, 24, L.liveInputs(live), "rgba(255,255,255,.5)"));
            }
          }

          // --- tiles: Apple TV style, the app icon is the whole 5:3 tile ---
          var favoriteIds = this.shelf().map(id);
          if (shelf) frost(80, 786, 1760, 220, 40, "rgba(255,255,255,.14)");
          var layout = this.view === "apps" ? this.appsLayout() : null;
          var rowStart = layout && layout[this.index] ? Math.max(0, layout[this.index].row - 3) : 0;
          var sub = ["hide", "edit", "wall", "lang"].indexOf(this.view) >= 0;   // grids under a sub-screen header: 3 rows from y=260
          (this.view === "prefs" ? [] : layout ? items : items.slice(start, start + (shelf ? perRow : sub ? 18 : 24))).forEach(function (item, i) {
            var index = layout ? i : start + i;
            var cell = layout && layout[index];
            if (cell && (cell.row < rowStart || cell.row >= rowStart + 4)) return;
            var isApp = typeof item === "object" && item.appId != null;
            var label = typeof item === "string" ? item : item.label ? item.label : isApp ? item.appName : vm.sourceName(item);
            var isFavorite = vm.view === "edit" && isApp && favoriteIds.indexOf(id(item)) >= 0;
            var isHidden = vm.view === "hide" && isApp && vm.hidden.indexOf(id(item)) >= 0;
            var isCurrentWall = vm.view === "wall" && item.wall === vm.wallMode;
            var isCurrentLang = vm.view === "lang" && item.lang === vm.lang;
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
              var small = !input.__port && String(label).length > 15;
              // Glyph and text are centred in the tile as one block, whatever the number of lines. The block is
              // measured by what is drawn: the glyph's own rows at the top, and at the bottom the last baseline,
              // so the space under the letters (`under`) is added on top to balance it.
              var ink = input.__ink, under = input.__port ? 5 : small ? 4 : 6;
              var flow = function (more) {
                var style = {};
                Object.keys(more).forEach(function (key) { style[key] = typeof more[key] === "number" ? more[key] * scale + "px" : more[key]; });
                return style;
              };
              children.push(h("div", { style: box(0, 0, tw, th, { display: "flex", alignItems: "center" }) }, [
                h("div", { style: flow({ width: tw, paddingTop: under }) }, [
                  h("div", { style: flow({ position: "relative", height: ink[1] - ink[0] }) }, [
                    h("div", { style: box((tw - 56) / 2, -ink[0], 56, 56, {
                      backgroundImage: "url(" + JSON.stringify(input.__glyph) + ")",
                      backgroundSize: "100% 100%", backgroundRepeat: "no-repeat"
                    }) }, [])
                  ]),
                  h("div", { style: flow(small
                    ? { marginTop: 4, marginLeft: 10, marginRight: 10, fontSize: 21, lineHeight: 27, maxHeight: 54, color: "#FFFFFF",
                      whiteSpace: "normal", overflow: "hidden" }
                    : { marginTop: 4, marginLeft: 10, marginRight: 10, fontSize: 26, lineHeight: 34, color: "#FFFFFF",
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" })
                  }, [label]),
                  input.__port ? h("div", { style: flow({ marginLeft: 10, marginRight: 10, fontSize: 19, lineHeight: 26,
                    color: "rgba(242,243,245,.55)", whiteSpace: "nowrap", overflow: "hidden" }) }, [input.__port]) : null
                ].filter(Boolean))
              ]));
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
            if (isFavorite || isCurrentWall || isCurrentLang) {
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
            // a centred pill as wide as its text
            nodes.push(h("div", { style: box(0, 1010, 1920, 52, { textAlign: "center" }) }, [
              h("div", { style: {
                display: "inline-block", padding: "0 " + 40 * scale + "px", borderRadius: 26 * scale + "px",
                backgroundColor: "rgba(18,20,26,.85)", fontSize: 26 * scale + "px", lineHeight: 52 * scale + "px",
                color: "#FFFFFF", whiteSpace: "nowrap"
              } }, [L.autoToast(this.pendingInput.name)])
            ]));
          }

          if (!items.length && this.view !== "prefs") {
            nodes.push(text(104, shelf ? 870 : 320, 28, L.empty, "rgba(242,243,245,.6)"));
          }

          return h("div", { attrs: { id: "minimal-glass-home" }, style: {
            position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
            overflow: "hidden", backgroundColor: "#0B0C0F",
            // right-to-left text keeps the left-to-right layout: only the words run the other way
            direction: L.rtl ? "rtl" : "ltr", textAlign: "left",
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