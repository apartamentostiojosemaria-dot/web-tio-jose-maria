import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juntar, ningunoLibre, chocan } from './ocupadas.js';

const reserva = (apartment_id, check_in, check_out) => ({ id: 9, apartment_id, guest_name: 'Inés', check_in, check_out });
const bloqueo = (apartment_id, start_date, end_date, source = 'airbnb', external_kind = null) => ({ apartment_id, start_date, end_date, source, external_kind });

test('el día que se van queda libre y los cierres cuentan su último día', () => {
    const [r, b] = juntar([reserva(1, '2027-01-10', '2027-01-12')], [bloqueo(1, '2027-02-01', '2027-02-03', 'cierre')]);
    assert.deepEqual([r.d1, r.d2, b.d1, b.d2, b.cierre], ['2027-01-10', '2027-01-11', '2027-02-01', '2027-02-03', true]);
});

test('ninguno libre: solo las noches en que coinciden todos', () => {
    const o = juntar([reserva(1, '2027-01-10', '2027-01-15'), reserva(2, '2027-01-12', '2027-01-20')], [bloqueo(1, '2027-01-18', '2027-01-25')]);
    assert.deepEqual(ningunoLibre(o, [1, 2]), [{ d1: '2027-01-12', d2: '2027-01-14' }, { d1: '2027-01-18', d2: '2027-01-19' }]);
    assert.deepEqual(ningunoLibre(o, [1, 2, 3]), []);
    assert.deepEqual(ningunoLibre(o, []), []);
});

test('cerrar encima de una reserva se ve; encima de otro cierre o el día que se van, no', () => {
    const o = juntar([reserva(1, '2027-01-10', '2027-01-12')], [bloqueo(1, '2027-01-20', '2027-01-21', 'manual'), bloqueo(2, '2027-01-20', '2027-01-21')]);
    assert.equal(chocan(o, [1], '2027-01-11', '2027-01-11').gente.length, 1);
    assert.equal(chocan(o, [1], '2027-01-12', '2027-01-25').gente.length, 0);
    assert.equal(chocan(o, [2], '2027-01-21', '2027-01-25').gente.length, 1);
    assert.equal(chocan(o, [1], '', '').gente.length, 0);
});

test('lo que otra web da por cerrado es una duda, no gente; y lo que repite algo nuestro no cuenta', () => {
    const o = juntar([reserva(1, '2027-01-10', '2027-01-12')], [
        bloqueo(1, '2027-01-10', '2027-01-12', 'web'),                  // copy of the booking, up to the day they leave
        bloqueo(1, '2027-02-01', '2027-02-05', 'cierre'),
        bloqueo(1, '2027-02-01', '2027-02-05', 'airbnb', 'closed'),     // our own closing, back from the other web
        bloqueo(1, '2027-03-01', '2027-03-03', 'airbnb', 'closed'),
        bloqueo(1, '2027-04-01', '2027-04-03', 'airbnb', 'reserved'),
    ]);
    const n = (a, z) => { const c = chocan(o, [1], a, z); return [c.gente.length, c.dudosas.length]; };
    assert.deepEqual(n('2027-01-11', '2027-01-11'), [1, 0]);
    assert.deepEqual(n('2027-01-12', '2027-01-12'), [0, 0]);
    const otra = juntar([reserva(1, '2027-01-10', '2027-01-12')], [bloqueo(1, '2027-01-12', '2027-01-12', 'airbnb', 'reserved')]);
    assert.equal(chocan(otra, [1], '2027-01-12', '2027-01-12').gente.length, 1);   // somebody else, the night ours leave
    assert.deepEqual(n('2027-02-01', '2027-02-05'), [0, 0]);
    assert.deepEqual(n('2027-03-02', '2027-03-02'), [0, 1]);
    assert.deepEqual(n('2027-04-02', '2027-04-02'), [1, 0]);
});
