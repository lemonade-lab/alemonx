import { useAutoSave } from '../hooks/useAutoSave'
import { useState, useEffect } from 'react'
import { Package } from './icons'
import { ConfigFieldsEditor } from './PackageConfigFields'
import { sameConfigValues } from './configFieldUtils'
import { type PackageConfig } from '../store/workspaceApi'
import { PlatformLogo } from './ProjectIndicators'

export function ProjectExtensionConfigsPanel({
  configs,
  loading,
  onSave
}: {
  configs: PackageConfig[]
  loading: boolean
  onSave: (pkg: string, values: Record<string, unknown>) => Promise<boolean>
}) {
  // A config declaration is optional. Do not turn its absence into an error
  // for ordinary robots that do not expose project-specific settings.
  if (!loading && configs.length === 0) return null
  return (
    <details
      className="project-config-panel group overflow-hidden rounded-xl border border-slate-200 bg-white"
      open={false}
    >
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 text-sm font-semibold text-slate-700 marker:content-none [&::-webkit-details-marker]:hidden">
        <Package className="size-4" />
        <strong>项目扩展配置</strong>
        <span className="text-[11px] font-medium text-slate-400">
          {loading ? '识别中…' : `${configs.length} 项`}
        </span>
        <i className="ml-auto text-lg font-normal text-slate-400 transition-transform group-open:rotate-90">
          ›
        </i>
      </summary>
      <div className="grid gap-3 border-t border-slate-100 p-3">
        {loading ? (
          <p className="text-sm text-slate-500">正在识别当前项目的扩展配置…</p>
        ) : (
          configs.map(config => (
            <PackageConfigFieldsItem
              key={config.package}
              config={config}
              onSave={values => onSave(config.package, values)}
            />
          ))
        )}
      </div>
    </details>
  )
}

function PackageConfigFieldsItem({
  config,
  onSave
}: {
  config: PackageConfig
  onSave: (values: Record<string, unknown>) => Promise<boolean>
}) {
  const [values, setValues] = useState<Record<string, unknown>>({})
  const scheduleSave = useAutoSave(onSave)
  const updateValue = (name: string, value: unknown) => {
    const next = { ...values, [name]: value }
    setValues(next)
    scheduleSave(next)
  }
  useEffect(() => {
    const next: Record<string, unknown> = {}
    for (const field of config.fields ?? []) {
      if (field.name in config.values) {
        next[field.name] = config.values[field.name]
      } else if (field.default !== undefined && field.default !== null) {
        next[field.name] = field.default
      }
    }
    setValues(current => (sameConfigValues(current, next) ? current : next))
  }, [config, setValues])
  return (
    <details
      className="group overflow-hidden rounded-lg border border-slate-200 bg-white"
      open={false}
    >
      <summary className="flex min-h-10 cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 marker:content-none [&::-webkit-details-marker]:hidden">
        <PlatformLogo logo={config.logo} className="size-4" />
        <strong>{config.package}</strong>
        <span className="text-[11px] font-medium text-slate-400">
          {config.namespace}
        </span>
        <i className="ml-auto text-base font-normal text-slate-400 transition-transform group-open:rotate-90">
          ›
        </i>
      </summary>
      <div className="grid gap-3 border-t border-slate-100 p-3">
        <ConfigFieldsEditor
          fields={config.fields ?? []}
          values={values}
          onChange={updateValue}
        />
      </div>
    </details>
  )
}
