import { type LanguagePreference, useCanvasLanguage } from '../i18n'
import { useEffect, useRef } from 'react'
import { Button } from '@openai/apps-sdk-ui/components/Button'
import { Input } from '@openai/apps-sdk-ui/components/Input'
import { ArrowLeft, ArrowRotateCcw, Moon, Sun } from '@openai/apps-sdk-ui/components/Icon'
import { LLMConfigPanel } from './LLMConfigPanel'
import type { LLMConfig } from '../core/types'

import type { Appearance } from '../services/Appearance'
import { CANVAS_VERSION } from '../version'

function colorHex(value: string) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')!
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  return '#' + Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3)
    .map(channel => channel.toString(16).padStart(2, '0')).join('')
}

function ColorSetting({ name, label, token, appearance, onChange }: {
  name: 'canvas' | 'card' | 'text'
  label: string
  token: string
  appearance: Appearance
  onChange: (appearance: Appearance) => void
}) {
  const { t } = useCanvasLanguage()
  const input = useRef<HTMLInputElement>(null)
  const hexInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const style = getComputedStyle(document.querySelector('.app')!)
    const value = appearance[name] ?? colorHex(style.getPropertyValue(token).trim())
    if (input.current) input.current.value = value
    if (hexInput.current) {
      hexInput.current.value = value
      hexInput.current.setCustomValidity('')
      hexInput.current.removeAttribute('aria-invalid')
    }
  }, [appearance, name, token])
  const commitHex = (field: HTMLInputElement) => {
    const raw = field.value.trim().replace(/^#/, '')
    if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(raw)) {
      field.setCustomValidity(t("請輸入有效的 HEX 色碼，例如 #336699。"))
      field.setAttribute('aria-invalid', 'true')
      field.reportValidity()
      return
    }
    const value = '#' + (raw.length === 3 ? [...raw].map(char => char + char).join('') : raw).toLowerCase()
    field.value = value
    field.setCustomValidity('')
    field.removeAttribute('aria-invalid')
    onChange({ ...appearance, [name]: value })
  }
  return <div className="color-setting">
    <label htmlFor={`appearance-${name}`}>{label}</label>
    <div className="color-setting-inputs">
      <Button color="secondary" variant="ghost" size="lg" uniform aria-label={t("Reset {label}", { label })}
        title={t("Reset {label}", { label })} onClick={() => {
          const next = { ...appearance }
          delete next[name]
          onChange(next)
        }}><ArrowRotateCcw /></Button>
      <Input ref={hexInput} id={`appearance-${name}`} className="color-hex-input" size="lg"
        aria-label={`${label} HEX`} placeholder="#336699" spellCheck={false} autoComplete="off"
        onChange={event => {
          const field = event.currentTarget
          field.setCustomValidity('')
          field.removeAttribute('aria-invalid')
          if (/^#?[\da-f]{6}$/i.test(field.value.trim())) commitHex(field)
        }}
        onBlur={event => commitHex(event.currentTarget)}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); commitHex(event.currentTarget) }
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.value = input.current!.value
            event.currentTarget.setCustomValidity('')
            event.currentTarget.removeAttribute('aria-invalid')
          }
        }} />
      <input ref={input} type="color" aria-label={label}
        onChange={event => onChange({ ...appearance, [name]: event.target.value })} />
    </div>
  </div>
}

export function SettingsPage({ appearance, onAppearanceChange, config, onSaveConfig, onClose, initialSection }: {
  initialSection?: 'model'
  appearance: Appearance
  onAppearanceChange: (appearance: Appearance) => void
  config?: LLMConfig
  onSaveConfig: (config: LLMConfig) => void
  onClose: () => void
}) {
  const { t } = useCanvasLanguage()
  const { preference, setPreference } = useCanvasLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const backdropPressed = useRef(false)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialog.current?.showModal()
    if (initialSection === 'model') {
      dialog.current?.querySelector('.llm-settings')?.scrollIntoView({ block: 'start' })
      dialog.current?.querySelector<HTMLElement>('#llm-provider')?.focus({ preventScroll: true })
    }
    return () => { previous?.focus({ preventScroll: true }) }
  }, [initialSection])

  // Read resolved theme tokens so the swatches always match the actual defaults.
  const fields = [
    ['canvas', t("畫布背景顏色"), '--bg'],
    ['card', t("Card 背景顏色"), '--card'],
    ['text', t("文字顏色"), '--text'],
  ] as const

  return <dialog ref={dialog} className="settings-page" aria-labelledby="settings-title"
    onPointerDown={event => {
      const bounds = event.currentTarget.getBoundingClientRect()
      backdropPressed.current = event.target === event.currentTarget &&
        (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)
    }}
    onClick={event => {
      const bounds = event.currentTarget.getBoundingClientRect()
      if (backdropPressed.current && event.target === event.currentTarget &&
        (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) onClose()
      backdropPressed.current = false
    }}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="settings-content">
      <header className="settings-header">
        <Button color="secondary" variant="ghost" size="xl" uniform aria-label={t("返回畫布")} title={t("返回畫布")} onClick={onClose}><ArrowLeft /></Button>
        <h1 id="settings-title">{t("設定")}</h1>
        <span className="settings-version">{CANVAS_VERSION}</span>
      </header>
      <section className="language-settings">
        <label htmlFor="canvas-language">{t("Language")}</label>
        <select id="canvas-language" value={preference} onChange={event => setPreference(event.target.value as LanguagePreference)}>
          <option value="auto">{t("Follow browser")}</option>
          <option value="en">English</option>
          <option value="zh-Hant">繁體中文</option>
          <option value="zh-Hans">简体中文</option>
        </select>
      </section>
      <section className="appearance-settings" aria-labelledby="appearance-title">
        <div className="appearance-header">
          <h2 id="appearance-title">{t("外觀")}</h2>
          <Button color="secondary" variant="ghost" size="lg" uniform aria-label={t("重設外觀")} title={t("重設外觀")}
            onClick={() => onAppearanceChange({ theme: appearance.theme })}><ArrowRotateCcw /></Button>
        </div>
        <p>{t("選擇預設主題，或自訂畫布、卡片與文字的顏色。變更會自動儲存。")}</p>
        <div className="theme-presets" role="group" aria-label={t("預設主題")}>
          <Button color="secondary" variant="outline" aria-label={t("Light mode")}
            aria-pressed={appearance.theme === 'light' && !appearance.canvas && !appearance.card && !appearance.text}
            onClick={() => onAppearanceChange({ theme: 'light' })}><Sun />{t("淺色")}</Button>
          <Button color="secondary" variant="outline" aria-label={t("Dark mode")}
            aria-pressed={appearance.theme === 'dark' && !appearance.canvas && !appearance.card && !appearance.text}
            onClick={() => onAppearanceChange({ theme: 'dark' })}><Moon />{t("深色")}</Button>
        </div>
        {fields.map(([key, label, token]) => <ColorSetting key={key} name={key} label={label} token={token}
          appearance={appearance} onChange={onAppearanceChange} />)}
      </section>
      {config && <LLMConfigPanel config={config} onSave={onSaveConfig} />}
    </div>
  </dialog>
}
