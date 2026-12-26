// Pure helpers: how the pending nights are cut into windows and blocks. No browser, no network.
export const sumar = (iso, dias) => {
    const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
};

/** Windows of `dias` days that cover every night. */
export const ventanas = (noches, dias) => {
    const orden = [...new Set(noches)].sort();
    const v = [];
    for (const n of orden) if (!v.length || n > sumar(v[v.length - 1], dias - 1)) v.push(n);
    return v;
};

/** Consecutive nights of the same apartment and code → one block each. */
export const tramos = (lista) => {
    const orden = [...lista].sort((a, b) => a.apto.localeCompare(b.apto) || a.clave.localeCompare(b.clave) || a.noche.localeCompare(b.noche));
    const t = [];
    for (const x of orden) {
        const u = t[t.length - 1];
        if (u && u.apto === x.apto && u.clave === x.clave && sumar(u.noches[u.noches.length - 1], 1) === x.noche) u.noches.push(x.noche);
        else t.push({ apto: x.apto, clave: x.clave, noches: [x.noche] });
    }
    return t;
};
