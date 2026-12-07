// A URL carried as a query value (`?book=<url>`, `?catalog=<url>`) reads as
// typed where it can: `:` `/` `?` `=` `@` `,` `;` `$` stay as they are, since
// none of them ends or changes the value. Only what would — `&` and `#` end
// it, `+` reads as a space, `%` starts an escape — is escaped, along with
// spaces and anything else not allowed in an address. URLSearchParams reads
// both this and the fully escaped form back to the same string.
const READABLE = /%(?:24|2C|2F|3A|3B|3D|3F|40)/g

export function queryValue(value: string): string {
  return encodeURIComponent(value).replace(READABLE, decodeURIComponent)
}
