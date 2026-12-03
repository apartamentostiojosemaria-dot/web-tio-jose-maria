// Shared meta-description helper: single place so every page truncates the
// same way (search snippets cut around ~155-160 chars).
export function truncateForMeta(text, max = 155) {
    if (!text) return '';
    if (max <= 0) return '';
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= max) return clean;
    const ellipsis = '…';
    const limit = max - ellipsis.length;
    const cut = clean.slice(0, max);
    const lastSpace = cut.lastIndexOf(' ');
    // Umbral proporcional a max: con el max por defecto (155) equivale al 100 histórico.
    const spaceThreshold = Math.floor(max * 0.65);
    let base = (lastSpace > spaceThreshold ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\-]+$/, '');
    if (base.length > limit) base = base.slice(0, limit);
    return base + ellipsis;
}
