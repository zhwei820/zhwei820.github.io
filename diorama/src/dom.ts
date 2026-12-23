export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = '') {
  const node = document.createElement(tag)
  node.className = className
  node.innerHTML = html
  return node
}
