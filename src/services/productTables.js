import { productRequests } from './api.js'

const text = (key, label, maxLength, required = true) => ({ key, label, maxLength, required })
const json = (key, label, required = true) => ({ key, label, type: 'textarea', json: true, required })
const code = text('product_code', 'Product code', 32)
const category = text('category_slug', 'Category slug', 64)
const order = { key: 'sort_order', label: 'Sort order', type: 'number', min: 0, max: 65535, required: true }
const manufactured = { key: 'manufactured_on', label: 'Manufactured on', type: 'date' }
const expires = { key: 'expires_on', label: 'Expires on', type: 'date' }
const price = { key: 'price', label: 'Price', type: 'number', step: '0.01', min: 0, defaultValue: '' }
const currency = { ...text('currency', 'Currency', 3), defaultValue: 'PHP' }
const variant = text('variant_slug', 'Variant slug', 150)

const tables = [
  {
    key: 'product-catalog', title: 'Product Catalog', icon: '▦', primaryField: 'variant_slug',
    description: 'Read-only catalog of product sizes and prices. Edit the underlying tables to update it.',
    readOnly: true,
    fields: [
      code, text('product_name', 'Product'), text('size_label', 'Size'), text('category_name', 'Category'),
      price, currency, variant, manufactured, expires, text('website', 'Website'), text('product_url', 'Product URL'),
      text('photo_url', 'Photo URL'), text('label_url', 'Label URL'),
    ],
  },
  {
    key: 'product-categories', title: 'Product Categories', singular: 'Category', icon: '≡',
    description: 'Category names, scene filenames and display order.',
    fields: [category, text('category_name', 'Category name', 150), text('scene', 'Scene filename without extension', 120), order],
  },
  {
    key: 'product-items', title: 'Product Items', singular: 'Item', icon: '▤',
    description: 'Product details shared by all package sizes. Enter the description, surfaces and features as JSON arrays.',
    fields: [
      code, text('product_name', 'Product name', 180), { ...category, source: 'product-categories' },
      text('product_type', 'Product type', 255), text('tagline', 'Tagline', 500), text('form', 'Form', 160, false),
      text('accent', 'Accent color (#RRGGBB)', 7), text('photo', 'Photo filename without extension', 120, false),
      json('description', 'Description'), json('surfaces', 'Surfaces'), json('features', 'Features'),
    ],
  },
  {
    key: 'product-guides', title: 'Product Guides', singular: 'Guide', icon: '☷',
    description: 'Use a JSON object for instructions and JSON arrays for specifications and first aid.',
    fields: [
      { ...code, source: 'product-items' }, json('instructions', 'Instructions'), json('specifications', 'Specifications', false),
      { key: 'caution', label: 'Caution', type: 'textarea', required: true }, json('first_aid', 'First aid'),
      { key: 'storage', label: 'Storage', type: 'textarea', required: true },
    ],
  },
  {
    key: 'product-variants', title: 'Product Variants', singular: 'Variant', icon: '▧',
    description: 'Package sizes and label dates. Existing slugs stay fixed for printed QR links.',
    fields: [
      text('slug', 'Variant slug', 150), { ...code, source: 'product-items' },
      text('size_label', 'Size', 64), manufactured, expires, order,
    ],
  },
  {
    key: 'product-price', title: 'Product Prices', singular: 'Price', icon: '₱',
    description: 'One price per variant. Leave the price blank if it is unknown.',
    fields: [{ ...variant, source: 'product-variants' }, price, currency],
  },
]

export const productNavigation = tables.map(({ key, title, icon }) => ({ key, label: title, icon }))

export const productTables = Object.fromEntries(tables.map((table) => {
  const primaryField = table.primaryField ?? table.fields[0].key
  return [table.key, {
    ...table,
    ...productRequests(table.key),
    primaryField,
    id: (row) => row[primaryField],
    columns: table.fields.map(({ key, label }) => ({ label, value: (row) => row[key] })),
  }]
}))
