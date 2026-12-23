import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHead from '../components/seo/PageHead';
import { whatsappLink } from '../constants/urls';
import { imgAttrs } from '../utils/supabaseImage';
import LibroDeRutas from '../components/prueba/LibroDeRutas';
import CalendarioSierra from '../components/prueba/CalendarioSierra';

// Trial homepage, second round (23-dic-2026). Not linked anywhere and noindex; the published homepage is HomePage.jsx.
// Idea: the page starts and ends in the real valley of Hinojares, on one light background. The route book is the only
// piece with strong movement. Why each piece: OS · clients/tio-jose-maria/projects/web-portada/2026-12-23-dinamo/.
// Landscape: Hinojares-panoramica.jpg, Wikimedia Commons, Andrew.brown.garcia, CC0 (real sky, slightly lightened).

const S = 'https://nmtukksbzbnuzqsksdmw.supabase.co/storage/v1/object/public/apartments/website';

const APARTMENTS = [
    { slug: 'lavanda', name: 'Lavanda', line: '4 personas · el más amplio, con balcones al valle', price: 110, caja: 'col-span-2 md:col-span-7', alto: 'h-[250px] md:h-[500px]',
        a: `${S}/lavanda/c02129c8-a3c1-4cd1-8f5b-2552347c8f85-1024x768.webp` },
    { slug: 'albahaca', name: 'Albahaca', line: '2 personas · balcón de forja', price: 65, caja: 'md:col-span-5 md:pt-32', alto: 'h-[190px] md:h-[372px]',
        a: `${S}/albahaca/00f8fcdf-a6ef-45bb-aafb-408b8679a750-1024x768.webp` },
    { slug: 'tomillo', name: 'Tomillo', line: '2 personas · abuhardillado, con altillo', price: 65, caja: 'md:col-span-5', alto: 'h-[190px] md:h-[372px]',
        a: `${S}/tomillo/tomi2-1024x683.webp` },
    { slug: 'romero', name: 'Romero', line: '4 personas · dos baños, vistas al Guadiana Menor', price: 110, caja: 'col-span-2 md:col-span-7', alto: 'h-[250px] md:h-[450px]',
        a: `${S}/romero/d06afd5b-9f3c-49df-9722-ee9b6c5ae4a6-1110x500.webp` },
];

const REVIEWS = [
    { text: '«Al llegar te dan un libro con las cosas de interés, mapas de rutas…»', who: 'Cristina · Booking' },
    { text: '«Limpísimo todo y tranquilo para relajarte después de una buena ruta de senderismo.»', who: 'Antonio · Booking' },
    { text: '«Limpieza 100 % y el trato de los dueños. Pueblo precioso para desconectar.»', who: 'Helena · Booking' },
];

const TARIFAS = [
    { name: 'Albahaca', para: 'para dos', baja: 65, alta: 75 },
    { name: 'Tomillo', para: 'para dos', baja: 65, alta: 75 },
    { name: 'Lavanda', para: 'para cuatro', baja: 110, alta: 130 },
    { name: 'Romero', para: 'para cuatro', baja: 110, alta: 130 },
];

const FACHADA = `${S}/albahaca/272238d4-d730-4f4c-b63a-756bf83b43cc-683x1024.jpg`;

const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return toISO(new Date(y, m - 1, d + n)); };
const nextFriday = () => {
    const d = new Date();
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7));
    return toISO(d);
};

const css = `
.pp{--olive:#556B2F;--ink:#2C3319;--cream:#FCFBF9;--sand:#EDE8DA;--muted:#5C5640;background:var(--cream);color:var(--ink);overflow-x:clip}
.pp .serif{font-family:'Playfair Display',serif}
.pp h2{text-wrap:balance}
.pp :is(a,button,select,input):focus-visible{outline:3px solid var(--olive);outline-offset:3px}
.pp-btn{transition:transform 160ms cubic-bezier(.23,1,.32,1),background-color 200ms}.pp-btn:active{transform:scale(.97)}
/* The photo's own sky melts into the page above, and the olive grove melts into it below. */
.pp-paisaje{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 30%,#000 84%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 30%,#000 84%,transparent 100%)}
.pp-paisaje-fin{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 30%);mask-image:linear-gradient(180deg,transparent 0,#000 30%)}
.pp-sube{animation:pp-sube 1.4s cubic-bezier(.16,1,.3,1) both}
@keyframes pp-sube{from{transform:translateY(36px)}to{transform:none}}
.pp-ap img{transition:transform 700ms cubic-bezier(.23,1,.32,1)}
@media (hover:hover) and (pointer:fine){.pp-ap:hover img{transform:scale(1.03)}}
/* The route book: the next photo is drawn over the previous one like a sheet being turned. */
.pp-hoja{animation:pp-hoja 900ms cubic-bezier(.77,0,.175,1) both}
@keyframes pp-hoja{from{clip-path:inset(0 0 0 calc(50% + 50% * var(--d)));transform:translateX(calc(4% * var(--d)))}to{clip-path:inset(0 0 0 0);transform:none}}
.pp-hoja .pp-hoja-foto{animation:pp-foto 1200ms cubic-bezier(.23,1,.32,1) both}
@keyframes pp-foto{from{transform:scale(1.12)}to{transform:none}}
.pp-hoja-sale{animation:pp-sale 900ms cubic-bezier(.77,0,.175,1) both}
@keyframes pp-sale{to{transform:translateX(calc(-9% * var(--d)))}}
.pp-texto{animation:pp-texto 300ms cubic-bezier(.23,1,.32,1) both}
@keyframes pp-texto{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.pp-oliva{transition:fill 600ms ease,transform 600ms cubic-bezier(.23,1,.32,1)}
@media (min-width:768px){.pp-hito{position:absolute;left:var(--x);transform:translateX(-50%)}}
.pp-tramo{transition:background-color 250ms}
@media (prefers-reduced-motion:reduce){.pp *{animation:none!important;transition:none!important}}
`;

const Paisaje = ({ fin = false, className = '' }) => (
    <img src="/assets/prueba/paisaje-1600.webp"
        srcSet="/assets/prueba/paisaje-1100.webp 1100w, /assets/prueba/paisaje-1600.webp 1600w, /assets/prueba/paisaje-2560.webp 2560w"
        sizes="(min-width: 768px) 100vw, 190vw" alt={fin ? '' : 'Hinojares entre olivares, con la sierra detrás'}
        fetchPriority={fin ? 'auto' : 'high'} loading={fin ? 'lazy' : 'eager'}
        className={`${fin ? 'pp-paisaje-fin' : 'pp-paisaje pp-sube'} pointer-events-none select-none block ${className}`} />
);

const Campo = ({ label, fila = false, children }) => (
    <label className={`md:flex-1 min-w-0 flex gap-1 text-[14px] font-bold ${fila ? 'items-center gap-4 md:items-stretch md:gap-1 md:flex-col' : 'flex-col'}`} style={{ color: 'var(--muted)' }}>{label}{children}</label>
);
const campoCls = 'w-full min-w-0 border md:border-0 border-[#E6DFCC] rounded-[10px] p-3 md:p-0 text-[16px] md:text-[17px] font-normal bg-transparent text-[#2C3319]';

const PruebaPortada = () => {
    const navigate = useNavigate();
    const [entrada, setEntrada] = useState(nextFriday);
    const [salida, setSalida] = useState(() => addDays(nextFriday(), 2));
    const [personas, setPersonas] = useState(2);
    // The bottom bar on phones only shows once the search box is out of sight.
    const form = useRef(null);
    const [barra, setBarra] = useState(false);
    useEffect(() => {
        const io = new IntersectionObserver(([e]) => setBarra(!e.isIntersecting));
        io.observe(form.current);
        return () => io.disconnect();
    }, []);
    const wa = whatsappLink('Hola, os escribo desde la web. Quería preguntaros por unas fechas.');

    // A later arrival pushes the departure, so the search never starts with impossible dates.
    const cambiaEntrada = (v) => {
        setEntrada(v);
        if (v && salida <= v) setSalida(addDays(v, 2));
    };
    const buscar = (e) => {
        e.preventDefault();
        navigate(`/reservar?entrada=${entrada}&salida=${salida}&personas=${personas}`);
    };

    return (
        <div className="pp min-h-screen pb-20 md:pb-0" style={{ fontFamily: "'Lato', sans-serif" }}>
            <PageHead title="Prueba de portada" description="Página de prueba." path="/prueba/portada" noindex />
            <style>{css}</style>

            <header className="relative isolate">
                <div className="absolute inset-x-0 bottom-0 -z-10 overflow-hidden h-[460px] md:h-auto">
                    <Paisaje className="absolute bottom-0 left-[-46%] w-[205%] max-w-none md:static md:w-full" />
                </div>

                <nav className="max-w-[1440px] mx-auto flex items-center justify-between px-5 md:px-20 py-4 md:py-6" aria-label="Principal">
                    <Link to="/prueba/portada" className="serif text-[21px] md:text-[26px] font-semibold no-underline" style={{ color: 'var(--olive)' }}>Tío José María</Link>
                    <div className="flex items-center gap-8 text-[16px]">
                        {[['#apartamentos', 'Apartamentos'], ['#rutas', 'Rutas'], ['#calendario', 'Cuándo venir'], ['#llegar', 'Cómo llegar']].map(([h, t]) => (
                            <a key={h} href={h} className="hidden md:inline no-underline hover:underline underline-offset-4" style={{ color: 'var(--ink)' }}>{t}</a>
                        ))}
                        <a href="#buscar" className="pp-btn no-underline text-white font-bold rounded-full px-5 py-3" style={{ background: 'var(--olive)' }}>Reservar</a>
                    </div>
                </nav>

                <div className="max-w-[1320px] mx-auto px-5 pt-2 md:pt-8 md:text-center">
                    <h1 className="serif m-0 text-[34px] md:text-[clamp(40px,4.55vw,70px)] leading-[1.07] font-semibold tracking-[-0.01em]">
                        Apartamentos Rurales Tío José María{' '}
                        <span className="md:block italic font-medium" style={{ color: 'var(--olive)' }}>en la Sierra de Cazorla</span>
                    </h1>
                    <p className="m-0 mt-3 md:mt-5 mx-auto text-[16px] md:text-[20px] leading-[1.5] max-w-[720px]">
                        Cuatro apartamentos en la casa de la familia, del siglo XVIII, en el centro de Hinojares. Mari Carmen y Jesús os abren la puerta y os dan su libro de rutas.
                    </p>
                </div>

                <form id="buscar" ref={form} onSubmit={buscar}
                    className="relative max-w-[1000px] mx-5 md:mx-auto md:w-[calc(100%-160px)] mt-5 md:mt-9 p-3.5 md:py-3.5 md:pl-9 md:pr-3.5 bg-white rounded-[20px] md:rounded-full flex flex-col md:flex-row md:items-center gap-3 md:gap-6 scroll-mt-24"
                    style={{ boxShadow: '0 18px 44px rgba(44,51,25,.16)' }}>
                    <div className="grid grid-cols-2 md:contents gap-3">
                        <Campo label="Llegada">
                            <input type="date" required value={entrada} min={toISO(new Date())} onChange={(e) => cambiaEntrada(e.target.value)} className={campoCls} />
                        </Campo>
                        <Campo label="Salida">
                            <input type="date" required value={salida} min={entrada ? addDays(entrada, 1) : undefined} onChange={(e) => setSalida(e.target.value)} className={campoCls} />
                        </Campo>
                    </div>
                    <Campo label="Personas" fila>
                        <select value={personas} onChange={(e) => setPersonas(Number(e.target.value))} className={campoCls}>
                            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'persona' : 'personas'}</option>)}
                        </select>
                    </Campo>
                    <button type="submit" className="pp-btn shrink-0 text-white font-bold text-[16px] rounded-full px-8 py-4 border-0 cursor-pointer" style={{ background: 'var(--olive)' }}>
                        Ver apartamentos libres
                    </button>
                </form>

                <div className="h-[318px] md:h-[clamp(430px,36vw,900px)]" />
            </header>

            <div className="max-w-[1000px] mx-auto px-5 -mt-4 md:-mt-6 flex flex-col md:flex-row md:justify-center md:items-baseline gap-x-14 gap-y-2 text-[16px] md:text-[18px]">
                <p className="m-0"><strong>Para dos, desde 65 € la noche</strong>; para cuatro, desde 110 €</p>
                <p className="m-0"><strong>9,5 sobre 10 en Booking</strong>, con más de 45 opiniones</p>
            </div>

            <section className="max-w-[1440px] mx-auto px-5 md:px-20 pt-24 md:pt-40 grid md:grid-cols-12 gap-10 md:gap-8 items-center">
                <div className="md:col-span-6 flex items-end">
                    <img src="/assets/prueba/puerta.webp" alt="Puerta de la casa, en la calle Baja 1" loading="lazy" className="w-[66%] h-[300px] md:h-[540px] object-cover rounded-[6px]" />
                    <img {...imgAttrs(FACHADA, { width: 600 })} alt="La fachada con el balcón de forja" loading="lazy"
                        className="w-[42%] -ml-[8%] -mb-8 md:-mb-14 h-[190px] md:h-[360px] object-cover rounded-[6px]" style={{ border: '8px solid var(--cream)' }} />
                </div>
                <div className="md:col-span-5 md:col-start-8 flex flex-col gap-5 pt-6 md:pt-0">
                    <h2 className="serif m-0 text-[31px] md:text-[50px] leading-[1.12] font-semibold">
                        Os abren la puerta <span className="italic" style={{ color: 'var(--olive)' }}>Mari Carmen y Jesús</span>
                    </h2>
                    <p className="m-0 text-[16px] md:text-[18px] leading-[1.7]">
                        Os esperamos en la casa entre las 16:00 y las 20:00. Os enseñamos el apartamento, os damos el libro con las rutas y los sitios para comer, y os decimos cuál haríamos mañana con el tiempo que vaya a hacer. La casa lleva el nombre de José María, el primero de la familia que vivió en ella. Si algo falta, nos llamáis y vamos.
                    </p>
                    <blockquote className="m-0 mt-1">
                        <p className="serif m-0 text-[19px] md:text-[23px] leading-[1.45] italic">«Mari Carmen es encantadora y su marido también y la casa súper bonita. Nos encantó.»</p>
                        <p className="m-0 mt-2 text-[15px]" style={{ color: 'var(--muted)' }}>Begoña · opinión en Booking</p>
                    </blockquote>
                </div>
            </section>

            <section id="apartamentos" className="max-w-[1440px] mx-auto px-5 md:px-20 pt-28 md:pt-48">
                <div className="grid md:grid-cols-12 gap-x-8 gap-y-4 items-end">
                    <h2 className="serif m-0 md:col-span-7 text-[31px] md:text-[50px] leading-[1.12] font-semibold">
                        Cuatro apartamentos <span className="italic" style={{ color: 'var(--olive)' }}>en una casa de pueblo del siglo XVIII</span>
                    </h2>
                    <p className="m-0 md:col-span-5 text-[16px] md:text-[18px] leading-[1.7]">
                        Muros de piedra, vigas de madera, calefacción y aire acondicionado en cada uno. Un 10 en limpieza en Booking. «No hemos echado nada en falta», escribió Antonio.
                    </p>
                </div>
                <div className="mt-9 md:mt-14 grid grid-cols-2 md:grid-cols-12 gap-x-4 gap-y-9 md:gap-x-8 md:gap-y-16">
                    {APARTMENTS.map((ap) => (
                        <Link key={ap.slug} to={`/apartamento/${ap.slug}`} className={`pp-ap block no-underline ${ap.caja}`} style={{ color: 'var(--ink)' }}>
                            <div className={`overflow-hidden rounded-[6px] ${ap.alto}`}>
                                <img {...imgAttrs(ap.a, { width: 1100 })} alt={`Interior de ${ap.name}`} className="w-full h-full object-cover block" loading="lazy" />
                            </div>
                            <div className="mt-3 md:mt-4 flex flex-wrap justify-between items-baseline gap-x-4">
                                <h3 className="serif m-0 text-[23px] md:text-[32px] font-semibold">{ap.name}</h3>
                                <p className="m-0 text-[15px] md:text-[17px]">desde <strong>{ap.price} €</strong> la noche</p>
                            </div>
                            <p className="m-0 mt-1 text-[15px] md:text-[17px] leading-[1.5]" style={{ color: 'var(--muted)' }}>{ap.line}</p>
                        </Link>
                    ))}
                </div>
            </section>

            <LibroDeRutas />
            <CalendarioSierra />

            <section className="max-w-[1440px] mx-auto px-5 md:px-20 pt-24 md:pt-44">
                <h2 className="serif m-0 text-[31px] md:text-[50px] leading-[1.12] font-semibold">Lo que dicen <span className="italic" style={{ color: 'var(--olive)' }}>quienes han venido</span></h2>
                <div className="mt-8 md:mt-12 grid md:grid-cols-12 gap-x-8 gap-y-9">
                    {REVIEWS.map((r, i) => (
                        <figure key={r.who} className={`m-0 ${['md:col-span-6 md:row-span-2', 'md:col-span-5 md:col-start-8', 'md:col-span-5 md:col-start-8'][i]}`}>
                            <blockquote className={`serif m-0 leading-[1.4] italic ${i === 0 ? 'text-[26px] md:text-[42px]' : 'text-[19px] md:text-[23px]'}`}>{r.text}</blockquote>
                            <figcaption className="mt-3 text-[15px]" style={{ color: 'var(--muted)' }}>{r.who}</figcaption>
                        </figure>
                    ))}
                </div>
            </section>

            <section id="tarifas" className="max-w-[1440px] mx-auto px-5 md:px-20 pt-24 md:pt-44 grid md:grid-cols-12 gap-x-8 gap-y-10">
                <div className="md:col-span-5">
                    <h2 className="serif m-0 text-[31px] md:text-[50px] leading-[1.12] font-semibold">Reservad <span className="italic" style={{ color: 'var(--olive)' }}>con nosotros</span></h2>
                    <p className="m-0 mt-5 text-[16px] md:text-[18px] leading-[1.7]">Pagáis con tarjeta aquí mismo y habláis con nosotros desde el primer mensaje. Si encontráis el mismo apartamento más barato en otra web, os igualamos el precio.</p>
                    <div className="flex flex-wrap gap-3 mt-7">
                        <a href="#buscar" className="pp-btn no-underline text-white font-bold rounded-full px-7 py-4" style={{ background: 'var(--olive)' }}>Ver apartamentos libres</a>
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="pp-btn no-underline font-bold rounded-full px-6 py-4" style={{ color: 'var(--ink)', border: '1.5px solid var(--olive)' }}>Escribidnos por WhatsApp</a>
                    </div>
                </div>
                <div className="md:col-span-6 md:col-start-7">
                    <table className="w-full border-collapse">
                        <caption className="sr-only">Precio por noche de cada apartamento</caption>
                        <thead>
                            <tr className="text-[15px]" style={{ color: 'var(--muted)' }}>
                                <th scope="col" className="text-left pb-2 font-normal">La noche</th>
                                <th scope="col" className="text-right pb-2 pl-3 font-normal">Temporada baja</th>
                                <th scope="col" className="text-right pb-2 pl-3 font-normal">Alta</th>
                            </tr>
                        </thead>
                        <tbody>
                            {TARIFAS.map((t) => (
                                <tr key={t.name} style={{ borderTop: '1px solid #D6CEB8' }}>
                                    <th scope="row" className="text-left py-4 font-normal">
                                        <span className="serif text-[22px] md:text-[28px] font-semibold">{t.name}</span>
                                        <span className="block md:inline md:ml-3 text-[15px] md:text-[16px]" style={{ color: 'var(--muted)' }}>{t.para}</span>
                                    </th>
                                    <td className="serif text-right text-[22px] md:text-[28px] whitespace-nowrap">{t.baja} €</td>
                                    <td className="serif text-right text-[22px] md:text-[28px] whitespace-nowrap pl-3">{t.alta} €</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="m-0 pt-4 text-[16px]" style={{ borderTop: '1px solid #D6CEB8' }}>Cancelación gratis hasta 7 días antes de la llegada.</p>
                </div>
            </section>

            <footer className="relative isolate pt-24 md:pt-44">
                <div className="absolute inset-x-0 bottom-0 -z-10 overflow-hidden h-[520px] md:h-auto">
                    <Paisaje fin className="absolute bottom-0 left-[-46%] w-[205%] max-w-none md:static md:w-full" />
                </div>
                <div id="llegar" className="max-w-[1440px] mx-auto px-5 md:px-20 grid md:grid-cols-12 gap-x-8 gap-y-8 items-end scroll-mt-10">
                    <div className="md:col-span-6">
                        <h2 className="serif m-0 text-[31px] md:text-[50px] leading-[1.12] font-semibold">Cómo llegar <span className="italic" style={{ color: 'var(--olive)' }}>sin perderse</span></h2>
                        <p className="m-0 mt-5 text-[16px] md:text-[18px] leading-[1.7]">Vengáis de Granada, Murcia o Jaén, todas las llegadas se juntan en el mismo cruce de la A-315, a 1,2 km de la puerta. Aparcamiento gratis enfrente.</p>
                    </div>
                    <dl className="m-0 md:col-span-5 md:col-start-8 text-[17px] md:text-[19px]">
                        {[['Granada', '121 km', '1 h 54'], ['Jaén', '126 km', '1 h 54'], ['Murcia', '230 km', '2 h 52']].map(([c, km, t]) => (
                            <div key={c} className="grid grid-cols-[1fr_auto_5.5rem] py-3" style={{ borderTop: '1px solid #D6CEB8' }}>
                                <dt>{c}</dt><dd className="m-0" style={{ color: 'var(--muted)' }}>{km}</dd><dd className="m-0 text-right font-bold">{t}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <div className="h-[330px] md:h-[clamp(480px,43vw,1080px)]" />
                <div style={{ background: 'var(--cream)' }}>
                    <div className="max-w-[1440px] mx-auto px-5 md:px-20 py-9 md:py-11 flex flex-col md:flex-row md:justify-between gap-4 text-[15px] leading-[1.8]">
                        <div><div className="serif text-[22px] font-semibold" style={{ color: 'var(--olive)' }}>Tío José María</div>Calle Baja 1, 23486 Hinojares, Jaén · <a href="tel:+34676344675" style={{ color: 'inherit' }}>676 34 46 75</a></div>
                        <div className="md:text-right">Registro de Turismo de Andalucía A/JA/00060<br />
                            <Link to="/aviso-legal">Aviso legal</Link> · <Link to="/privacidad">Privacidad</Link> · <Link to="/condiciones">Condiciones</Link></div>
                    </div>
                </div>
            </footer>

            <div aria-hidden={!barra} inert={!barra} className={`md:hidden fixed left-0 right-0 bottom-0 z-40 flex items-center gap-3 px-4 py-3 transition-transform duration-300 ${barra ? '' : 'translate-y-full'}`} style={{ background: 'rgba(252,251,249,0.97)', borderTop: '1px solid #E6DFCC' }}>
                <div className="flex-1 text-[14px] leading-tight">desde <strong className="text-[17px]">65 €</strong> la noche</div>
                <a href="#buscar" className="pp-btn no-underline text-white font-bold rounded-full px-6 py-3.5 text-[16px]" style={{ background: 'var(--olive)' }}>Elegir fechas</a>
            </div>
        </div>
    );
};

export default PruebaPortada;
