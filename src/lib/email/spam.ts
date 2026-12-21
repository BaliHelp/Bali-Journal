// Spam heuristics shared by the contact form and inbound email.
//
// The bot that has been hitting the contact form since 2026-09-04 sends one
// "word" of 16-24 random letters with mixed case and no spaces as both the
// subject and the message (e.g. "ZYVussoBfzdxGHKMTXnZ"). Real messages, in any
// language, have spaces between words or are short. Flagged messages are kept
// with status SPAM (visible in the Spam folder), never deleted automatically.

/** One long run of letters with no spaces and erratic capitalisation. */
export function looksLikeRandomString(value: string | null | undefined): boolean {
    const text = (value || '').trim()
    if (text.length < 12 || /\s/.test(text) || !/^[A-Za-z]+$/.test(text)) return false
    // Count lower->upper switches inside the word: "PHsrsTVGwZMcfIaCDQKQCLy"
    // has many, a real long word ("Pemberitahuan") has none.
    const switches = (text.slice(1).match(/[a-z][A-Z]/g) || []).length
    if (switches < 2) return false
    // CamelCase names ("TikTokForBusiness", "McDonaldsBali") also switch
    // case, but read as words. Random strings show capitals in a row after
    // the first letter ("GHKMTXnZ") or 5+ consonants in a row ("Dmwvkr").
    const capitalsInRow = /[A-Z]{2,}/.test(text.slice(1))
    const consonantsInRow = /[bcdfghjklmnpqrstvwxz]{5,}/i.test(text)
    return capitalsInRow || consonantsInRow
}

export function isGibberishSubmission(fields: { subject?: string | null; message?: string | null }): boolean {
    return looksLikeRandomString(fields.subject) || looksLikeRandomString(fields.message)
}
