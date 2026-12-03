import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateImageFile, validateDocFile } from './fileValidation.js';

const MB = 1024 * 1024;

test('validateImageFile acepta JPG, PNG, WebP y GIF', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif']) {
        assert.deepEqual(validateImageFile({ type, size: 1024 }), { valid: true });
    }
});

test('validateImageFile rechaza tipos no permitidos', () => {
    const result = validateImageFile({ type: 'application/pdf', size: 1024 });
    assert.equal(result.valid, false);
    assert.match(result.message, /application\/pdf/);

    const unknown = validateImageFile({ size: 1024 });
    assert.equal(unknown.valid, false);
    assert.match(unknown.message, /desconocido/);
});

test('validateImageFile rechaza imágenes de más de 5MB', () => {
    const result = validateImageFile({ type: 'image/jpeg', size: 5 * MB + 1 });
    assert.equal(result.valid, false);
    assert.match(result.message, /Máximo 5MB/);
    assert.deepEqual(validateImageFile({ type: 'image/jpeg', size: 5 * MB }), { valid: true });
});

test('validateDocFile acepta PDF, DOC, DOCX, JPG y PNG', () => {
    const types = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/jpeg',
        'image/png',
    ];
    for (const type of types) {
        assert.deepEqual(validateDocFile({ type, size: 2048 }), { valid: true });
    }
});

test('validateDocFile rechaza tipos no permitidos', () => {
    const result = validateDocFile({ type: 'image/gif', size: 2048 });
    assert.equal(result.valid, false);
    assert.match(result.message, /image\/gif/);
});

test('validateDocFile rechaza archivos de más de 10MB', () => {
    const result = validateDocFile({ type: 'application/pdf', size: 10 * MB + 1 });
    assert.equal(result.valid, false);
    assert.match(result.message, /Máximo 10MB/);
    assert.deepEqual(validateDocFile({ type: 'application/pdf', size: 10 * MB }), { valid: true });
});
