import test from 'node:test';
import assert from 'node:assert/strict';
import { sumar, ventanas, tramos } from './plan.mjs';

test('sumar cruza meses, años y el cambio de hora', () => {
    assert.equal(sumar('2026-12-31', 1), '2027-01-01');
    assert.equal(sumar('2027-03-27', 2), '2027-03-29');
    assert.equal(sumar('2028-02-28', 1), '2028-02-29');
});
test('ventanas: una cubre 20 días y la noche 21 abre otra', () => {
    assert.deepEqual(ventanas(['2027-02-01', '2027-02-20'], 20), ['2027-02-01']);
    assert.deepEqual(ventanas(['2027-02-21', '2027-02-01'], 20), ['2027-02-01', '2027-02-21']);
    assert.deepEqual(ventanas([], 20), []);
});
test('tramos: junta noches seguidas y separa huecos, apartamentos y códigos', () => {
    const n = (apto, noche, clave = 'TJM-AAAA') => ({ apto, noche, clave });
    const t = tramos([n('romero', '2027-02-03'), n('romero', '2027-02-02'), n('romero', '2027-02-05'), n('tomillo', '2027-02-04'), n('romero', '2027-02-04', 'TJM-BBBB')]);
    assert.deepEqual(t.map((x) => [x.apto, x.clave, x.noches.length]), [
        ['romero', 'TJM-AAAA', 2], ['romero', 'TJM-AAAA', 1], ['romero', 'TJM-BBBB', 1], ['tomillo', 'TJM-AAAA', 1]]);
});
