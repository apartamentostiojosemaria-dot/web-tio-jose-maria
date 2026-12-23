import React from 'react';

// Olive branch drawn from data: leaves along a curve plus olives whose colour follows the season.
// `fruto`: 'yema' (buds, spring) | 'verde' (summer) | 'envero' (turning, early autumn) | 'negra' (harvest).
const FRUTOS = {
    yema: { fill: '#EFE9C9', r: 3.2 },
    verde: { fill: '#8FA548', r: 8 },
    envero: { fill: '#7B5A6B', r: 9.5 },
    negra: { fill: '#2E2A35', r: 10.5 },
};

// Cubic curve of the stem, top right to bottom left.
const P = [[232, 6], [150, 120], [190, 300], [70, 500]];
const punto = (t) => [0, 1].map((k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
const angulo = (t) => {
    const [x1, y1] = punto(Math.max(0, t - 0.01));
    const [x2, y2] = punto(Math.min(1, t + 0.01));
    return (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
};

const HOJAS = Array.from({ length: 13 }, (_, i) => {
    const t = 0.06 + i * 0.073;
    const [x, y] = punto(t);
    const largo = 78 - Math.abs(i - 6) * 4 + (i % 3) * 6;
    return [-1, 1].map((lado) => ({
        id: `${i}${lado}`, x, y, largo: largo * (lado === 1 ? 1 : 0.9),
        giro: angulo(t) + lado * (38 + ((i * 7) % 5) * 4), clara: (i + (lado === 1 ? 0 : 1)) % 3 === 0,
    }));
}).flat();

const OLIVAS = [0.16, 0.27, 0.36, 0.47, 0.58, 0.68, 0.8].map((t, i) => {
    const [x, y] = punto(t);
    const lado = i % 2 ? 1 : -1;
    return { id: i, x, y, ox: x + lado * (17 + (i % 3) * 4), oy: y + 20 + (i % 2) * 6 };
});

const RamaOlivo = ({ fruto = 'verde', className = '', style }) => {
    const f = FRUTOS[fruto] || FRUTOS.verde;
    return (
        <svg aria-hidden="true" viewBox="0 0 300 540" className={className} style={style} fill="none">
            <path d={`M${P[0]} C${P[1]} ${P[2]} ${P[3]}`} stroke="#7A6A4A" strokeWidth="3" strokeLinecap="round" />
            {HOJAS.map((h) => (
                <g key={h.id} transform={`translate(${h.x} ${h.y}) rotate(${h.giro})`}>
                    <path d={`M0 0 C${h.largo * 0.3} ${-h.largo * 0.13} ${h.largo * 0.72} ${-h.largo * 0.12} ${h.largo} 0 C${h.largo * 0.72} ${h.largo * 0.1} ${h.largo * 0.3} ${h.largo * 0.11} 0 0Z`}
                        fill={h.clara ? '#A9B48C' : '#6B7F42'} />
                    <path d={`M4 0 L${h.largo * 0.9} 0`} stroke={h.clara ? '#8C9970' : '#8FA069'} strokeWidth="0.9" />
                </g>
            ))}
            {OLIVAS.map((o) => (
                <g key={o.id}>
                    <path d={`M${o.x} ${o.y} Q${o.ox} ${o.y + 4} ${o.ox} ${o.oy - 6}`} stroke="#7A6A4A" strokeWidth="1.4" />
                    <ellipse className="pp-oliva" cx={o.ox} cy={o.oy} rx="8" ry="10.5" fill={f.fill}
                        style={{ transform: `scale(${f.r / 10})`, transformOrigin: `${o.ox}px ${o.oy - 9}px` }} />
                </g>
            ))}
        </svg>
    );
};

export default RamaOlivo;
