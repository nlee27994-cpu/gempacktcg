// Turns a photo into a card-shaped (5:7) JPEG data URL, small enough to upload
export function fileToScan(file, height = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const src = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(src)
      const w = Math.round((height * 5) / 7)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = height
      const ratio = w / height
      let sw = img.width
      let sh = img.height
      if (sw / sh > ratio) sw = sh * ratio
      else sh = sw / ratio
      canvas.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, height)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(src)
      reject(new Error('That file is not an image we can read.'))
    }
    img.src = src
  })
}
