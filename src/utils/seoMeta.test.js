import { test } from 'node:test';
import assert from 'node:assert/strict';
import { truncateForMeta } from './seoMeta.js';

test('devuelve cadena vacía para valores falsy o max <= 0', () => {
    assert.equal(truncateForMeta(''), '');
    assert.equal(truncateForMeta(null), '');
    assert.equal(truncateForMeta(undefined), '');
    assert.equal(truncateForMeta('texto', 0), '');
});

test('no toca textos que ya caben en max y normaliza espacios', () => {
    assert.equal(truncateForMeta('  Hola   mundo  '), 'Hola mundo');
    assert.equal(truncateForMeta('a'.repeat(155)), 'a'.repeat(155));
});

test('corta en el último espacio y añade la elipsis con max por defecto', () => {
    const text = 'word '.repeat(40);
    const result = truncateForMeta(text);
    assert.equal(result, 'word '.repeat(30) + 'word' + '…');
    assert.equal(result.length, 155);
});

test('nunca supera max contando la elipsis cuando no hay espacio útil', () => {
    const text = 'a'.repeat(90) + ' ' + 'b'.repeat(100);
    const result = truncateForMeta(text);
    assert.equal(result, 'a'.repeat(90) + ' ' + 'b'.repeat(63) + '…');
    assert.equal(result.length, 155);
});

test('el resultado nunca supera max para distintos valores de max', () => {
    const text = 'lorem ipsum dolor sit amet '.repeat(20);
    for (const max of [1, 2, 5, 10, 20, 50, 100, 155, 160, 300]) {
        const result = truncateForMeta(text, max);
        assert.ok(result.length <= max, `max=${max}: longitud ${result.length}`);
    }
    const longWord = 'x'.repeat(500);
    for (const max of [1, 2, 5, 10, 50, 155]) {
        const result = truncateForMeta(longWord, max);
        assert.ok(result.length <= max, `palabra larga, max=${max}: longitud ${result.length}`);
    }
});

test('el umbral de corte en un espacio depende de max', () => {
    // Con max=50 el umbral proporcional es 32: el espacio del índice 40 se aprovecha.
    const text = 'a'.repeat(40) + ' ' + 'b'.repeat(30);
    assert.equal(truncateForMeta(text, 50), 'a'.repeat(40) + '…');
});

test('elimina la puntuación final antes de la elipsis', () => {
    const text = 'a'.repeat(15) + ', ' + 'b'.repeat(20);
    assert.equal(truncateForMeta(text, 20), 'a'.repeat(15) + '…');
});
