// The preview supports only local press events. Reject capabilities we cannot enforce yet.
export function validateManifest(m) {
  function fields(value, keys) {
    return value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k))
  }
  function label(s) {
    return typeof s === 'string' && s.trim() && s.length <= 80 && !/[\x00-\x1f\x7f<>]/.test(s)
  }
  if (!fields(m, ['schemaVersion', 'id', 'name', 'version', 'entry', 'permissions', 'actions']) ||
      m.schemaVersion !== 2 || !label(m.name)) throw new Error('Invalid v2 manifest fields or name')
  if (typeof m.id !== 'string' || m.id.length > 128 ||
      !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*){2,}$/.test(m.id))
    throw new Error('Invalid plugin ID. Use a lowercase ID such as com.example.counter')
  if (typeof m.version !== 'string' || !/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(m.version))
    throw new Error('Invalid version. Use major.minor.patch')
  if (m.entry !== 'index.js') throw new Error('Entry must be index.js')
  if (!Array.isArray(m.permissions) || m.permissions.length) throw new Error('Unsupported permissions')
  if (!Array.isArray(m.actions) || !m.actions.length || m.actions.length > 100)
    throw new Error('Expected 1–100 actions')
  const ids = new Set()
  for (const a of m.actions) {
    if (!fields(a, ['id', 'name']) || !label(a.name) || typeof a.id !== 'string' ||
        !/^[a-z][a-z0-9_-]{0,63}$/.test(a.id) || ids.has(a.id))
      throw new Error('Invalid or duplicate action ID or name')
    ids.add(a.id)
  }
}
