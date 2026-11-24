import { TermRegistry } from './TermRegistry.ts'
import { LLMService } from '../services/LLMService.ts'
import type { ILLMService } from './types'

/**
 * Global singleton for explainer services.
 * Components import these directly instead of using React Context,
 * which avoids the $RefreshSig$ transform issue with custom hooks.
 */
export const termRegistry = new TermRegistry()
export const llmService: ILLMService = new LLMService()
