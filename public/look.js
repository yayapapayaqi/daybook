// Applies the saved theme before the first paint.
try {
  const look = JSON.parse(localStorage.getItem('look'))
  document.documentElement.dataset.theme = look.theme
  document.documentElement.style.cssText = look.css
} catch {}
