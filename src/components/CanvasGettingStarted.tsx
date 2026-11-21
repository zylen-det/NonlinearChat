import { useState } from 'react'
import { CloseBold, Settings, Chat } from '@openai/apps-sdk-ui/components/Icon'
import { useCanvasLanguage } from '../i18n'
import { useNodes } from '../canvas/context'

export function CanvasGettingStarted({ needsModel, expanded, onExpandedChange, onConfigure, alternative }: {
  needsModel: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onConfigure: () => void
  alternative?: { label: string; onOpen: () => void }
}) {
  const { t } = useCanvasLanguage()
  const nodes = useNodes()
  const hasContent = nodes.some(node => String(node.data.text ?? '').trim())
  const [showTip, setShowTip] = useState(true)
  if (!expanded) return <button className="getting-started-trigger" onClick={() => onExpandedChange(true)}>
    <Chat aria-hidden="true" />{t(needsModel ? 'Set up AI' : 'Canvas guide')}
  </button>
  return <aside className="getting-started" aria-label={t('Canvas guide')}>
    <header><h2>{t(needsModel ? 'Choose how you use AI' : hasContent ? 'Start with a few words' : 'A place for your next question')}</h2>
      <button className="getting-started-close" aria-label={t('Dismiss guide')} onClick={() => onExpandedChange(false)}><CloseBold aria-hidden="true" /></button>
    </header>
    <p>{t(needsModel ? 'Connect a model to explain ideas and ask follow-up questions.' : hasContent ? 'Select text in a saved card, then choose Explain or Ask.' : 'Add a card and write something you want to understand.')}</p>
    {needsModel && <nav className="getting-started-options" aria-label={t('AI options')}>
      <button onClick={onConfigure}><Settings aria-hidden="true" /><span><strong>Your own LLM</strong><small>{t('Your API or a local model')}</small></span></button>
      {alternative && <button onClick={alternative.onOpen}><Chat aria-hidden="true" /><span><strong>{alternative.label}</strong><small>{t('Use Infinity Explainer in your chatbot conversations')}</small></span></button>}
    </nav>}
    {hasContent && needsModel && showTip && <div className="getting-started-tip"><span>{t('You can keep writing and arranging cards while you decide.')}</span><button aria-label={t('Dismiss tip')} onClick={() => setShowTip(false)}><CloseBold aria-hidden="true" /></button></div>}
    {hasContent && !needsModel && <div className="getting-started-example"><span>{t('Select text')}</span><span>{t('Explain')} / {t('Ask')}</span></div>}
  </aside>
}
