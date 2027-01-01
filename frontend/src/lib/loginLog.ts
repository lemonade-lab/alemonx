export function isLoginCodeLog(line: string) {
  return /\[ALemonJS Console\] 请求 [\w-]{6} 的管理验证码[：:]/.test(line)
}

export function loginLogQuery(input: string) {
  const prefix = input.trim()
  return /^[\w-]{6}$/.test(prefix)
    ? '请求 ' + prefix + ' 的管理验证码'
    : '管理验证码'
}
