import { assessCombo, marginPercent, suggestPrice } from '../src/engine/costEngine.js'
import { toPublicSnapshot } from '../src/engine/platformRepository.js'
import { buildSeedDb } from '../src/data/platformSeed.js'

const accessories = [
  { id: 'CHK-ACC-01', purchasePrice: 3.2 },
  { id: 'CHK-ACC-02', purchasePrice: 1.2 },
  { id: 'CHK-ACC-03', purchasePrice: 1.1 },
  { id: 'CHK-ACC-04', purchasePrice: 4.5 },
  { id: 'CHK-ACC-05', purchasePrice: 5.8 },
  { id: 'CHK-ACC-06', purchasePrice: 2.4 },
  { id: 'CHK-ACC-07', purchasePrice: 1.6 },
  { id: 'CHK-ACC-08', purchasePrice: 0.9 }
]

function combo(partial) {
  return {
    enabled: true,
    packagingCost: 2,
    otherFixedCost: 0,
    targetMargin: 0.4,
    pricingMode: 'auto',
    fixedPrice: 0,
    ...partial
  }
}

const cases = [
  combo({
    id: 'CHK-BOM-01',
    templateId: 'CHK-TPL-01',
    grade: 'A',
    scrapCost: 8,
    materials: [
      { accessoryId: 'CHK-ACC-01', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-02', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-03', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-08', required: false, minQty: 0, maxQty: 2, defaultQty: 0 }
    ],
    expect: [
      { qty: 0, cost: 15.5, price: 25.84, margin: 40.02 },
      { qty: 1, cost: 16.4, price: 27.34, margin: 40.01 },
      { qty: 2, cost: 17.3, price: 28.84, margin: 40.01 }
    ]
  }),
  combo({
    id: 'CHK-BOM-02',
    scrapCost: 8,
    materials: [
      { accessoryId: 'CHK-ACC-04', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-03', required: true, minQty: 1, maxQty: 1, defaultQty: 1 }
    ],
    expect: [{ cost: 15.6, price: 26, margin: 40 }]
  }),
  combo({
    id: 'CHK-BOM-03',
    scrapCost: 5,
    materials: [
      { accessoryId: 'CHK-ACC-04', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-03', required: true, minQty: 1, maxQty: 1, defaultQty: 1 }
    ],
    expect: [{ cost: 12.6, price: 21, margin: 40 }]
  }),
  combo({
    id: 'CHK-BOM-04',
    scrapCost: 5,
    materials: [
      { accessoryId: 'CHK-ACC-05', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-03', required: true, minQty: 1, maxQty: 1, defaultQty: 1 }
    ],
    expect: [{ cost: 13.9, price: 23.17, margin: 40.01 }]
  }),
  combo({
    id: 'CHK-BOM-05',
    scrapCost: 3,
    materials: [
      { accessoryId: 'CHK-ACC-06', required: true, minQty: 1, maxQty: 1, defaultQty: 1 },
      { accessoryId: 'CHK-ACC-07', required: true, minQty: 1, maxQty: 1, defaultQty: 1 }
    ],
    expect: [{ cost: 9, price: 15, margin: 40 }]
  })
]

let failed = 0
for (const item of cases) {
  const result = assessCombo(item, accessories, 'SKU')
  item.expect.forEach((expected, index) => {
    const quote = result.quotes[index]
    const cost =
      index === 0
        ? result.boxCost
        : Math.round((result.boxCost + 0.9 * expected.qty) * 100) / 100
    const price = quote.price
    const margin = marginPercent(price, expected.cost)
    const ok = cost === expected.cost && price === expected.price && margin === expected.margin
    if (!ok) {
      failed += 1
      console.error('FAIL', item.id, expected, { cost, price, margin, quote })
    } else {
      console.log('OK', item.id, expected.price)
    }
  })
}

const changed = accessories.map((item) =>
  item.id === 'CHK-ACC-02' ? { ...item, purchasePrice: 1.5 } : item
)
const repriced = assessCombo(cases[0], changed, 'SKU')
if (repriced.boxCost !== 15.8 || repriced.suggestedPrice !== 26.34 || marginPercent(26.34, 15.8) !== 40.02) {
  failed += 1
  console.error('FAIL price change', repriced.boxCost, repriced.suggestedPrice)
} else {
  console.log('OK price change 26.34')
}

const fixed = assessCombo(
  { ...cases[1], pricingMode: 'fixed', fixedPrice: 20 },
  accessories,
  'SKU'
)
if (fixed.paused !== true || fixed.quotes.some((quote) => quote.enabled) || fixed.quotes[0].price !== 20) {
  failed += 1
  console.error('FAIL fixed pause', fixed)
} else {
  console.log('OK fixed price held and paused')
}

if (suggestPrice(15.5, 0.4) !== 25.84) {
  failed += 1
  console.error('FAIL suggest')
}

const db = buildSeedDb()
const { repriceProduct } = await import('../src/engine/costEngine.js')
repriceProduct(db.product)
const snap = toPublicSnapshot(db)
const blob = JSON.stringify(snap)
const leaked = [
  'purchasePrice',
  'supplier',
  'purchaseSource',
  'scrapCost',
  'packagingCost',
  'packageCost',
  'otherFixedCost',
  'targetMargin',
  'internalDefectNote',
  'costScope',
  'purchaseDate',
  'pricing'
].filter((key) => blob.includes(`"${key}"`))
const leakedCopy = ['恩施西兰工坊物料', '左缘有一处短纬', '毛利率', '采购单价'].filter((text) => blob.includes(text))
if (leaked.length || leakedCopy.length) {
  failed += 1
  console.error('FAIL leaked', leaked, leakedCopy)
} else {
  console.log('OK public snapshot clean')
}

for (const [key, price] of Object.entries({
  'BOM-011|ACC-012:0': 46.84,
  'BOM-011|ACC-012:1': 58.17,
  'BOM-013|ACC-013:0': 41.84,
  'BOM-013|ACC-013:1': 48.84,
  'BOM-015|none': 34.34,
  'BOM-016|none': 43.5
})) {
  const actual = snap.product.quotes.find(item => item.key === key)
  if (actual?.price !== price) {
    failed += 1
    console.error('FAIL seed quote', key, actual?.price)
  } else console.log('OK seed quote', key, price)
}

if (failed) {
  console.error(`${failed} failed`)
  process.exit(1)
}
console.log('cost checks passed')
