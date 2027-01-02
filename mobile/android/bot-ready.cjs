// The bundled AlemonJS uses direct IPC when no HTTP port is configured.
// Observe the existing child handshake without opening a management port.
const diagnostics = require('node:diagnostics_channel')
diagnostics.subscribe('child_process', ({ process: child }) => {
  const ready = message => {
    if (message?.type !== 'app_ready') return
    child.off('message', ready)
    console.log('[ALX] ALEMON_APP_READY pid=' + child.pid)
  }
  child.on('message', ready)
})
