// Prepara datos por API (no navegando) para un flujo: cuenta desechable + criadero + datos opcionales.
// Uso: node pruebas/movil/lib/preparar.mjs [--jaulas=J-01,J-02] [--aves=A-01:MACHO,A-02:HEMBRA] [--huevos=A-01:J-01:0] [--segunda-cuenta]
// --segunda-cuenta crea otra cuenta desechable con su criadero vacio (email2, password2, criadero2) para flujos de aislamiento.
// Imprime JSON {email,password,criadero,...}. Nada se escribe en archivos del repositorio.
import { registrar, registrarSinVerificar, crearCriaderoHttp, http } from '../../datos/lib/http.mjs';
import { claveAleatoria, DOMINIO, secretoVerificacion } from '../../datos/lib/entorno.mjs';
import { contadorRed } from '../../datos/lib/red.mjs';

// Reintentos (2, espera de 3 s) solo para errores de red en las llamadas por API; el contador lo lee el ejecutor.
process.env.REINTENTOS_RED = '1';
process.on('exit', () => console.error(`[red] reintentos=${contadorRed.reintentos}`));

const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1];
const sufijo = Date.now().toString(36);
const email = `movil-${sufijo}@${DOMINIO}`;
const password = claveAleatoria();
// --sin-verificar: cuenta SIN verificar (sin criadero ni datos). Requiere VERIFICATION_BYPASS_SECRET y la bandera ON en el Worker.
// Sin el secreto el flujo se OMITE (codigo de salida 4, no es un fallo). Imprime {email,password,codigo}.
if (process.argv.includes('--sin-verificar')) {
    if (!secretoVerificacion()) {
        console.error('OMITIDO: falta VERIFICATION_BYPASS_SECRET (entorno o pruebas/.entorno.local); el flujo de verificacion no se ejecuta.');
        process.exit(4);
    }
    const sv = await registrarSinVerificar('Prueba movil', email, password);
    console.log(JSON.stringify({ email: sv.email, password: sv.password, codigo: sv.codigo }));
    process.exit(0);
}
const cuenta = await registrar('Prueba movil', email, password);
// --sin-criadero: cuenta verificada SIN criadero (para el recorrido de bienvenida). Imprime {email,password}.
if (process.argv.includes('--sin-criadero')) {
    console.log(JSON.stringify({ email, password }));
    process.exit(0);
}
const nombreCriadero = 'Criadero movil';
const criaderoId = await crearCriaderoHttp(cuenta.token, nombreCriadero);
const base = `/api/v1/criaderos/${criaderoId}`;
const salida = { email, password, criadero: nombreCriadero, criaderoId, jaulas: {}, aves: {} };

for (const codigo of (arg('jaulas') || '').split(',').filter(Boolean)) {
    const r = await http('POST', `${base}/jaulas`, { token: cuenta.token, body: { codigo, nombre: `Jaula ${codigo}`, ubicacion: 'Patio', tipo: 'General' } });
    if (r.status !== 201) throw new Error(`jaula ${codigo}: ${JSON.stringify(r.json)}`);
    salida.jaulas[codigo] = r.data.jaula.id;
}
for (const par of (arg('aves') || '').split(',').filter(Boolean)) {
    const [codigo, sexo, jaula, padre, madre] = par.split(':');
    const body = { codigo, origen: 'NACIDA_CRIADERO', fechaNacimiento: '2026-01-01', raza: 'Kikiris', sexo: sexo || null, jaulaId: jaula ? salida.jaulas[jaula] : null, padreId: padre ? salida.aves[padre] : null, madreId: madre ? salida.aves[madre] : null };
    const r = await http('POST', `${base}/aves`, { token: cuenta.token, body });
    if (r.status !== 201) throw new Error(`ave ${codigo}: ${JSON.stringify(r.json)}`);
    salida.aves[codigo] = r.data.ave.id;
}
// --huevos=AVE:JAULA:DIAS_ATRAS,... (JAULA puede ir vacia). El instante es ahora menos N dias (UTC), asi los flujos
// ven huevos "de hoy" y de dias pasados sin depender de una fecha fija.
for (const par of (arg('huevos') || '').split(',').filter(Boolean)) {
    const [ave, jaula, dias] = par.split(':');
    const fecha = new Date(Date.now() - Number(dias || 0) * 86400000).toISOString();
    const r = await http('POST', `${base}/aves/${salida.aves[ave]}/huevos`, { token: cuenta.token, body: { fecha, jaulaId: jaula ? salida.jaulas[jaula] : undefined } });
    if (r.status !== 201) throw new Error(`huevo ${par}: ${JSON.stringify(r.json)}`);
}
if (process.argv.includes('--segunda-cuenta')) {
    const cuenta2 = await registrar('Prueba movil 2', `movil-${sufijo}b@${DOMINIO}`, claveAleatoria());
    salida.email2 = `movil-${sufijo}b@${DOMINIO}`;
    salida.password2 = cuenta2.password ?? null;
    salida.criadero2 = 'Criadero segundo';
    await crearCriaderoHttp(cuenta2.token, salida.criadero2);
}
console.log(JSON.stringify(salida));
