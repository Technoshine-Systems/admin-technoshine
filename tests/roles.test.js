import assert from 'node:assert/strict'
import test from 'node:test'
import { getRole, userRoleOptions, workspacePath } from '../src/services/roles.js'

test('new accounts default to Editor and cannot be assigned Super Admin', () => {
  assert.deepEqual(userRoleOptions.map(({ value }) => value), [
    'editor', 'admin', 'product_manager', 'product_encoder', 'viewer',
  ])
})

const allowed = {
  superadmin: ['isAdmin', 'canAdd', 'canEdit', 'canDelete'],
  admin: ['isAdmin', 'canAdd', 'canEdit', 'canDelete'],
  editor: ['canAdd', 'canEdit', 'canDelete'],
  product_manager: ['canAdd', 'canEdit'],
  product_encoder: ['canAdd'],
  viewer: [],
}

for (const [name, permissions] of Object.entries(allowed)) {
  test(`${name} has the expected dashboard and content permissions`, () => {
    const role = getRole(name)
    assert.equal(role.value, name)
    assert.deepEqual(['isAdmin', 'canAdd', 'canEdit', 'canDelete'].filter((key) => role[key]), permissions)
  })
}

test('unknown and missing roles do not fall back to Editor', () => {
  assert.equal(getRole('unknown'), undefined)
  assert.equal(getRole(null), undefined)
})

test('only the Product Manager is routed to the products workspace', () => {
  for (const role of Object.keys(allowed)) {
    const productsOnly = role === 'product_manager'
    assert.equal(Boolean(getRole(role).productsOnly), productsOnly)
    assert.equal(workspacePath(role), productsOnly ? '/administrator/products' : '/administrator/dashboard')
  }
})

test('Super Admin can view products and only Product Manager can change them', () => {
  assert.equal(getRole('superadmin').productAccess, 'view')
  assert.equal(getRole('product_manager').productAccess, 'manage')
  for (const role of ['admin', 'editor', 'product_encoder', 'viewer']) {
    assert.equal(getRole(role).productAccess, undefined)
  }
})
