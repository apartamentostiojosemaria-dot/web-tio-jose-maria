import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esDia, masDias, ordenar, tocar, valorDe, lunesDe, mesDe, otroMes, nombreMes, frase } from './dias.js';

const dos = (d1, d2 = d1) => ({ d1, d2 });

test('ordenar y tocar días, hacia delante y hacia atrás', () => {
    assert.deepEqual(ordenar('2027-01-08', '2027-01-04'), dos('2027-01-04', '2027-01-08'));
    assert.deepEqual(tocar(null, '2027-01-04'), dos('2027-01-04'));
    assert.deepEqual(tocar(dos('2027-01-04'), '2027-01-08'), dos('2027-01-04', '2027-01-08'));
    assert.deepEqual(tocar(dos('2027-01-08'), '2026-12-28'), dos('2026-12-28', '2027-01-08'));
    assert.deepEqual(tocar(dos('2027-01-04'), '2027-01-04'), dos('2027-01-04'));
    assert.deepEqual(tocar(dos('2027-01-04', '2027-01-08'), '2027-02-01'), dos('2027-02-01'));
});

test('estancia: el segundo toque solo cierra si es posterior a la entrada', () => {
    assert.deepEqual(tocar(null, '2027-01-07', true), dos('2027-01-07'));
    assert.deepEqual(tocar(dos('2027-01-07'), '2027-01-10', true), dos('2027-01-07', '2027-01-10'));
    assert.deepEqual(tocar(dos('2027-01-07'), '2027-01-05', true), dos('2027-01-05'));
    assert.deepEqual(tocar(dos('2027-01-07'), '2027-01-07', true), dos('2027-01-07'));
    assert.deepEqual(tocar(dos('2027-01-07', '2027-01-10'), '2027-01-12', true), dos('2027-01-12'));
});

test('lo escrito en las casillas, visto en el calendario', () => {
    assert.equal(valorDe('', ''), null);
    assert.equal(valorDe('0002-01-08', '2027-01-09'), null);
    assert.equal(valorDe('2027-01-08', '2027-01-04'), null);
    assert.deepEqual(valorDe('2027-01-04', ''), dos('2027-01-04'));
    assert.deepEqual(valorDe('2027-01-04', '2027-01-08'), dos('2027-01-04', '2027-01-08'));
    assert.deepEqual(valorDe('2027-01-07', '', true), dos('2027-01-07'));
    assert.deepEqual(valorDe('2027-01-07', '2027-01-05', true), dos('2027-01-07'));
    assert.deepEqual(valorDe('2027-01-07', '2027-01-10', true), dos('2027-01-07', '2027-01-10'));
});

test('semanas y meses', () => {
    assert.equal(lunesDe('2027-01-01'), '2026-12-28');
    assert.equal(lunesDe('2027-02-01'), '2027-02-01');
    assert.equal(mesDe('2026-12-28'), '2027-01');
    assert.equal(mesDe('2027-02-01'), '2027-02');
    assert.equal(otroMes('2027-01-31', 1), '2027-02-28');
    assert.equal(otroMes('2027-01-15', -1), '2026-12-15');
    assert.equal(nombreMes('2027-01'), 'Enero 2027');
    // the night the clocks change is still one day
    assert.equal(masDias('2027-03-27', 1), '2027-03-28');
    assert.equal(masDias('2027-03-28', 1), '2027-03-29');
});

test('la frase de los días', () => {
    assert.equal(frase('', '', false, '2027'), 'Arrastra sobre los días, o toca el primero y el último.');
    assert.equal(frase('2027-01-04', '2027-01-08', false, '2027'), 'Del lunes 4 al viernes 8 de enero · 5\u00a0días');
    assert.equal(frase('2027-01-04', '2027-01-04', false, '2027'), 'Lunes 4 de enero · 1\u00a0día');
    assert.equal(frase('2027-06-28', '2027-07-04', false, '2027'), 'Del lunes 28 de junio al domingo 4 de julio · 7\u00a0días');
    assert.equal(frase('2026-12-28', '2027-01-03', false, '2026'), 'Del lunes 28 de diciembre al domingo 3 de enero de 2027 · 7\u00a0días');
    assert.equal(frase('2026-12-28', '2027-01-03', false, '2027'), 'Del lunes 28 de diciembre de 2026 al domingo 3 de enero · 7\u00a0días');
    assert.equal(frase('2027-01-08', '2027-01-04', false, '2027'), 'El último día no puede ser anterior al primero.');
});

test('la frase de una estancia', () => {
    assert.equal(frase('2027-01-07', '2027-01-10', true, '2027'), 'Entra el jueves 7 y se va el domingo 10 de enero · 3\u00a0noches');
    assert.equal(frase('2027-01-31', '2027-02-01', true, '2027'), 'Entra el domingo 31 de enero y se va el lunes 1 de febrero · 1\u00a0noche');
    assert.equal(frase('2027-01-07', '', true, '2027'), 'Entra el jueves 7 de enero. Ahora toca el día que se va.');
    assert.equal(frase('2027-01-07', '2027-01-07', true, '2027'), 'La salida tiene que ser después de la entrada.');
});

test('una fecha a medio escribir no es un día', () => {
    for (const x of ['', undefined, '0002-01-08', '0202-01-08', '20270-01-04']) assert.equal(esDia(x), false, String(x));
    assert.equal(esDia('2027-01-08'), true);
});
