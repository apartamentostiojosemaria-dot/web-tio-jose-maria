import { test } from "node:test";
import assert from "node:assert/strict";
import { esDelIne, leerCorreoIne } from "./correo-ine.js";

test("solo cuenta el dominio del INE", () => {
    assert.ok(esDelIne("ine29a@ine.es"));
    assert.ok(esDelIne("aviso@correo.INE.es"));
    for (const d of ["hola@cine.es", "x@ine.es.otro.com", "ine.es@gmail.com", "", undefined]) assert.equal(esDelIne(d), false);
});

test("saca el periodo y el plazo, y nada más", () => {
    const r = leerCorreoIne("Solicitud de datos 0000 Ag: A03",
        "Encuesta: Apartamentos turísticos.\nPeriodo de referencia: SEGUNDA quincena de Diciembre 2024\n\nPlazo de remisión: CINCO DÍAS  siguientes a los que se refieren los datos.\nClave: secreta123");
    assert.deepEqual(r, { periodo: "SEGUNDA quincena de Diciembre 2024", plazo: "CINCO DÍAS siguientes a los que se refieren los datos", reclamacion: false });
});

test("distingue una reclamación y aguanta un correo sin esos datos", () => {
    assert.equal(leerCorreoIne("A23: Reclamacion 1: Reclamacion de cumplimentacion", "").reclamacion, true);
    assert.deepEqual(leerCorreoIne("Hola", "Texto"), { periodo: undefined, plazo: undefined, reclamacion: false });
});
