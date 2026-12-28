const fullContentAccess = { canAdd: true, canEdit: true, canDelete: true }

// Keep Editor first as the API's default for new accounts.
export const userRoleOptions = [
  {
    value: 'editor', label: 'Editor', ...fullContentAccess,
    description: 'Can view, add, edit and delete content.',
  },
  {
    value: 'admin', label: 'Admin', isAdmin: true, ...fullContentAccess,
    description: 'Can view, add, edit and delete content, create accounts, and view activity and visitor data.',
  },
  {
    value: 'product_manager', label: 'Product Manager', productsOnly: true, productAccess: 'manage', canAdd: true, canEdit: true,
    description: 'Can view the product catalog and add or edit product records. No access to the main dashboard.',
  },
  {
    value: 'product_encoder', label: 'Product Encoder', canAdd: true,
    description: 'Can view existing content and add new records.',
  },
  { value: 'viewer', label: 'Viewer', description: 'Can only view content.' },
]

const roles = [
  ...userRoleOptions,
  { value: 'superadmin', label: 'Super Admin', isAdmin: true, productAccess: 'view', ...fullContentAccess },
]

export function getRole(value) {
  const key = String(value ?? '').trim().toLowerCase()
  return roles.find((role) => role.value === key)
}

export function workspacePath(role) {
  return getRole(role)?.productsOnly ? '/administrator/products' : '/administrator/dashboard'
}
