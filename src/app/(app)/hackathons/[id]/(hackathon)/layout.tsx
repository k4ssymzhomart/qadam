import { notFound } from 'next/navigation'
import { insideTheApp } from '@/lib/visits'
import { readHackathon } from './read-hackathon'

/** A hackathon the reader may not see is a real 404 (P4 §6). */
export default async function HackathonGate({ children, params }: LayoutProps<'/hackathons/[id]'>) {
  if (!(await insideTheApp()) && !(await readHackathon((await params).id)).hackathon) notFound()
  return children
}
