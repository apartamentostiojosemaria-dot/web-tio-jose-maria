import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recienPuestas } from './deshacer.js';

const fila = (id, apartment_id, reason = 'Obras') => ({ id, apartment_id, reason });

test('solo lo nuevo y que dice lo mismo que se guardó', () => {
    const antes = [fila('a', 1)];
    const despues = [fila('a', 1), fila('b', 1), fila('c', 2), fila('d', 1, 'Otra cosa')];
    const mias = recienPuestas(antes, despues, (x) => x.reason === 'Obras', (x) => x.apartment_id);
    assert.deepEqual(mias.map((x) => x.id), ['b', 'c']);
});

test('si alguien puso a la vez uno idéntico, se quita solo uno', () => {
    const mias = recienPuestas([], [fila('b', 1), fila('c', 1)], () => true, (x) => x.apartment_id);
    assert.equal(mias.length, 1);
});

test('si no se creó nada nuevo, no hay nada que deshacer', () => {
    assert.deepEqual(recienPuestas([fila('a', 1)], [fila('a', 1)], () => true), []);
});
