import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Card from './components/Card'

export const metadata: Metadata = { title: 'Next example' }
export const revalidate = 60

export function generateMetadata(): Metadata {
  return { title: 'Next example' }
}

export default function Page(): ReactNode {
  return (
    <main>
      <h1>Next example</h1>
      <Card />
    </main>
  )
}
