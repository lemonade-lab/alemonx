// The server creates a named subdirectory on the host, which may use
// different path separators from the browser's operating system.
export function projectPath(parent: string, name: string) {
  const separator = parent.startsWith('/') ? '/' : '\\'
  return parent.replace(/[\\/]$/, '') + separator + name
}
