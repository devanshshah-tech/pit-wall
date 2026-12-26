import { Suspense } from 'react'
import { getArchiveIndex } from '@/lib/archive-index'
import Archive from './Archive'

export const metadata = { title: 'F1 Archive | The Pit Wall' }

export default async function ArchivePage() {
  const years = await getArchiveIndex()
  return (
    <Suspense fallback={<main className="p-6"><h1>F1 Archive</h1></main>}>
      <Archive years={years} />
    </Suspense>
  )
}
