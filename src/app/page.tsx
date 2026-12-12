import type { Metadata, Viewport } from 'next'
import Showcase from './_orbit/Showcase'
import { SHARE_URL, SITE_DESCRIPTION as DESCRIPTION, SITE_OG_IMAGE, SITE_TITLE } from '@/lib/seo'

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    title: SITE_TITLE,
    description: DESCRIPTION,
    url: SHARE_URL,
    siteName: 'Kingdom Sites',
    locale: 'en_US',
    type: 'website',
    images: [{ ...SITE_OG_IMAGE, url: `${SHARE_URL}${SITE_OG_IMAGE.url}` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: DESCRIPTION,
    images: [`${SHARE_URL}${SITE_OG_IMAGE.url}`],
  },
}

export const viewport: Viewport = {
  themeColor: '#0A0C12',
  viewportFit: 'cover',
}

export default function Home() {
  return <Showcase />
}
