// ==UserScript==
// @name Stremio VIDAA port: 1080p layout on the 720p viewport
// @match https://noobygains.github.io/stremio-vidaa-tv/*
// @run-at document-start
// ==/UserScript==

// The browser lays pages out at 1280x720 (devicePixelRatio 1.5). The port shrinks the UI with body zoom 65% but
// only sets window.screen720p 2 s after load, so Theater renders its pages without the .page-720p class
// (height 153.8vh) and every page is cut at 65% of the screen height. Setting it before the app starts fixes that.
// Installed in /var/local/webengine/odin_home_browser/userjs/ (re-copied by the postinst).
(function () {
  var s = document.createElement("script");
  s.textContent = "window.screen720p = true;";
  (document.head || document.documentElement).appendChild(s);
  s.remove();
})();
