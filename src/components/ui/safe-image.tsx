'use client'

import Image, { type ImageProps } from 'next/image'
import { useState } from 'react'

const FALLBACK_SRC = '/placeholder-article.svg'

/**
 * next/image that shows a plain Bali Journal placeholder instead of a broken-image
 * icon when the photo cannot load - e.g. 2026-12-25 to 2027-01-12, when
 * Supabase Storage answered 402 for every article photo (free egress quota
 * used up). Same props as next/image.
 */
export default function SafeImage({ src, alt, ...props }: ImageProps) {
    const [failed, setFailed] = useState(false)
    if (failed) return <Image {...props} src={FALLBACK_SRC} alt={alt} unoptimized />
    return <Image {...props} src={src} alt={alt} onError={() => setFailed(true)} />
}
