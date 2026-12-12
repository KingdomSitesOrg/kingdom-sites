'use client'

import { useEffect, useRef } from 'react'
import s from './orbit.module.css'

function generator() {
  let seed = 8701
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function ridges(context: CanvasRenderingContext2D, random: () => number, mobile: boolean) {
  const { width, height } = context.canvas
  const horizon = height * (mobile ? 0.82 : 0.72)
  const depth = height - horizon

  function ridge(left: number, right: number, span: number, roughness: number): number[] {
    if (span < 2) return [left]
    const middle = (left + right) / 2 + (random() - 0.5) * roughness
    return [
      ...ridge(left, middle, span / 2, roughness * 0.58),
      ...ridge(middle, right, span / 2, roughness * 0.58),
    ]
  }

  const layers = [
    ['#b378a4', '#542f7b', 0.44, 0.59, 0.17, -0.07],
    ['#694387', '#261b54', 0.27, 0.65, 0.35, 0.16],
    ['#402964', '#130e31', 0.55, 0.8, 0.61, 0.09],
    ['#201937', '#090817', 0.58, 0.94, 0.75, 0.36],
    ['#0c0a1b', '#080712', 0.81, 0.97, 0.8, 0.59],
  ] as const
  for (const [light, shadow, ...heights] of layers) {
    const line = heights.slice(0, -1).flatMap((y, index) => ridge(y, heights[index + 1], width / 3, 0.43))
    const fill = context.createLinearGradient(0, horizon, 0, height)
    fill.addColorStop(0, light)
    fill.addColorStop(1, shadow)
    context.fillStyle = fill
    context.beginPath()
    context.moveTo(0, height)
    line.forEach((y, i) => context.lineTo((i * width) / (line.length - 1), horizon + y * depth))
    context.lineTo(width, height)
    context.fill()

    context.fillStyle = '#0b052416'
    for (let i = 1; i < line.length - 13; i += 6) {
      if (line[i + 6] < line[i]) continue
      const x = (i * width) / (line.length - 1)
      const y = horizon + line[i] * depth
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + 10, horizon + line[i + 6] * depth)
      context.lineTo(x + depth * random() * 0.35, y + depth * random() * 0.27)
      context.fill()
    }
  }
}

function drawSky(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const random = generator()
  const ratio = Math.min(2, devicePixelRatio)
  const width = (canvas.width = Math.floor(canvas.clientWidth * ratio))
  const height = (canvas.height = Math.floor(canvas.clientHeight * ratio))
  const mobile = canvas.clientWidth < 800
  const count = (width * height) / (ratio * ratio * 950)

  for (let i = 0; i < count; i++) {
    const x = width * random()
    const y = height * random()
    const radius = (0.2 + random() ** 5 * 1.2) * ratio
    context.fillStyle = `rgba(238,227,255,${0.18 + random() * 0.78})`
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
    context.fill()
  }
  ridges(context, random, mobile)

  const grain = document.createElement('canvas')
  grain.width = grain.height = 160
  const texture = grain.getContext('2d')!
  const pixels = texture.createImageData(160, 160)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data.fill(255, i, i + 3)
    pixels.data[i + 3] = random() ** 2 * 16
  }
  texture.putImageData(pixels, 0, 0)
  context.fillStyle = context.createPattern(grain, 'repeat')!
  context.fillRect(0, 0, width, height)
}

export function Sky() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const observer = new ResizeObserver(() => drawSky(element))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={s.sky} aria-hidden="true">
      <div className={s.planet}>
        <div className={s.globe} />
        <div className={s.rings}>
          <i />
          <i />
          <i />
        </div>
        <div className={s.moon} />
        <div className={s.moonlet} />
        <div className={s.flare} />
      </div>
      <canvas ref={canvas} />
      <div className={s.flares}>
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}
