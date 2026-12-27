// Runs inside browserHTTPRuntime. Only credentials explicitly supplied by the
// embedded page are transported. Browser-managed workbench credentials stay put.
(function () {
  const auth = 'X-ALX-Upstream-Authorization'
  const site = 'X-ALX-Upstream-Target'
  const current = mount + targetToken + '/'

  function destination(url) {
    const dest = new URL(url, location.origin)
    if (dest.origin !== location.origin || !dest.pathname.startsWith(mount)) return 'direct'
    return dest.pathname.startsWith(current) ? 'current' : 'other'
  }

  const nativeFetch = window.fetch
  window.fetch = function (input, init) {
    try {
      const url = map(input)
      const request = input instanceof Request
      const source = init && init.headers !== undefined ? init.headers : request && input.headers
      if (source) {
        const scope = destination(url)
        if (scope !== 'direct') {
          const headers = new Headers(source)
          const value = headers.get('Authorization')
          headers.delete(auth)
          headers.delete(site)
          headers.delete('Authorization')
          if (scope === 'current' && value && !/^Bearer$/i.test(value)) {
            headers.set(auth, value)
            headers.set(site, targetToken)
          }
          init = Object.assign({}, init, { headers })
        }
      }
      const mapped = request ? (url === input.url ? input : new Request(url, input)) : url
      return nativeFetch.call(this, mapped, init)
    } catch (error) {
      return Promise.reject(error)
    }
  }

  // Preserve the native constructor, prototype, constants and upload events.
  const xhr = window.XMLHttpRequest.prototype
  const open = xhr.open
  const set = xhr.setRequestHeader
  const scopes = new WeakMap()
  xhr.open = function (method, url, ...args) {
    const mapped = map(url)
    scopes.set(this, { destination: destination(mapped), marked: false })
    return open.call(this, method, mapped, ...args)
  }
  xhr.setRequestHeader = function (name, value) {
    const scope = scopes.get(this)
    if (scope && scope.destination !== 'direct') {
      const key = String(name).toLowerCase()
      if (key === auth.toLowerCase() || key === site.toLowerCase()) return
      if (key === 'authorization') {
        const credential = String(value).trim()
        if (scope.destination !== 'current' || !credential || /^Bearer$/i.test(credential)) return
        if (!scope.marked) {
          set.call(this, site, targetToken)
          scope.marked = true
        }
        return set.call(this, auth, value)
      }
    }
    return set.call(this, name, value)
  }
})()
