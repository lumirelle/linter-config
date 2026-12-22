import type { ReactNode } from 'react'
import Link from 'next/link'

export default function Page(): ReactNode {
  return (
    <main>
      <h1>Next example</h1>
      <Link href="/about">About</Link>
    </main>
  )
}
