/**
 * 成本核算与公开报价。
 * 配件成本 = Σ(采购单价 × 数量)
 * 单盒成本 = 残片成本 + 配件成本 + 包装成本 + 其他固定费用
 * 建议售价 = ceil(单盒成本 / (1 - 目标毛利率) × 100) / 100
 */

export function roundMoney(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function suggestPrice(boxCost, targetMargin) {
  const cost = Number(boxCost)
  const margin = Number(targetMargin)
  if (!Number.isFinite(cost) || cost < 0) return 0
  if (!Number.isFinite(margin) || margin < 0 || margin >= 1) {
    throw new Error('目标毛利率须大于等于 0 且小于 1')
  }
  if (cost === 0) return 0
  const raw = cost / (1 - margin)
  return Math.ceil(raw * 100 - 1e-8) / 100
}

export function marginRate(price, cost) {
  const p = Number(price)
  if (!Number.isFinite(p) || p <= 0) return 0
  return (p - Number(cost)) / p
}

export function marginPercent(price, cost) {
  return Math.round(marginRate(price, cost) * 10000) / 100
}

export function defaultQuantities(materials = []) {
  const quantities = {}
  for (const item of materials) quantities[item.accessoryId] = Number(item.defaultQty) || 0
  return quantities
}

export function sumAccessoryCost(materials, priceMap, quantities) {
  let sum = 0
  for (const item of materials || []) {
    const qty = Number(quantities?.[item.accessoryId] ?? 0)
    const price = Number(priceMap?.[item.accessoryId] ?? 0)
    sum += price * qty
  }
  return roundMoney(sum)
}

export function boxCost({ scrapCost = 0, accessoryCost = 0, packagingCost = 0, otherFixedCost = 0 }) {
  return roundMoney(Number(scrapCost) + Number(accessoryCost) + Number(packagingCost) + Number(otherFixedCost))
}

export function quoteKey(comboId, materials, quantities) {
  const variable = (materials || []).filter((item) => Number(item.minQty) !== Number(item.maxQty))
  if (!variable.length) return `${comboId}|none`
  const parts = variable.map((item) => `${item.accessoryId}:${Number(quantities[item.accessoryId] ?? item.defaultQty)}`)
  return `${comboId}|${parts.join(',')}`
}

function quantityVariants(materials) {
  const variable = materials.filter((item) => Number(item.minQty) !== Number(item.maxQty))
  const fixed = materials.filter((item) => Number(item.minQty) === Number(item.maxQty))
  let sets = [{}]
  for (const item of variable) {
    const next = []
    const min = Number(item.minQty)
    const max = Number(item.maxQty)
    for (const base of sets) {
      for (let qty = min; qty <= max; qty += 1) next.push({ ...base, [item.accessoryId]: qty })
    }
    sets = next
  }
  return sets.map((extra) => {
    const quantities = { ...extra }
    for (const item of fixed) quantities[item.accessoryId] = Number(item.defaultQty) || 0
    for (const item of variable) {
      if (quantities[item.accessoryId] == null) quantities[item.accessoryId] = Number(item.defaultQty) || 0
    }
    return quantities
  })
}

function priceMapOf(accessories) {
  const map = {}
  for (const item of accessories || []) map[item.id] = Number(item.purchasePrice) || 0
  return map
}

export function assessCombo(combo, accessories, skuId = '') {
  const materials = combo.materials || []
  const prices = priceMapOf(accessories)
  const defaults = defaultQuantities(materials)
  const baseAccessory = sumAccessoryCost(materials, prices, defaults)
  const baseBox = boxCost({
    scrapCost: combo.scrapCost,
    accessoryCost: baseAccessory,
    packagingCost: combo.packagingCost,
    otherFixedCost: combo.otherFixedCost
  })
  const suggested = suggestPrice(baseBox, combo.targetMargin)
  const mode = combo.pricingMode === 'fixed' ? 'fixed' : 'auto'
  const fixedPrice = roundMoney(combo.fixedPrice ?? suggested)
  const fixedMargin = marginRate(fixedPrice, baseBox)
  const paused =
    mode === 'fixed' &&
    (fixedPrice + 0.001 < suggested || fixedMargin + 1e-9 < Number(combo.targetMargin))
  const warning = paused ? '固定售价低于建议价或毛利不足，已暂停公开报价' : ''

  const quotes = quantityVariants(materials).map((quantities, index) => {
    const accessory = sumAccessoryCost(materials, prices, quantities)
    const cost = boxCost({
      scrapCost: combo.scrapCost,
      accessoryCost: accessory,
      packagingCost: combo.packagingCost,
      otherFixedCost: combo.otherFixedCost
    })
    const autoPrice = suggestPrice(cost, combo.targetMargin)
    let price = autoPrice
    if (mode === 'fixed') {
      const delta = roundMoney(autoPrice - suggested)
      price = roundMoney(fixedPrice + delta)
    }
    return {
      id: `${combo.id}-Q${String(index + 1).padStart(2, '0')}`,
      key: quoteKey(combo.id, materials, quantities),
      comboId: combo.id,
      skuId,
      templateId: combo.templateId,
      grade: combo.grade,
      quantities,
      price,
      currency: 'CNY',
      enabled: combo.enabled !== false && !paused
    }
  })

  return {
    accessoryCost: baseAccessory,
    boxCost: baseBox,
    suggestedPrice: suggested,
    margin: marginPercent(mode === 'fixed' ? fixedPrice : suggested, baseBox),
    warning,
    paused,
    quotes
  }
}

export function repriceProduct(product) {
  const skuOf = {}
  for (const sku of product.skus || []) {
    for (const comboId of sku.comboIds || []) skuOf[comboId] = sku.id
  }
  const quotes = []
  for (const combo of product.combos || []) {
    const pricing = assessCombo(combo, product.accessories || [], skuOf[combo.id] || '')
    combo.pricing = pricing
    if (combo.pricingMode !== 'fixed') combo.fixedPrice = pricing.suggestedPrice
    quotes.push(...pricing.quotes)
  }
  product.quotes = quotes
  return product
}

export function lookupQuote(quotes, combo, quantities) {
  const key = quoteKey(combo.id, combo.materials || [], quantities)
  return (quotes || []).find((item) => item.key === key && item.enabled) || null
}
