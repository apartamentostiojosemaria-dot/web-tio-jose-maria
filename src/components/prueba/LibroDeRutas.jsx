import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';

// The route book: one route at a time, chosen with a sentence. Facts come from the study of the surroundings
// (OS · clients/tio-jose-maria/projects/2026-10-24-captacion-y-blog/estudio-entorno-2026-10-27.md).
// Photos: the family's own or Wikimedia Commons, always of the place itself.
const S = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/object/public/apartments/website';
const W = 'https://upload.wikimedia.org/wikipedia/commons/thumb';
const commons = (dir, file) => ({
    src: `${W}/${dir}/${file}/1280px-${file}`,
    srcSet: `${W}/${dir}/${file}/960px-${file} 960w, ${W}/${dir}/${file}/1280px-${file} 1280w`,
});

export const RUTAS = [
    {
        antojo: 'salir andando desde la puerta', name: 'Salinas del Mesto', lat: 37.71445, lon: -2.99907,
        text: 'Sale del mismo pueblo entre cárcavas, olivos y almendros, hasta unas salinas del siglo XIX. Llevad agua, que hay poca sombra.',
        datos: [['En coche', 'Nada, a pie'], ['Camino', '6,7 km'], ['Subida', '244 m']],
        foto: { src: `${S}/albahaca/1febf30f-e1c2-403d-a5f5-8628b0fec18a-1024x683.jpg` }, pos: '50% 60%',
        alt: 'Hinojares visto desde las cárcavas, entre olivares',
    },
    {
        antojo: 'ver una cascada dentro de una cueva', name: 'Santuario de Tíscar y Cueva del Agua', lat: 37.76816, lon: -3.02396,
        text: 'Se baja por unas escaleras desde el santuario y dentro cae el agua. Es la de la tarde que llegáis.',
        datos: [['En coche', '21 min'], ['Camino', 'Paseo corto'], ['Andando', '15 min']],
        foto: commons('5/5b', 'Cueva_del_Agua_en_Tiscar_2.jpg'), pos: '55% 50%',
        alt: 'Cueva del Agua de Tíscar con la cascada al fondo',
        credito: ['Edmundo Sáez, CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Cueva_del_Agua_en_Tiscar_2.jpg'],
    },
    {
        antojo: 'andar entre cárcavas rojas y agua turquesa', name: 'Chimeneas del Negratín', lat: 37.58138, lon: -2.93432,
        text: 'Una vuelta por la orilla del embalse, hasta las columnas de tierra que ha ido dejando el agua. Al acabar, una poza de agua termal junto al Negratín.',
        datos: [['En coche', '32 min'], ['Camino', '7,5 km, circular'], ['Subida', '325 m'], ['Andando', '2 h 35']],
        foto: commons('f/fb', 'Embalse_del_Negrat%C3%ADn_%2814175528920%29.jpg'), pos: '60% 45%',
        alt: 'El embalse del Negratín con el cerro Jabalcón detrás',
        credito: ['Jesús Alenda, CC BY 2.0', 'https://commons.wikimedia.org/wiki/File:Embalse_del_Negrat%C3%ADn_(14175528920).jpg'],
    },
    {
        antojo: 'cruzar un cañón por pasarelas', name: 'Cerrada del Río Castril', lat: 37.79632, lon: -2.77975,
        text: 'Pasarelas de madera colgadas sobre el río, un puente que se mueve y una galería excavada en la roca. Abre de 9:00 a 20:00.',
        datos: [['En coche', '38 min'], ['Camino', '2,2 km, circular'], ['Andando', '1 h'], ['Entrada', '2,30 €']],
        foto: commons('7/7c', 'Puente-cerrada-rio-castril.jpg'), pos: '50% 62%',
        alt: 'Puente colgante del sendero de la Cerrada del Río Castril',
        credito: ['Andrew.brown.garcia, CC0', 'https://commons.wikimedia.org/wiki/File:Puente-cerrada-rio-castril.jpg'],
    },
];

const cielo = (c) => {
    if (c <= 1) return 'despejado';
    if (c <= 3) return 'nubes y claros';
    if (c <= 48) return 'niebla';
    if (c <= 57) return 'llovizna';
    if (c <= 67) return 'lluvia';
    if (c <= 77) return 'nieve';
    if (c <= 86) return 'chubascos';
    return 'tormenta';
};

const LibroDeRutas = () => {
    const [cur, setCur] = useState(0);
    const [prev, setPrev] = useState(null);
    const [dir, setDir] = useState(1);
    const [cerca, setCerca] = useState(false);
    const [tiempo, setTiempo] = useState(null);
    const raiz = useRef(null);
    const pedido = useRef(0);
    const dedo = useRef(null);

    // Photos and forecast are only asked for when the section is about to show.
    useEffect(() => {
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setCerca(true); io.disconnect(); } }, { rootMargin: '700px' });
        io.observe(raiz.current);
        return () => io.disconnect();
    }, []);
    useEffect(() => {
        if (!cerca) return undefined;
        const ctl = new AbortController();
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${RUTAS.map((r) => r.lat).join(',')}&longitude=${RUTAS.map((r) => r.lon).join(',')}&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=Europe%2FMadrid`;
        fetch(url, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null))
            .then((d) => Array.isArray(d) && setTiempo(d.map(({ daily: x }) => `${Math.round(x.temperature_2m_max[1])}° de máxima y ${Math.round(x.temperature_2m_min[1])}° de mínima, ${cielo(x.weather_code[1])}`)))
            .catch(() => {}); // without a forecast the line is simply not shown
        return () => ctl.abort();
    }, [cerca]);

    const ir = async (n, d) => {
        const sig = (n + RUTAS.length) % RUTAS.length;
        if (sig === cur) return;
        const mio = ++pedido.current;
        // The sheet turns only when the next photo is ready, with a limit for slow connections.
        const img = raiz.current.querySelector(`[data-foto="${sig}"]`);
        if (img?.decode) await Promise.race([img.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 1200); })]);
        if (mio !== pedido.current) return;
        setDir(d); setPrev(cur); setCur(sig);
    };

    const r = RUTAS[cur];
    return (
        <section id="rutas" ref={raiz} className="pt-24 md:pt-44" aria-labelledby="rutas-t">
            <div className="max-w-[1440px] mx-auto px-5 md:px-20 grid md:grid-cols-12 gap-x-8 gap-y-5 items-end">
                <h2 id="rutas-t" className="serif m-0 md:col-span-7 text-[31px] md:text-[50px] leading-[1.12] font-semibold">
                    El libro de rutas <span className="italic" style={{ color: 'var(--olive)' }}>que os damos al llegar</span>
                </h2>
                <p className="m-0 md:col-span-5 text-[16px] md:text-[18px] leading-[1.7]">
                    Son las que hacemos nosotros por el sur del parque y el Geoparque, con lo que se tarda desde casa, dónde aparcar y dónde comer después.
                </p>
            </div>

            <div className="max-w-[1440px] mx-auto px-5 md:px-20 mt-9 md:mt-14 flex flex-wrap items-end justify-between gap-5">
                <label className="serif text-[22px] md:text-[32px] leading-[1.3] min-w-0 max-w-full">
                    Mañana queremos
                    <span className="relative block md:inline-block md:ml-3 max-w-full">
                        <select value={cur} onChange={(e) => ir(Number(e.target.value), Number(e.target.value) > cur ? 1 : -1)}
                            className="pp-frase serif italic appearance-none bg-transparent w-full md:w-auto pr-9 py-2 text-[19px] md:text-[32px] cursor-pointer truncate rounded-none"
                            style={{ color: 'var(--olive)', border: 0, borderBottom: '2px solid var(--olive)' }}>
                            {RUTAS.map((x, i) => <option key={x.name} value={i}>{x.antojo}</option>)}
                        </select>
                        <ChevronDown aria-hidden="true" size={24} className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" color="#556B2F" />
                    </span>
                </label>
                <div className="flex items-center gap-3">
                    <span className="text-[15px] tabular-nums mr-1" style={{ color: 'var(--muted)' }}>{cur + 1} de {RUTAS.length}</span>
                    {[[-1, 'Ruta anterior', ChevronLeft], [1, 'Ruta siguiente', ChevronRight]].map(([d, t, Icono]) => (
                        <button key={t} type="button" aria-label={t} onClick={() => ir(cur + d, d)}
                            className="pp-btn w-12 h-12 rounded-full flex items-center justify-center bg-transparent cursor-pointer" style={{ border: '1.5px solid var(--olive)' }}>
                            <Icono size={22} color="#556B2F" />
                        </button>
                    ))}
                </div>
            </div>

            <div className="relative mt-6 md:mt-9 md:pb-16">
                <div className="relative overflow-hidden h-[380px] md:h-[min(78vh,720px)]" style={{ background: 'var(--sand)', touchAction: 'pan-y' }}
                    onPointerDown={(e) => { dedo.current = e.clientX; }}
                    onPointerUp={(e) => {
                        const dx = dedo.current === null ? 0 : e.clientX - dedo.current;
                        dedo.current = null;
                        if (Math.abs(dx) > 45) ir(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
                    }}
                    onPointerCancel={() => { dedo.current = null; }}>
                    {RUTAS.map((x, i) => (
                        <div key={x.name} aria-hidden={i !== cur} style={{ '--d': dir }}
                            className={`absolute inset-0 overflow-hidden ${i === cur ? `z-20 ${prev !== null ? 'pp-hoja' : ''}` : i === prev ? 'z-10 pp-hoja-sale' : 'z-0 invisible'}`}>
                            {(cerca || i === 0) && (
                                <img data-foto={i} src={x.foto.src} srcSet={x.foto.srcSet} sizes="100vw" alt={i === cur ? x.alt : ''} draggable="false"
                                    loading={cerca ? 'eager' : 'lazy'} decoding="async" className="pp-hoja-foto w-full h-full object-cover block select-none" style={{ objectPosition: x.pos }} />
                            )}
                        </div>
                    ))}
                    {r.credito && (
                        <a href={r.credito[1]} target="_blank" rel="noopener noreferrer"
                            className="absolute z-30 right-3 top-3 md:top-auto md:bottom-3 text-[12px] text-white no-underline" style={{ textShadow: '0 0 6px rgba(0,0,0,.9), 0 0 2px rgba(0,0,0,.9)' }}>
                            Foto: {r.credito[0]}
                        </a>
                    )}
                </div>

                <article aria-live="polite" className="relative z-30 mx-4 -mt-16 md:mt-0 md:mx-0 md:absolute md:left-20 md:bottom-0 md:w-[470px] p-6 md:p-10"
                    style={{ background: 'var(--cream)', boxShadow: '0 24px 60px rgba(44,51,25,.14)' }}>
                    <div key={cur} className={prev !== null ? 'pp-texto' : ''}>
                        <h3 className="serif m-0 text-[26px] md:text-[34px] leading-[1.15] font-semibold">{r.name}</h3>
                        <p className="m-0 mt-3 text-[16px] md:text-[17px] leading-[1.65]">{r.text}</p>
                        <dl className="m-0 mt-5 grid grid-cols-2 gap-x-6">
                            {r.datos.map(([k, v]) => (
                                <div key={k} className="py-2.5" style={{ borderTop: '1px solid #E6DFCC' }}>
                                    <dt className="text-[14px]" style={{ color: 'var(--muted)' }}>{k}</dt>
                                    <dd className="m-0 text-[17px] font-bold">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        {tiempo && <p className="m-0 mt-1 pt-3 text-[15px]" style={{ borderTop: '1px solid #E6DFCC' }}>Mañana allí: {tiempo[cur]}.</p>}
                    </div>
                </article>
            </div>
            <div className="max-w-[1440px] mx-auto px-5 md:px-20 mt-6 md:mt-8">
                <Link to="/rutas" className="text-[16px] font-bold underline underline-offset-4" style={{ color: 'var(--olive)' }}>Ver todas las rutas y el mapa</Link>
            </div>
        </section>
    );
};

export default LibroDeRutas;
