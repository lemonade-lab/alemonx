export async function writeClipboardText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const prior = document.activeElement
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.top = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      textarea.remove()
      if (prior instanceof HTMLElement) prior.focus({preventScroll:true})
    }
  }
}
