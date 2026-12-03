import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// supabaseImage.js lee import.meta.env (Vite), que no existe en Node.
// Para probar su lógica sin tocar el código de producción, se evalúa el
// fuente con la expresión del flag sustituida por un literal true/false.
const sourcePath = fileURLToPath(new URL('./supabaseImage.js', import.meta.url));
const source = fs.readFileSync(sourcePath, 'utf8');
const ENV_FLAG = "import.meta.env.VITE_SUPABASE_IMAGE_TRANSFORM === 'true'";

async function loadWithTransformFlag(enabled) {
    assert.ok(source.includes(ENV_FLAG), 'el fuente ya no contiene la expresión esperada del flag');
    const transformed = source.replace(ENV_FLAG, enabled ? 'true' : 'false');
    const dataUrl = `data:text/javascript;base64,${Buffer.from(transformed).toString('base64')}`;
    return import(dataUrl);
}

const enabled = await loadWithTransformFlag(true);
const disabled = await loadWithTransformFlag(false);

const SUPABASE_URL = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/object/public/gallery/photo.jpg';
const RENDER_URL = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/render/image/public/gallery/photo.jpg';
const EXTERNAL_URL = 'https://www.tiojosemaria.com/wp-content/uploads/foto.jpg';

test('con el flag desactivado devuelve las URLs sin tocar', () => {
    assert.equal(disabled.optimizedImage(SUPABASE_URL, { width: 400 }), SUPABASE_URL);
    assert.equal(disabled.srcSetFor(SUPABASE_URL, 400), undefined);
    assert.deepEqual(disabled.imgAttrs(SUPABASE_URL, { width: 400, height: 300 }), {
        src: SUPABASE_URL,
        width: 400,
        height: 300,
    });
    assert.deepEqual(disabled.imgAttrs(SUPABASE_URL), { src: SUPABASE_URL });
});

test('con el flag activado solo transforma URLs de Supabase Storage', () => {
    assert.equal(enabled.optimizedImage(EXTERNAL_URL, { width: 400 }), EXTERNAL_URL);
    assert.equal(
        enabled.optimizedImage(SUPABASE_URL, { width: 400 }),
        `${RENDER_URL}?width=400&resize=cover&quality=80&format=webp`
    );
    assert.equal(
        enabled.optimizedImage(SUPABASE_URL, {
            width: 800,
            height: 600,
            quality: 70,
            format: 'origin',
            resize: 'contain',
        }),
        `${RENDER_URL}?width=800&height=600&resize=contain&quality=70&format=origin`
    );
});

test('srcSetFor genera variantes 1x/2x solo para Supabase y con width', () => {
    assert.equal(enabled.srcSetFor(EXTERNAL_URL, 400), undefined);
    assert.equal(enabled.srcSetFor(SUPABASE_URL, 0), undefined);
    assert.equal(
        enabled.srcSetFor(SUPABASE_URL, 400),
        `${RENDER_URL}?width=400&resize=cover&quality=80&format=webp 1x, ` +
            `${RENDER_URL}?width=800&resize=cover&quality=80&format=webp 2x`
    );
});

test('imgAttrs devuelve src, srcSet y dimensiones cuando está activado', () => {
    assert.deepEqual(enabled.imgAttrs(SUPABASE_URL, { width: 400, height: 300 }), {
        src: `${RENDER_URL}?width=400&height=300&resize=cover&quality=80&format=webp`,
        srcSet:
            `${RENDER_URL}?width=400&resize=cover&quality=80&format=webp 1x, ` +
            `${RENDER_URL}?width=800&resize=cover&quality=80&format=webp 2x`,
        width: 400,
        height: 300,
    });
    assert.deepEqual(enabled.imgAttrs(EXTERNAL_URL, { width: 400 }), {
        src: EXTERNAL_URL,
        width: 400,
    });
});
