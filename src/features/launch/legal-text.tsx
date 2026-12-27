'use server'
import type { ReactNode } from 'react'
import { LegalDocument } from '@/components/legal/legal-document'

/** The rules or the privacy policy for the sheet on `/go`: read when somebody opens it, so that no phone loads them before. */
export async function readLegalText(doc: 'terms' | 'privacy'): Promise<ReactNode> {
  return <LegalDocument doc={doc === 'privacy' ? 'policy' : 'terms'} />
}
