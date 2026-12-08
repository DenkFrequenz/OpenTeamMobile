/* Deliberately independent of the app module and optional browser features. */
(function () {
  var root = document.getElementById('root');
  if (!root || !document.getElementById('startup-screen')) return;
  function recover() {
    if (!document.getElementById('startup-screen')) return;
    document.getElementById('startup-status').hidden = true;
    document.getElementById('startup-recovery').hidden = false;
  }
  var timer = setTimeout(recover, 15000);
  window.addEventListener('error', recover);
  window.addEventListener('unhandledrejection', recover);
  var observer = new MutationObserver(function () {
    if (document.getElementById('startup-screen')) return;
    clearTimeout(timer);
    window.removeEventListener('error', recover);
    window.removeEventListener('unhandledrejection', recover);
    observer.disconnect();
  });
  observer.observe(root, { childList: true });
})();
