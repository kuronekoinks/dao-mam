// Sprite data and ImageData share the platform's native byte order.
function rgba(hex: string): number {
  const bytes = new Uint8Array([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255))
  return new Uint32Array(bytes.buffer)[0]
}
const ramp = (...hex: string[]) => hex.map(rgba)
export const sun = ramp('#8FB344', '#739836', '#55782A', '#3A5421')
export const deep = ramp('#638630', '#4B6B26', '#364F1E', '#273A17')
export const olive = ramp('#A6B84D', '#8D9F3E', '#6D7D30')
export const dirt = ramp('#C49A6C', '#A87E51', '#8C633B', '#6B4A2B')
export const sand = ramp('#ECD29A', '#DFBF81', '#CCA566', '#B0874E', '#936D3C')
export const sea = ramp('#1A4F6B', '#266D8A', '#3B9AA6', '#6EC4BE', '#E8F6F8', '#B8E3E8')
export const palette = [...sun, ...deep, ...olive, ...dirt, ...sand, ...sea]
export function alpha(color: number, opacity: number) {
  const rgba = new Uint32Array([color])
  new Uint8Array(rgba.buffer)[3] = Math.round(opacity * 255)
  return rgba[0]
}
