// «Deshacer» after adding: which rows are the ones just added, so that nothing else is ever removed.

/**
 * Rows that were not there before saving and say exactly what was saved.
 * `clave` tells apart the rows that one save creates (one per apartment when closing days):
 * at most one of each, so an identical row added by someone else at the same time stays.
 */
export const recienPuestas = (antes, despues, esIgual, clave = () => '') => {
    const ya = new Set(antes.map((x) => x.id));
    const porClave = new Map();
    despues.forEach((x) => {
        if (!ya.has(x.id) && esIgual(x) && !porClave.has(clave(x))) porClave.set(clave(x), x);
    });
    return [...porClave.values()];
};
