// The portrait and the 3D figure use the same stable visual identity.
const outfits = [
  ['#226e72', '#453129', '#e5a16d'],
  ['#df7144', '#653829', '#ffd0a0'],
  ['#397ac4', '#292331', '#aa6242'],
  ['#ca4c62', '#282433', '#f7bf8e'],
  ['#8054ad', '#c46a3c', '#ffce9e'],
  ['#e2a339', '#462929', '#914d32'],
  ['#65945e', '#915629', '#ffc08a'],
  ['#b64d41', '#432c24', '#b97141'],
  ['#3d7494', '#d69853', '#ffc794'],
  ['#b16388', '#432d31', '#d5875c'],
  ['#587343', '#222434', '#e79967'],
  ['#b27438', '#6d3625', '#ffbf81'],
]
export function look(id: string) {
  const n = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 0)
  const style = n % outfits.length
  const [shirt, hair, skin] = outfits[style]
  return { shirt, hair, skin, style }
}
