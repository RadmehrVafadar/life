export function el<E extends Element = HTMLElement>(selector: string, root: ParentNode = document) {
  const found = root.querySelector<E>(selector)
  if (!found) throw Error(`Missing interface element ${selector}`)
  return found
}

export function context2D(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Unable to create a canvas. Try reloading the page.')
  return ctx
}

// Chromium may suppress the compatibility click just after a fling.
// End touch gestures on release, keeping native mouse and keyboard activation.
export function onTap(button: HTMLButtonElement, action: () => void) {
  let press: PointerEvent | undefined
  let release = -Infinity
  button.onpointerdown = (e) => {
    if (e.pointerType === 'touch') press = e
  }
  button.onpointercancel = () => {
    press = undefined
  }
  button.onpointerup = (e) => {
    if (e.pointerId !== press?.pointerId) return
    const start = press
    press = undefined
    release = e.timeStamp
    if (Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) > 12) return
    if (button.contains(document.elementFromPoint(e.clientX, e.clientY))) action()
  }
  button.onclick = (e) => {
    if (e.detail !== 0 && e.timeStamp - release < 600 && e.pointerType !== 'mouse') return
    action()
  }
}
