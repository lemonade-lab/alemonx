export function backpackDirectory(root: string) {
  if (!root) return ''
  const cleaned = root.replace(/[\\/]+$/, '')
  const separator = cleaned.includes('\\') ? '\\' : '/'
  return `${cleaned}${separator}packages`
}

// robotAppToken base64url-encodes a robot directory path without padding so it
// can sit in a URL path segment, matching the backend's robotAppToken.
export function robotAppToken(root: string) {
  return btoa(
    Array.from(new TextEncoder().encode(root), byte =>
      String.fromCharCode(byte)
    ).join('')
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}
