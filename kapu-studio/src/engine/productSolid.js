import * as THREE from 'three'

function readChannel(image, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)
  return context.getImageData(0, 0, width, height).data
}

export function productSolid(alphaImage, depthImage, thickness, lite) {
  const density = (lite ? 184 : 320) / Math.max(alphaImage.width, alphaImage.height)
  const columns = Math.round(alphaImage.width * density)
  const rows = Math.round(alphaImage.height * density)
  const alpha = readChannel(alphaImage, columns, rows)
  const depth = readChannel(depthImage, columns, rows)
  const unit = 1 / Math.max(columns, rows)
  const metal = thickness < .15
  const positions = []
  const coordinates = []
  const front = []
  const reverse = []
  const edges = []
  const indices = new Int32Array((columns + 1) * (rows + 1)).fill(-1)

  function inside(column, row) {
    return column >= 0 && row >= 0 && column < columns && row < rows && alpha[4 * (row * columns + column)] > 91
  }

  function vertex(column, row) {
    const key = row * (columns + 1) + column
    if (indices[key] >= 0) return indices[key]
    let total = 0
    let height = 0
    let horizontal = 0
    let vertical = 0
    for (let sampleRow = row - 1; sampleRow <= row; sampleRow++) {
      for (let sampleColumn = column - 1; sampleColumn <= column; sampleColumn++) {
        if (!inside(sampleColumn, sampleRow)) continue
        horizontal += sampleColumn + .5
        vertical += sampleRow + .5
        height += depth[4 * (sampleRow * columns + sampleColumn)] / 255
        total++
      }
    }
    const centerX = horizontal / total
    const centerY = vertical / total
    const border = total < 4
    const offsetX = (column * .45 + centerX * .55 - columns / 2) * unit
    const offsetY = (rows / 2 - row * .45 - centerY * .55) * unit
    const roundness = border ? .1 : 1
    const profile = metal ? .32 + .68 * height / total : .055 + .945 * height / total
    const radius = thickness * .5 * profile * (metal ? 1 : roundness)
    const index = positions.length / 3
    indices[key] = index
    positions.push(offsetX, offsetY, radius, offsetX, offsetY, -radius)
    const textureX = centerX / columns
    const textureY = 1 - centerY / rows
    coordinates.push(textureX, textureY, textureX, textureY)
    return index
  }

  function join(start, end) {
    edges.push(start, start + 1, end, end, start + 1, end + 1)
  }

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (!inside(column, row)) continue
      const topLeft = vertex(column, row)
      const bottomLeft = vertex(column, row + 1)
      const bottomRight = vertex(column + 1, row + 1)
      const topRight = vertex(column + 1, row)
      front.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight)
      reverse.push(topLeft + 1, topRight + 1, bottomLeft + 1, topRight + 1, bottomRight + 1, bottomLeft + 1)
      if (!inside(column - 1, row)) join(topLeft, bottomLeft)
      if (!inside(column + 1, row)) join(bottomRight, topRight)
      if (!inside(column, row - 1)) join(topRight, topLeft)
      if (!inside(column, row + 1)) join(bottomLeft, bottomRight)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coordinates, 2))
  geometry.setIndex(front.concat(reverse, edges))
  geometry.addGroup(0, front.length, 0)
  geometry.addGroup(front.length, reverse.length, 1)
  geometry.addGroup(front.length + reverse.length, edges.length, 2)
  geometry.center()
  geometry.computeVertexNormals()
  return geometry
}
