// Capture install events while the application bundle is still loading (as in Kerr).
window.aftertastePwa = { prompt: null, installed: false }
window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault()
  window.aftertastePwa.prompt = event
})
window.addEventListener('appinstalled', function () {
  window.aftertastePwa.prompt = null
  window.aftertastePwa.installed = true
})
