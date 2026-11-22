import { useCanvasLanguage } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@openai/apps-sdk-ui/components/Button'
import { Reload } from '@openai/apps-sdk-ui/components/Icon'
import { listModels, ModelListError, supportsModelList, type ListedModel, type ModelListFailure } from '../services/ModelList'
import type { LLMConfig } from '../core/types'
import { LLM_PROVIDERS, type LLMProvider } from '../core/llmProviders'

interface Props {
  config: LLMConfig
  onSave: (cfg: LLMConfig) => void
}

const PROVIDER_OPTIONS = Object.entries(LLM_PROVIDERS)

export function LLMConfigPanel({ config, onSave }: Props) {
  const { t } = useCanvasLanguage()
  const [form, setForm] = useState<LLMConfig>({ ...config })
  const [saved, setSaved] = useState(false)
  const [customModel, setCustomModel] = useState(false)
  const [reload, setReload] = useState(0)
  const [catalogue, setCatalogue] = useState<{ scope: string; models: ListedModel[]; error?: ModelListFailure; loading?: boolean } | null>(null)
  const canList = supportsModelList(form.provider)
  // Scope results to the current endpoint and credentials; never persist catalogue keys.
  const scope = JSON.stringify([form.provider, form.endpoint.trim(), form.apiKey.trim()])
  const currentCatalogue = catalogue?.scope === scope ? catalogue : null
  const models = currentCatalogue?.models ?? []
  const loading = canList && Boolean(form.apiKey.trim()) && (!currentCatalogue || currentCatalogue.loading)
  useEffect(() => {
    if (!supportsModelList(form.provider) || !form.apiKey.trim()) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setCatalogue({ scope, models: [], loading: true })
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
      void listModels({ provider: form.provider, endpoint: form.endpoint, apiKey: form.apiKey }, signal)
        .then(models => { if (!controller.signal.aborted) setCatalogue({ scope, models }) })
        .catch(error => {
          if (!controller.signal.aborted) setCatalogue({ scope, models: [], error: error instanceof ModelListError ? error.reason : 'network' })
        })
    }, 600)
    return () => { clearTimeout(timer); controller.abort() }
  }, [form.provider, form.endpoint, form.apiKey, scope, reload])
  const listError = currentCatalogue?.error
  const errorMessage = listError === 'credentials' ? t('Check your API key.')
    : listError === 'permission' ? t('This key cannot list models.')
    : listError === 'rateLimit' ? t('Too many requests. Try again shortly.')
    : listError === 'network' ? t('Could not connect. Check your network and endpoint CORS settings.')
    : t('Could not read the model list. Check your endpoint.')
  const handleSave = useCallback(() => {
    onSave(form)
    setSaved(true)
  }, [form, onSave])

  const isDisabled = form.provider === 'disabled'
  const provider = LLM_PROVIDERS[form.provider]

  return (
    <section className="llm-settings" onChange={() => setSaved(false)}>
      <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 16 }}>
        {t("LLM 設定")}
      </div>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="llm-provider" style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>
          {t("服務 Provider")}
        </label>
        <select id="llm-provider"
          value={form.provider}
          onChange={(e) => {
            const next = e.target.value as LLMProvider
            // Keep credentials and endpoint overrides scoped to their provider.
            setForm({ ...form, provider: next, endpoint: '', model: '', apiKey: '' })
            setCustomModel(false)
          }}
          style={{
            appearance: 'auto',
            width: '100%',
            padding: '6px 8px',
            borderRadius: 6,
            border: '1px solid var(--card-border)',
            fontSize: 14,
            backgroundColor: 'var(--card)',
            color: 'var(--text)',
          }}
        >
          {PROVIDER_OPTIONS.map(([value, opt]) => (
            <option key={value} value={value}>
              {value === 'disabled' ? t("Disabled") : opt.label}
            </option>
          ))}
        </select>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="llm-endpoint" style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>
          Endpoint
        </label>
        <input id="llm-endpoint"
          type="text"
          value={form.endpoint}
          onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
          disabled={isDisabled}
          placeholder={provider.endpoint || 'https://your-provider.example/v1'}
          style={{
            width: '100%',
            padding: '6px 8px',
            borderRadius: 6,
            border: '1px solid var(--card-border)',
            fontSize: 14,
            backgroundColor: 'var(--card)',
            color: 'var(--text)',
            boxSizing: 'border-box',
          }}
        />
        <p style={{ fontSize: 12, marginTop: 6 }}>{t("留空使用此 Provider 的預設位址；自訂位址請填 API base URL。")}</p>
      </div>

      <div style={{ marginBottom: 16 }}>
        <label htmlFor="llm-key" style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>
          API Key
        </label>
        <input id="llm-key"
          type="password"
          value={form.apiKey}
          onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
          disabled={isDisabled}
          placeholder={['llama.cpp', 'ollama', 'openai-compatible', 'litellm'].includes(form.provider) ? t("(optional)") : 'API Key'}
          style={{
            width: '100%',
            padding: '6px 8px',
            borderRadius: 6,
            border: '1px solid var(--card-border)',
            fontSize: 14,
            backgroundColor: 'var(--card)',
            color: 'var(--text)',
            boxSizing: 'border-box',
          }}
        />
      </div>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="llm-model" style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>
          Model
        </label>
        {canList ? <>
          <select id="llm-model" value={customModel ? '__custom_model__' : form.model}
            aria-describedby="llm-model-status"
            onChange={event => {
              const custom = event.target.value === '__custom_model__'
              setCustomModel(custom)
              if (!custom) setForm({ ...form, model: event.target.value })
            }}
            aria-busy={Boolean(loading)}
            style={{ appearance: 'auto', width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--card-border)', background: 'var(--card)', color: 'var(--text)' }}>
            <option value="">{t('Select a model')}</option>
            {form.model && !models.some(model => model.id === form.model) && <option value={form.model}>{form.model} ({t('Current model')})</option>}
            {models.map(model => <option key={model.id} value={model.id}>{model.name === model.id ? model.id : `${model.name} · ${model.id}`}</option>)}
            <option value="__custom_model__">{t('Custom model ID…')}</option>
          </select>
          {customModel && <>
            <label htmlFor="llm-custom-model" style={{ display: 'block', marginTop: 8 }}>{t('Custom model ID')}</label>
            <input id="llm-custom-model" value={form.model} placeholder="model-id"
              onChange={event => setForm({ ...form, model: event.target.value })}
              style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--card-border)', background: 'var(--card)', color: 'var(--text)', boxSizing: 'border-box' }}/>
          </>}
          <div style={{ display: 'flex', alignItems: 'start', gap: 8, marginTop: 6 }}>
            <p id="llm-model-status" role={listError ? 'alert' : 'status'} style={{ flex: 1, fontSize: 12, margin: 0, color: listError ? 'var(--color-text-danger, #b42318)' : undefined }}>
              {!form.apiKey.trim() ? t('Enter your API key to load models.') : loading ? t('Loading models…') : listError ? errorMessage : models.length ? t('Model availability depends on your API permissions and endpoint.') : t('No supported models found. You can enter a custom model ID.')}
            </p>
            <Button type="button" color="secondary" variant="ghost" size="lg" uniform
              aria-label={t('Refresh models')} title={t('Refresh models')}
              disabled={!form.apiKey.trim() || Boolean(loading)}
              onClick={() => { setCatalogue(null); setReload(value => value + 1) }}
            ><Reload aria-hidden="true"/></Button>
          </div>
        </> : <input id="llm-model" type="text" value={form.model}
          onChange={event => setForm({ ...form, model: event.target.value })}
          disabled={isDisabled} placeholder={provider.model || 'model-id'}
          style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--card-border)', fontSize: 14, backgroundColor: 'var(--card)', color: 'var(--text)', boxSizing: 'border-box' }}/>}
      </div>

      <div style={{ marginBottom: 16 }}>
        <label htmlFor="llm-max-tokens" style={{ display: 'block', marginBottom: 4, fontWeight: 500 }}>
          {t("最大生成 tokens")}
        </label>
        <input id="llm-max-tokens" type="number" min={1} step={1}
          value={form.maxTokens ?? 8192} disabled={isDisabled}
          onChange={e => {
            const value = Number(e.target.value)
            if (Number.isSafeInteger(value) && value > 0) setForm({ ...form, maxTokens: value })
          }}
          style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--card-border)', background: 'var(--card)', color: 'var(--text)', boxSizing: 'border-box' }}
        />
        <p style={{ fontSize: 12, marginTop: 6 }}>{t("思考與正文共用此額度；預設 8192，上限取決於模型與伺服器。")}</p>
      </div>

      {!isDisabled && <p style={{ fontSize: 12, marginBottom: 16 }}>
        {t("直接從瀏覽器連接，Endpoint 須允許跨來源請求（CORS）。API Key 儲存在此瀏覽器；也可透過 LiteLLM Gateway 連接更多服務。")}
      </p>}

      {saved && <p role="status">{t("LLM 設定已儲存")}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          onClick={handleSave}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            border: 'none',
            background: 'var(--text)',
            color: 'var(--card)',
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          {t("儲存")}
        </button>
      </div>
    </section>
  )
}
