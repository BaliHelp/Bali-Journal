'use client'

import { useEffect, useRef, type Ref } from 'react'

// Client half of src/lib/auth/form-guard.ts: a hidden honeypot field and the
// time the form was opened. Both are invisible to real visitors.

/** Ref holding when the form was first shown (ms since epoch); 0 until mounted. */
export function useFormOpenedAt() {
    const openedAt = useRef(0)
    useEffect(() => {
        openedAt.current = Date.now()
    }, [])
    return openedAt
}

/** Hidden from people (off-screen, skipped by Tab and screen readers); form-filling bots fill it in. */
export function HoneypotField({ ref }: { ref?: Ref<HTMLInputElement> }) {
    return (
        <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
            <label htmlFor="website">Website</label>
            <input ref={ref} id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
    )
}
