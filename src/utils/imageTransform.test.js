import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transformImage, thumb, card, hero, gallery } from './imageTransform.js';

const SUPABASE_URL = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/object/public/apartments/tomillo.jpg';
const RENDER_URL = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/render/image/public/apartments/tomillo.jpg';

test('devuelve la URL original si no es de Supabase Storage', () => {
    const external = 'https://images.unsplash.com/photo-123?w=800';
    assert.equal(transformImage(external, { width: 400 }), external);
});

test('devuelve el valor recibido si no es una cadena no vacía', () => {
    assert.equal(transformImage(null), null);
    assert.equal(transformImage(undefined), undefined);
    assert.equal(transformImage(''), '');
    assert.equal(transformImage(42), 42);
});

test('usa el endpoint de render con las opciones por defecto', () => {
    assert.equal(transformImage(SUPABASE_URL), `${RENDER_URL}?quality=80&resize=cover`);
});

test('añade width, height, quality y resize como query params', () => {
    assert.equal(
        transformImage(SUPABASE_URL, { width: 800, height: 600, quality: 70, resize: 'contain' }),
        `${RENDER_URL}?width=800&height=600&quality=70&resize=contain`
    );
});

test('los helpers semánticos aplican los anchos esperados', () => {
    assert.equal(thumb(SUPABASE_URL), `${RENDER_URL}?width=400&quality=80&resize=cover`);
    assert.equal(card(SUPABASE_URL), `${RENDER_URL}?width=800&quality=80&resize=cover`);
    assert.equal(hero(SUPABASE_URL), `${RENDER_URL}?width=1600&quality=85&resize=cover`);
    assert.equal(gallery(SUPABASE_URL), `${RENDER_URL}?width=1200&quality=80&resize=cover`);
});
