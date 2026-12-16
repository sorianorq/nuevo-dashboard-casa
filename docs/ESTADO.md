# Estado del proyecto · traspaso entre sesiones

Última actualización: 14/12/2026 (versión sencilla publicada en `main`).

Este documento resume lo hecho, lo pendiente y las decisiones tomadas, para que
cualquier sesión nueva pueda continuar sin el historial del chat. Léelo después
de `CLAUDE.md` y `docs/ESPECIFICACION.md`. Actualízalo al terminar cada paso.

## 0. La versión sencilla (10/12/2026) · LEER PRIMERO

Ricardo pidió rehacer el sistema mucho más simple: una sola cuenta, tres Balances
(Casa, Ricardo y Andrea) cada uno con su pantalla y su presupuesto, la Amex y los
bancos, y Supermercado tal cual. La especificación (apartados 2, 3, 6 y 7) ya está
reescrita. **Lo que cuentan los apartados 1 a 7 de este documento sobre roles, Resumen,
Contabilidad, Pagos, pendientes y traspasos por casar es historia.**

**Dónde está:** **publicada en `main` el 14/12/2026** con el visto bueno de Ricardo. Se vuelve a
trabajar en `main` con push tras cada commit. La rama `simple` queda igual que `main`.

**Hecho:** menú Balances › Casa/Ricardo/Andrea y Supermercado; pantalla de cada Balance;
Movimientos y Presupuesto como tablas superpuestas (`?ver=`); Flujo y Bancos por Balance;
aportaciones a Casa como gasto de la persona e ingreso de Casa; cada gasto de la Amex en el Balance de su concepto;
fuera roles y traspasos por casar. No se ha borrado ningún dato.

**Módulo Amex (14/12/2026, petición de Ricardo: «imputación manual de la Amex para tener un
control exhaustivo»; sustituye a «cada gasto de la Amex en el Balance de su concepto»):**
- Menú Balances · **Amex** · Supermercado (`app/(app)/amex/page.tsx`, `components/amex/amex-view.tsx`,
  traída de la pestaña Amex de `main` y adaptada). Cada cargo: fecha, quién lo paga, concepto y
  pendiente de abonar. Arriba solo un cuadro: saldo de hoy de Sabadell Gasto y adeudado hoy en la
  Amex (`AccountAndAmexCards`), y a la derecha la **Diferencia** (saldo menos adeudado, 14/12); Ricardo pidió quitar el resto de cuadros (resumen, abonado a Casa,
  pendientes, cuadre) el 14/12/2026. Debajo, la lista en directo desde Sumanza
  (`lib/amex/link.ts`, `getAmexLive`; «Añadir» los que falten), con filtro «Solo pendientes».
- **Tabla principal «Gastos imputados»** (Ricardo, 14/12/2026): los gastos de la Amex guardados en
  la app ese mes, con Fecha, Importe, Descripción (sin concepto, Ricardo 14/12), Pagado por y Pendiente
  (SÍ/NO), «Solo pendientes» y total pendiente; pulsar una fila abre el gasto. La lista de Sumanza
  queda debajo, para comprobar que no falta ningún cargo (`ImputedTable` en `amex-view.tsx`).
- Vista previa (14/12/2026): Ricardo activó en Vercel para Preview las claves del banco
  (`ENABLE_BANKING_*`) y de Sumanza; con ellas se ven el saldo, lo adeudado y la lista en directo.
- Sumanza (14/12/2026): la clave antigua dejó de valer (última importación el 02/12). Ricardo
  creó una **cuenta nueva de Sumanza**, conectó allí las dos Amex (titulares Ricardo y Andrea) y
  puso su clave en Vercel y `.env.local`. Comprobado en producción: lo adeudado y la lista en
  directo salen. Los ids de Sumanza son nuevos: los cargos ya guardados se enlazan por importe y
  fecha (±3 días). La API admite como mucho `limit=100`.
- **La lista de la Amex no suma en ningún Balance** (`.neq("wallet","amex")` en `getBalance` y
  `listPayments`). Casa cuenta la Amex por el **recibo mensual** (concepto «Amex»): Ricardo eligió
  esta opción. Los recibos nuevos entran como `normal` (`initialFlow`).
- Formulario: con Amex, «Lo paga» + «Pendiente de abonar a Casa»; el concepto puede ser de otro
  Balance («Casa › Amazon»). El ➕ en /amex abre con Amex marcada. Importación diaria y «Añadir»:
  pagado por el titular y pendiente (Casa, nunca pendiente).
- **Paleta «Crema y ámbar» (14/12/2026, Ricardo):** propuesta con ui-ux-pro-max y aprobada; sustituye a
  «Grafito y lima» en `app/globals.css` (claro y oscuro cálido) y en la especificación, apartado 4.
  Token nuevo `--negative` (rojo) para excesos y negativos; `--warning` queda para avisos. Botón
  principal en ámbar (`--primary` = `--hl`). Contrastes comprobados (texto ≥ 4,5:1, series ≥ 3:1).
- **Fichas por concepto (14/12/2026, Ricardo):** en la pantalla de cada Balance, bajo las cuatro
  cifras, «Gastos de <mes>»: una ficha pequeña por concepto de Gastos con lo del mes (y barra sobre
  su presupuesto, en naranja si se pasa), en el orden y los grupos de la hoja (Casa empieza por
  Suministros; los sueltos van en «Otros conceptos»; sin los que están a 0 €). Debajo, lo mismo con «Ingresos de <mes>» (sin naranja). La hoja sigue debajo (`concept-tiles.tsx`).
- **Móvil más sencillo (14/12/2026, Ricardo):**
  - En el móvil la portada es **/amex** (`lib/home.ts`, usado por el proxy para «/» y /login y por
    el inicio de sesión); en el ordenador, /balances/casa. `start_url` del manifiesto y el logo: «/».
  - **Formulario sencillo** (`components/pagos/simple-expense-form.tsx`, `saveSimpleExpense`): pestaña
    Amex/Otros, fecha, importe, descripción, pagado por y pendiente. Lo usan el ➕ y editar en /amex.
  - **Otros** = `wallet = 'otros'`, pagado por Ricardo o Andrea, sin concepto; tabla «Otros gastos»
    en /amex; excluido de `getBalance` y `listPayments`. **Necesita el script
    `23_gastos_otros.sql`** (permisos RLS para `wallet = 'otros'`); sin él, guardar «Otros» avisa.
- Comprobado en local (390 y 1440 px, sin errores, sin desbordes): resumen, cuadre, lista (sin
  Sumanza, lo guardado), editar (sin guardar) y ➕. Sin probar en local: Sumanza en directo (clave
  local no válida) y guardar / marcar como abonados (datos reales).
- Datos (lectura, 14/12): **ningún gasto de la Amex está pendiente** hoy, así que todo sale como
  abonado hasta que Ricardo marque lo que falte. Hay **20 recibos** de la Amex en Casa desde
  mayo de 2025, todos `card_settlement`: los 12 hasta abril de 2026 sin concepto y los 8 de
  mayo a diciembre de 2026 con «Amex».

**Comprobado** con la sesión de prueba (Casa y Ricardo) a 390 y 1440 px, claro y oscuro, sin
errores. Hojas de 2025 y 2026 de Casa y Ricardo comparadas con la versión publicada, celda a
celda: idénticas.

**Sin comprobar:** guardar cambios desde las pantallas nuevas (lo prueba Ricardo en producción).

**Publicación (14/12/2026, hecha):**
1. Script 21 ejecutado por Ricardo con la cuenta con la que entra (admin; ve los tres Balances).
   Las comprobaciones de lectura usan esa cuenta. La otra cuenta de Supabase sigue con rol
   `ricardo`, sin uso.
2. `simple` unida a `main` (avance rápido) y publicada.
3. Datos cambiados con la clave de servicio, autorizados por Ricardo (10/12 y 14/12/2026):
   - **71 traspasos de Ricardo a Casa** (salida de Ricardo emparejada con su entrada en Casa:
     mismo importe a ±4 días, desde enero de 2025) → concepto «Traspasos» de Ricardo, `normal`.
     Eran 70 el 10/12; el 71.º es del 11/12/2026, con la misma regla;
   - **20 recibos de la Amex en Casa** (mayo 2025 → diciembre 2026, `card_settlement`) →
     `normal` con concepto «Amex» de Casa.
   Copia del estado anterior (id, concepto y flow de cada movimiento), fuera de git:
   `/Users/ricardoquiroga/Developer/finanzas-casa-copias/`. Comprobado después: los 71 con
   «Traspasos» y ningún `card_settlement` en Casa.
4. **Script 22: no hace falta** (las conexiones con los bancos ya son de la cuenta admin; falta
   que Ricardo confirme con la consulta de solo lectura del paso 0 que no hay ninguna de la otra
   cuenta).
5. Balance de Andrea: se deja a mano (decisión de Ricardo, 14/12/2026). Sin cuentas ni
   movimientos de banco; «Gastos comunes casa» es un importe fijo al mes y lo que Andrea abona
   por la Amex no está en su Balance. No se tocan sus traspasos.
6. Pendiente: `SUMANZA_API_KEY` no llegaba a la vista previa (sí a producción).

**Mapa nuevo:** `app/(app)/balances/` (acciones `*-actions.ts`), `app/(app)/balances/[owner]/`
(`page.tsx`, `flujo/`, `bancos/`), `components/balances/overlay.tsx` y `balance-cards.tsx`,
`components/movimientos/movements-panel.tsx`, `lib/balance.ts` (Balances),
`lib/data/session.ts` (contexto con el Balance).

## 1. Situación en una frase

Las **fases 1 a 5 de la especificación están hechas y probadas con datos reales**
(Resumen, Movimientos, Balances, Supermercado, Amex, Pagos de la persona, Presupuesto y
alta rápida), con los permisos por Balance aplicados (scripts 04–10 ejecutados por Ricardo).
Lo que queda es publicar la app y los puntos abiertos de datos que se listan a continuación.

**Puntos abiertos (18/11/2026):**

1. ~~Publicar en Vercel~~ (hecho el 18/11/2026): proyecto nuevo `nuevo-dashboard-casa`
   (cuenta `sorianorq-7130`), **https://nuevo-dashboard-casa.vercel.app**, subido con
   `vercel deploy --prod` desde este equipo. Proyecto conectado al repositorio de GitHub:
   **cada push a `main` publica en producción** (comprobado el 18/11/2026). Variables
   `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en los 3 entornos.
   Comprobado con la sesión de `ricardo` a 390 px: login y las 7 pantallas principales,
   sin errores. `dashboard-rqs.vercel.app` sigue igual; sustituirla lo decide Ricardo.
   Para publicar: `git push` (o, a mano, `npx vercel deploy --prod`).
2. **Febrero de 2026, Casa:** ingresos y gastos inflados; parece un traspaso propio marcado
   como `normal`. Lo revisa Ricardo.
3. **Casa › «Compra»** no existe aún: el gasto Amex de las compras del Súper se guarda sin
   concepto (no cambia cifras). Ricardo lo crea en Balances (enlazado, origen Supermercado).
4. **702 gastos antiguos de Amex sin concepto:** Ricardo los asigna a mano.
5. **Fallo de producción** con CSV dd/mm/aaaa (día ≤ 12 se intercambia con el mes): puede
   haber movimientos antiguos con la fecha cambiada; pendiente de revisar.

## 2. Hecho

| Paso | Commit | Contenido |
|---|---|---|
| 0 | `9cb6312` | Next.js 16.4 (App Router, TS, Tailwind 4, ESLint), shadcn/ui (base-nova, Base UI), Recharts, `@supabase/ssr`. `.env.local` solo con URL y clave anon. |
| 1 | `35ce583` | Tokens del estilo A, Manrope, formato es-ES (`lib/format.ts`), login, `proxy.ts`, rol desde `user_roles`, pestañas de Balance y selector de admin, menú lateral y barra inferior con ➕ («Próximamente»), rutas de todas las secciones. |
| 2 | `d2fb7d1` | Resumen: reglas del apartado 6 en `lib/calc/summary.ts` (funciones puras), consultas en `lib/data/summary.ts`, gráfico de 12 meses con vista de tabla, gasto por concepto, Supermercado y Amex. |
| 3 | `609153c` | Movimientos (filtros, lista o tabla, concepto con buscador, «+ Nuevo concepto», aplicar a parecidos, tipo de flujo), revisión uno a uno de movimientos sin concepto, Cargar extracto en 3 pasos. |
| 2a | `d9af426` | Balances, solo lectura: hoja anual Real / Presupuesto / Desvío (ordenador), mes a mes (móvil), subtotales plegables, clic en un importe automático → sus movimientos. Reglas en `lib/calc/balance.ts`, datos en `lib/data/balance.ts`. Comprobado con la sesión de `ricardo` (Casa y Ricardo 2026): totales por bloque iguales a una suma directa en la base de datos; 390 y 1440 px sin errores ni desbordamiento. |
| — | `5819a74` | `await connection()` en `lib/supabase/server.ts`; script 04 de permisos (sin ejecutar). |

**Verificado con la sesión real del usuario `ricardo`** (17–18/11/2026): login, lectura del
rol y las 10 pantallas a 390 y 1440 px, sin errores ni desbordamiento horizontal. Los
totales del Resumen de marzo de 2026 (Casa) coinciden al céntimo con una consulta directa
hecha con la misma sesión, es decir, con lo que RLS deja ver a ese usuario.

**Verificado tras el script 04** (18/11/2026, usuario `ricardo`): `fc_allowed_owners()`
devuelve `casa` y `ricardo`; se ven los conceptos de Casa y no queda ningún «Concepto
desconocido»; no se ven filas de `andrea`; Supermercado, Amex y plantillas visibles;
`monthly_budgets` vacía (como dice la especificación). Resumen, Movimientos, Revisar y
Cargar en Casa y personal, a 390 y 1440 px: sin errores ni desbordamiento. Todos los
movimientos de Casa visibles los creó el propio `ricardo`, así que los totales de Casa no
cambian respecto a la verificación anterior.

**Sin verificar todavía:** guardar de verdad concepto, flujo, nueva cuenta o nuevo concepto,
y el rol admin. La importación sí está probada contra la base de datos real (apartado 3).

## 3. Pendiente (en este orden)

1. ~~Ricardo ejecuta el script 04~~ (hecho el 18/11/2026).
2. ~~Volver a probar con sesión real~~ (hecho; ver apartado 2).
3. ~~Comparar con `supabase/sql/comprobaciones/resumen_marzo_2026_casa.sql`~~ (hecho el
   18/11/2026: la consulta 1, sin RLS, coincide al céntimo con la app; lo excluido en marzo
   son una liquidación de tarjeta en Casa y traspasos internos en Ricardo, sin filas sin Balance).
4. ~~Probar una importación real~~ (hecho) con un extracto (Ricardo decide si se guarda).
   - 18/11/2026, **solo vista previa** (sin guardar) con un .xls de Sabadell en la cuenta de
     Casa correcta: la plantilla guardada encaja; los meses ya guardados salen enteros como
     duplicados (mismo recuento por mes que en la base de datos) y los meses posteriores, como
     nuevos. Las demás cuentas dan casi todo nuevo o ninguna fila válida, como se esperaba.
   - Filas idénticas en un mismo archivo (misma fecha, importe y descripción; p. ej. dos
     transferencias iguales el mismo día): **Ricardo decidió importarlas todas**. Se numeran
     por orden de aparición; la 1.ª usa el hash de siempre y las siguientes añaden `|2`, `|3`…
     La aparición k es duplicada si su hash existe o si la cuenta ya tiene ≥ k movimientos con
     esa clave. Verificado en vista previa con el extracto real.
   - **Importación real hecha** el 18/11/2026 (Claude, con permiso de Ricardo, desde la app a
     390 px): Casa · Sabadell Gasto, julio–noviembre de 2026. Comprobado en la base de datos:
     todo `owner = casa`, `flow = normal`, hash sha256 único por fila, tipo coherente con el
     signo, las filas idénticas guardadas con hashes distintos. Volver a cargar el archivo da
     0 nuevos y todo duplicado.
5. **Fase 2 · Balances: terminada** (lectura, edición y comparación con producción). Notas:
   - **Criterio de la fase 2 cumplido** (18/11/2026): con la cuenta admin de
     `.env.test.local` (rol `admin` dado con `supabase/sql/06_rol_admin.sql`), el Balance de
     Andrea en la app coincide al céntimo con el cálculo de producción (`andrea.js`) en los
     12 meses de 2025 y 2026, en ingresos, gastos y ahorro. `andrea_balance`: 359 filas
     (2025 y 2026), todas con `concept_id`, ninguna sin concepto en el catálogo. Selector
     «Admin · ver datos de» probado: Andrea → pestañas «Casa | Andrea»;
   - entrega 2 **hecha y probada** el 18/11/2026 (script 05 ejecutado por Ricardo), con la
     sesión de `ricardo` y comprobando la base de datos en cada paso: importe a mano y
     comentario (guardar y quitar), ocultar/mostrar, subir/bajar, periodicidad, renombrar
     (ida y vuelta), alta de concepto manual con «rellenar año» y archivar. Todo se dejó como
     estaba, salvo la fila `balance_hidden` de Ricardo en `user_preferences` (lista vacía).
     El concepto archivado «Prueba Claude (borrar)» se borró el 18/11/2026;
   - fase 1, Movimientos: guardado **probado** el 18/11/2026 con la sesión de Ricardo
     (movimiento de septiembre de 2026 sin concepto): poner y quitar concepto en la tabla
     (1440 px), traspaso propio y vuelta a normal en la hoja de edición (390 px), «Nuevo
     concepto» desde el desplegable (se crea enlazado a movimientos) y quitarlo, «Nueva
     cuenta» en Cargar extracto (queda elegida). El movimiento quedó como estaba; la cuenta y
     el concepto de prueba se borraron (las reglas antiguas dejan borrar lo propio). Arreglado
     al probar: en el buscador de conceptos, «Sin concepto» no aparecía al escribir «sin», y
     «Nuevo concepto» desaparecía al escribir un nombre que no existe (ahora siempre se ve y
     propone ese nombre).
6. **Fase 3 · Supermercado.** Entrega 1 (solo lectura) hecha el 18/11/2026: datos clave del
   mes (gasto, nº de compras, ticket medio, % vs mes anterior con la regla del apartado 6),
   gasto por categoría (`catId`) frente a la media de 12 meses, por tienda, evolución de 12
   meses e historial con el detalle de cada compra. Comprobado: octubre de 2026 = suma
   directa en la base de datos (total, nº de compras, categorías); 390 y 1440 px sin errores.
   24/11/2026: el mes se elige en un **desplegable** (`MonthSelect`, de la primera compra al
   mes actual, agrupado por año) en lugar de las flechas ‹ ›.
   Entrega 2 **hecha y probada** el 18/11/2026 (script 07 ejecutado por Ricardo):
   «+ Nueva compra» (fecha, tienda con las habituales primero + «Otra», forma de pago,
   «Pagado por» si es Amex, cuadrícula de 14 categorías, líneas que se suman por categoría,
   total), «Editar» y «Borrar» desde el detalle. Con Amex se crea/actualiza/borra su gasto
   en `amex_expenses` (`purchase_id`, `wallet = 'amex'`, concepto «Supermercado · tienda»,
   `pending = true`, `paid_by` elegido, por defecto `otros`). Probado con la sesión de
   Ricardo (390 px crear, 1440 px editar): crear con Amex → compra + gasto Amex; añadir línea
   y cambiar «Pagado por» → se actualizan total y gasto; pasar a Tarjeta → el gasto Amex se
   borra; volver a Amex → se crea otra vez; borrar → no queda nada (comprobado en la base de
   datos). El historial se actualiza al cerrar el formulario.
   - **Ojo:** el Balance de Casa aún no tiene conceptos (ni «Compra»), así que el gasto Amex
     de una compra se guarda con `concept_id` vacío. No cambia ninguna cifra (en el Balance
     esos gastos no cuentan; la compra cuenta por Supermercado). Cuando exista Casa › Compra
     (enlazado, origen Supermercado), las nuevas lo llevarán.
7. **Fase 4 · Pagos.** Entrega 1 (American Express) **hecha y probada** el 18/11/2026
   (scripts 08 y 09 ejecutados por Ricardo): datos clave del mes (gastado, pendiente de
   traspaso de todas las fechas, por persona), pendientes con casillas y «Marcar como
   traspasados», filtros (buscar, pagado por, concepto, solo pendientes), lista por día
   (móvil) y tabla (ordenador), formulario de alta siempre visible a la izquierda en
   ordenador y en ventana en móvil; tocar un gasto lo edita (o, si sale de una compra, lleva
   a Supermercado). Comprobado con la sesión de Ricardo: octubre y noviembre de 2026 = suma
   directa en la base de datos (total, por persona, pendiente); filtros. Guardado probado
   (390 px crear, 1440 px el resto): alta pagada por Ricardo en Casa → se creó Casa › «Otros
   gastos» (se queda: es el concepto por defecto de Casa); editar a pagado por Andrea, Balance
   de Andrea › Ocio, pendiente y comentario (Ricardo escribe en el Balance de Andrea sin
   verlo); sugerencia «Ocio» al escribir la misma descripción; marcar como traspasado; borrar
   → no queda el gasto. Sin errores.
   - Script 09: la base de datos tenía aún la regla única antigua (user_id, concept); ahora
     es (owner, concept), como en la especificación.
   Entrega 2 (Pagos de la persona) **hecha y probada** el 18/11/2026: título con su nombre
   (admin: la elegida en el selector), gastado en el mes frente a presupuesto (barra; hoy
   `monthly_budgets` está vacía → «sin presupuesto»), barras por concepto, filtros (buscar,
   medio de pago, concepto), lista por día / tabla, y alta con la casilla **«Pagado con
   AMEX»** (va a la lista de la Amex, con «Pendiente de traspaso») o un medio de pago suyo
   («+ Nuevo» crea uno en `payment_methods`). Balance: Casa o el suyo; concepto sugerido o
   «Otros gastos». La lista son sus pagos (`wallet` = la persona) más lo que pagó con la Amex,
   sin las compras del Súper (cuentan en Supermercado). Comprobado: noviembre de 2026,
   Ricardo 5 gastos / 392,45 € y Andrea (admin) 16 / 719,08 € = base de datos. Guardado
   probado con la sesión de Ricardo (390 px alta con medio de pago nuevo, 1440 px pasar a
   AMEX con pendiente → aparece en la Amex, borrar); el gasto y el medio de pago de prueba
   se borraron. Sin errores ni scroll horizontal.
   - «+ Nuevo concepto» no está en el formulario: por la decisión de Ricardo se sugiere uno
     parecido o va a «Otros gastos»; los conceptos se crean en Balances.
8b. **Flujo de dinero (25/11/2026, script 14 ejecutado por Ricardo).** Contabilidad › Flujo de
   dinero: diagrama compartido estilo draw.io (React Flow `@xyflow/react` 12.12.1) guardado en
   `money_flow` (una fila `casa`, JSON validado con Zod en `lib/flow/model.ts`). Cuentas (Casa,
   Ricardo, Andrea, Tarjeta, Externo) que se arrastran; flechas con importe (o variable), día del
   mes, nota y «por confirmar» (discontinua); tocar para editar, invertir o borrar.
   «Transferencias del mes» (25/11/2026, petición de Ricardo): una línea por transferencia (Desde,
   Hacia, importe, día, para qué) con «+ Transferencia», ordenadas por día, total al mes y lo que
   sale de cada cuenta. Varias transferencias entre las mismas dos cuentas = una flecha con todas
   sus líneas en la etiqueta (cada una se abre al tocarla).
   Flechas movibles (25/11/2026): asa ⠿ en la etiqueta para desplazar la flecha (`bend`, ruta
   ortogonal propia en `bentPath`; doble clic = ruta automática) y extremos arrastrables a otro
   punto u otra cuenta (`onReconnect`, mueve todas las líneas de esa flecha). Probado sobre el
   diagrama real de Ricardo con copia previa; restaurado idéntico. Botón «Guardar» (25/11/2026)
   para guardar al momento (aviso «Diagrama guardado.»), además del guardado automático (1,2 s) con control de versión
   (`updated_at`): si otro lo cambió, no se pisa y avisa. Diagrama de partida con lo visto en los
   extractos y el modelo de la Amex. Probado con la sesión de Ricardo (alta de cuenta, flecha
   arrastrando, recargar, borrar; 390 y 1440 px, sin errores); filas de prueba borradas.
8. **Presupuesto rehecho (24/11/2026, script 13 ejecutado por Ricardo).** Decisión de Ricardo:
   un **importe fijo al mes por concepto**, igual todos los meses (`andrea_concepts.monthly_budget`;
   `monthly_budgets` queda sin uso). Pantalla: mes en desplegable (solo elige qué gasto se compara),
   resumen «Gastado X de Y» con barra, «Quedan / Te pasas» y gastado sin presupuesto; una tabla por
   bloque (Gastos, Inversión): Concepto · Presup./mes · Gastado · Queda, con Total; «Editar» pone
   todos los importes en casillas y «Rellenar vacíos con la media» (6 meses cerrados, sin atípicos).
   Ingresos no se presupuestan aquí. Balances usa ese importe en todos los meses (Presupuesto y
   Desvío); en el modo manual, cambiarlo en un mes lo cambia en todos. Probado con la sesión de
   Ricardo (guardar, quitar, rellenar; 390 y 1440 px, sin errores); el importe de prueba se quitó.
   **Poner y quitar conceptos (25/11/2026, petición de Ricardo):** las tablas solo muestran los
   conceptos que están en el presupuesto (con importe, aunque sea 0). «+ Añadir concepto» abre un
   diálogo (concepto no archivado y sin presupuesto, importe propuesto = media); «Editar o quitar»
   cambia importes y la × de cada fila lo saca (vacío = fuera; nada se guarda hasta «Guardar»).
   Debajo, plegado, «Fuera del presupuesto» con lo gastado en otros conceptos y «Añadir» en cada uno.
   Se quitó «Rellenar vacíos con la media». Probado (añadir y quitar, 390 y 1440 px, sin errores);
   importes restaurados idénticos.
   **Inversión y % sobre la nómina (25/11/2026, petición de Ricardo):** dos resúmenes del mes,
   Gastos («Quedan / Te pasas») e Inversión («Faltan X por invertir / ✓ hecha»); las dos tablas
   siempre visibles, cada una con su «+ Añadir» (diálogo filtrado al bloque). Columna «% nómina»
   (en móvil, debajo del importe) y total; en los resúmenes, % del presupuesto y de lo real en total.
   Base elegida por Ricardo: **nómina real de cada mes** (concepto «Nómina» de Ingresos; en Casa,
   la de Ricardo si quien mira puede ver su Balance; si el Balance no tiene nómina, total de
   ingresos). Sin cobro ese mes no hay %. Ojo: la nómina de Ricardo solo está importada hasta
   marzo 2026. Probado solo lectura (Casa y Ricardo, 390 y 1440 px, sin errores).
   **Conceptos y apartados nuevos desde Presupuesto (25/11/2026, petición de Ricardo):** el «+ Añadir»
   de cada tabla ofrece «Uno que ya existe» o «Uno nuevo»: nombre, apartado (grupo existente del
   bloque, ninguno o «+ Apartado nuevo…» que se crea como subtotal), «Sale del banco» (enlazado a
   movimientos) o «Lo escribo a mano» (manual) e importe al mes (`createBudgetConcept`). Son
   conceptos reales: salen en Balances. En Balances, «+ Concepto» tiene ahora el tipo «Grupo»
   (`createBalanceConcept` admite `kind: "subtotal"`, sin padre). Probado (crear concepto con
   apartado nuevo, en apartado existente, nombre repetido rechazado, grupo desde Balances; sin
   errores); las 4 filas de prueba «ZZ …» se borraron.
10. **Supermercado: foto del ticket (25/11/2026, petición de Ricardo; script 15 PENDIENTE de ejecutar).**
   «Foto del ticket» en Nueva/Editar compra: la foto se reduce en el móvil (lado largo 2400 px,
   JPEG), va a `POST /api/supermercado/ticket` (ruta, no acción: puede pasar de 1 MB), se guarda en el
   almacén privado `tickets` como `pending/<uuid>.jpg` y se lee con Claude (`lib/supermarket/ticket.ts`,
   claude-opus-5-5, salida estructurada zod: tienda, fecha, total, pago, líneas con texto, importe y
   categoría; descuentos aplicados a su producto). Se revisa antes de guardar: categoría e importe
   de cada línea, quitar líneas, «Cuadra con el total del ticket» o aviso si no. Al guardar, la foto
   pasa a `compras/<id>.jpg` (`ticket_path`) y las líneas a `ticket_lines`; las líneas por categoría
   (`items`) salen de ellas. Borrar la compra borra la foto; las pendientes de más de 1 día se
   limpian solas. Icono de ticket en el historial. Script 15: columnas `ticket_path`,
   `ticket_lines`, almacén privado y permisos (como Supermercado). Probado: lectura de un ticket de
   prueba tipo Mercadona (14 líneas, descuento, peso; 7 s, todo correcto) y pantalla en móvil sin
   el script (aviso claro). **Script 15 ejecutado por Ricardo (25/11/2026).** Prueba completa en móvil:
   leer, cambiar una categoría, guardar (foto en `compras/<id>.jpg`, 14 líneas), resumen de la compra
   con la foto y las líneas leídas (plegadas), editar con el ticket, borrar (la foto se borra); la
   compra de prueba ya no existe. Sin errores.
   **Botón flotante «Ticket» (25/11/2026, petición de Ricardo):** en el móvil, en Resumen y en
   Súper, una píldora «Ticket» abajo a la derecha (encima de la barra, aparece con un pequeño salto;
   sin animación si el móvil pide menos movimiento). Abre directamente la cámara (`capture=
   "environment"`) y, con la foto, la compra nueva ya leyendo el ticket (`openWithPhoto`). En el
   ordenador no se muestra. Probado en 390 y 1440 px, sin errores; la foto pendiente de la prueba se
   borró.
   **Píldora «Gasto» (25/11/2026, petición de Ricardo):** encima de «Ticket», en marrón, abre el alta
   rápida «Nuevo gasto» (lo mismo que el ➕ de la barra). Las dos van en `MobileQuickActions`
   (Resumen y Súper). Probado en móvil, sin errores; no se guardó nada.
9. **Balances: colocar conceptos arrastrando la fila (25/11/2026, petición de Ricardo).** Asa ⋮⋮ al
   principio de cada fila (ordenador y móvil): se suelta entre dos filas del mismo bloque, sobre un
   subtotal para meterlo en ese grupo (resaltado) o al final del bloque; un subtotal se mueve con su
   grupo, solo en primer nivel. Línea marrón donde caerá, la fila se ve movida al instante (subtotales
   recalculados, `applyRowMove`) y se guarda con `reorderBalanceConcept` (renumera de 10 en 10 los
   hermanos, archivados incluidos; cambia `parent_id` si cambia de grupo). Esc cancela; con teclado,
   flechas sobre el asa (Subir/Bajar del menú siguen). Probado (subir, sacar de un grupo, meter en
   otro, móvil; sin errores) con copia previa del orden; restaurado idéntico.
   _Versión anterior (por meses), sustituida:_ **Fase 5 · Presupuesto y alta rápida.** Presupuesto **hecho y probado** (18/11/2026,
   script 10 ejecutado por Ricardo): pestañas Casa | persona (selector admin), mes ‹ › hasta 12
   meses por delante, gastado / presupuestado de Gastos con % y previsión a fin de mes,
   partidas por bloque (Gastos, Ahorro, Ingresos) con barra, «quedan X €» y naranja desde el
   85 %, «Gastado en conceptos sin partida»; tocar una partida → cambiar o quitar el importe
   y enlace a su origen (movimientos filtrados, Supermercado, Amex o Balances). Botones
   «+ Partida», «Copiar mes anterior» (solo las que faltan) y «Proponer con histórico».
   Comprobado sin guardar (Ricardo y admin/Andrea, 390 y 1440 px, sin errores).
   Guardado probado con la sesión de Ricardo (Balance personal): «+ Partida» Ocio 12,34 €
   (390 px), cambiar a 20 € (1440 px), «Copiar mes anterior» a diciembre, quitar las dos →
   `monthly_budgets` vuelve a quedar vacía. Sin errores.
   - Gastado de una partida = «Real» de Balances en ese mes (mismo cálculo).
   - Previsión: solo en el mes en curso; lo automático se proyecta al ritmo de los días,
     lo escrito a mano (fijos) no.
   - Propuesta: media de los 6 meses cerrados anteriores (contando los meses sin gasto),
     sin los meses que pasan del doble de la mediana, redondeada al euro. Salen marcadas
     por defecto solo las que no tienen partida y tuvieron gasto en 3 o más meses.
   - `monthly_budgets` no tiene `user_id`; en `category_group` se guarda el nombre del
     concepto (columna antigua).
   Alta rápida **hecha y probada** (18/11/2026): el ➕ (móvil) y «+ Añadir gasto»
   (ordenador) abren una hoja con el formulario de Pagos de la persona (casilla «Pagado con
   AMEX», medio de pago, Balance Casa o el suyo, concepto sugerido u «Otros gastos»).
   Probado con la sesión de Ricardo: desde Supermercado en 390 px con AMEX (pendiente) y
   desde Resumen en 1440 px con Bankinter; los dos de prueba se borraron. Sin errores.

## 4. Hallazgos en los datos y en la app en producción

- **RLS:** antes del script 04 cada usuario solo veía filas con `user_id = auth.uid()`
  (el catálogo de Casa es del admin). Con las políticas `fc_*` cada rol ve su Balance.
- En la URL la pestaña personal es `?balance=personal` (no el nombre de la persona).
- **App en producción** (PWA estática en `dashboard-rqs.vercel.app`, repositorio privado
  `sorianorq/finanzas`, usa xlsx 0.18.5):
  - `import_hash` = `'h'` + hash 31 en base 36 (no sha256);
  - plantillas de `import_templates` con columnas en **letras** (A, B…);
  - **fallo:** en CSV con fechas dd/mm/aaaa y día ≤ 12 intercambia día y mes
    (por `cellDates`). Puede haber movimientos guardados con la fecha cambiada.
- La app Next anterior (`dashboard-finanzas`, sin desplegar) guardaba las plantillas con
  **nombres de cabecera** y el hash como sha256(fecha|importe|descripción).
- **Febrero de 2026, Casa:** ingresos y gastos muy por encima de lo normal; parece un
  traspaso entre cuentas propias marcado como `normal`. Lo debe revisar Ricardo.

## 5. Decisiones tomadas (y por qué)

- **Cache Components está activo** (`next.config.ts`). Cualquier lectura de cookies,
  `searchParams` o la hora va dentro de `<Suspense>`; los layouts no esperan la sesión.
  `createClient()` hace `await connection()`. Las redirecciones fijas (`/`, `/contabilidad`,
  `/pagos`) están en `next.config.ts`. `error.tsx` usa `retry()` (API de Next 16).
- **Balance activo:** la pestaña va en la URL (`?balance=personal`) y la persona elegida por
  admin en la cookie `fc_admin_view`. Ambas se validan contra el rol en `lib/data/session.ts`.
  Las Server Actions reciben la pestaña, nunca un owner ni un userId.
- **Tokens:** se usan los nombres exactos de la especificación como variables CSS. En
  Tailwind, `--accent` es `brand` / `brand-soft`, porque `muted` y `accent` son fondos en shadcn.
- **Resumen:**
  - el selector de admin también aparece en el Resumen;
  - el gasto por concepto sale solo de movimientos;
  - la media de 12 meses de Supermercado cuenta solo desde la primera compra registrada;
  - cualquier importe negativo es gasto, incluidos los traspasos a ahorro (regla literal).
- **Paleta del gráfico (Grafito y lima):** ingresos tinta, gastos gris, ahorro verde; se
  distinguen además por forma (barras / línea), orden fijo, leyenda, tooltip y tabla.
- **Balances (fase 2), decidido por Ricardo el 18/11/2026:**
  - el Real de un concepto enlazado sale **solo de su origen** (`link_source`): movimientos
    (`flow = normal`), Pagos (`amex_expenses`) o Supermercado (`supermarket_purchases`).
    Así «Compra» = compras de Supermercado y no cuenta también los cargos del banco. En el
    Resumen, el gasto por concepto sigue saliendo de los movimientos;
  - se entrega en dos partes: (1) solo lectura (hoja anual Real / Presupuesto / Desvío, móvil
    mes a mes, clic en una celda → sus movimientos); (2) edición (importes manuales,
    comentarios, + Concepto) con un script 05 de permisos de escritura;
  - el rol admin y el Balance de Andrea se prueban con `FC_ADMIN_EMAIL` / `FC_ADMIN_PASSWORD`
    en `.env.test.local` (los añade Ricardo).
- **Amex y Pagos, decidido por Ricardo el 18/11/2026** (cambia la especificación funcional 5.5/5.6):
  - no hay vínculos automáticos: al apuntar un gasto en el módulo de Pagos se marca la
    casilla **AMEX** y se elige **concepto** (obligatorio). Se guarda una vez en
    `amex_expenses` (`wallet = 'amex'` si es Amex; si no, `wallet` = la persona), sale en la
    lista de la Amex y suma en el Balance de ese concepto;
  - por eso, en Balances, un gasto de `amex_expenses` con concepto suma en ese concepto
    enlazado **sea cual sea su origen** (ya aplicado en `lib/data/balance.ts`; sin cambio de
    cifras porque hoy ninguno tiene concepto). No hay doble conteo: el cargo de la tarjeta en
    el banco es `card_settlement`;
  - los 702 gastos de Amex existentes se quedan como están: Ricardo les asignará concepto a
    mano más adelante;
  - una compra de Supermercado pagada con Amex (`payment_type = 'amex'`) **sí aparece en la
    lista de la Amex** (confirmado por Ricardo, como en la especificación funcional 5.5): se
    crea su gasto en `amex_expenses` con `purchase_id` y concepto Casa › Compra; editar o
    borrar la compra lo actualiza. En el Balance cuenta una sola vez, en «Compra», porque los
    gastos con `purchase_id` ya se excluyen. Por defecto `paid_by = 'otros'` (Casa), con
    selector «Pagado por» en el formulario.
- **Conceptos de Andrea, según la lista de Ricardo (18/11/2026)**, aplicados con la sesión
  admin y copia previa de sus tablas: subtotales «Total Ingresos» y «Seguros»; renombrados
  (con importes, comentarios y periodicidad): Salario UCM → UCM, Clínica Alandez → Alández,
  Diez → Díez y Bonilla, Proxidental (Getafe) → Proxidental, Seguro Ocaso/AMA (V/TA)/AXA/
  AMA (R.C.) → OCASO/AMA (VITA)/AXA/AMA (R.C), Cuota Autónomos → Cuota autónomos, Gastos
  Comunes Ricardo → Gastos comunes casa, Ahorro mensual viajes → Viajes, Otros Ahorro →
  Otras inversiones; nuevos (a mano): Clínica Prieto & Serrano, Curaprox, Cursos y
  ponencias, Joana, Hacienda, Andbank. Los ingresos que no estaban en la lista (Otros, El
  Rosario, Adelaida Parra, Sanitas Valdebebas, Las Tablas) siguen activos en Total Ingresos.
  **Archivados** los gastos variables (Gastos de Pagos: Ocio, Belleza, Compras, Coche, Otros
  gastos; sin nada apuntado): por eso **no se puede apuntar a mano un gasto en el Balance de
  Andrea** (la app avisa); decisión de Ricardo. Sumas de `andrea_balance` por año y bloque
  iguales antes y después. La app de producción tiene nombres fijos en su código: allí los
  renombrados pueden verse vacíos.
- **Conceptos de Casa, según la lista de Ricardo (18/11/2026):** subtotales Total Ingresos
  (Traspaso Ricardo, Traspaso Andrea, Otros ingresos, Plan Ahorro Sabadell), Suministros
  (Comunidad, Electricidad, Sunflower, Agua, Verisure) y Suscripciones (Costco, Amex,
  Vorwerk, Netflix, ChatGpt); sueltos Farmacia/Suplementos, Compra, Ocio, Amazon, Cosas de
  Casa, Seguro Hogar, Otros gastos. Origen: banco, salvo Compra (Supermercado) y Otros gastos
  (gastos a mano). Los 1.022 movimientos de Casa siguen sin concepto (se asignan en Revisar).
  Los de Gastos tienen `pagos_visible` (se ofrecen en la Amex y en el ➕ al elegir Casa).
- **Selector de concepto (comprobado el 18/11/2026):** en Movimientos, la columna y el filtro
  ofrecen solo los conceptos del Balance de la pestaña; en el formulario de gastos a mano
  (Amex y ➕), los del Balance elegido en «Cuenta en el Balance de». Andrea no tiene conceptos
  de gastos para ese formulario (sus fijos son «a mano» y los variables están archivados).
- **Conceptos de Ricardo, según su lista (18/11/2026):** subtotales Total ingresos, Casa,
  Gastos Financieros, Coche, Suscripciones, Salud/Belleza, Transporte y Ocio; los nombres
  repetidos llevan su grupo entre paréntesis («Otros (Coche)», «Transferencias (gasto)»…).
  Renombrados con sus movimientos: Indexa → Indexa común, Belleza → Peluquería, Salud →
  Otros (Salud/Belleza), Gastos financieros → Otros gastos (financieros), Préstamo →
  Préstamo Master, Seguro Coche → Seguro, Coche/Transporte/Ocio → Otros (…), Aportación a
  Casa → Transferencias (gasto). Costco y Otras suscripciones se quedan en Suscripciones.
  Archivados los subtotales vacíos Suministros y Gastos de Pagos. **Todos toman el importe
  del banco** (antes Ocio, Deporte, Belleza, Compras, Coche y Otros gastos tenían origen
  Pagos y sus 188 movimientos no contaban); los de Gastos tienen `pagos_visible` para el
  formulario de gastos a mano. Comprobado: 456 movimientos con concepto, todos cuentan.
  Hay copia previa de las tablas de los tres Balances (fuera del repositorio).
- **El bloque «Ahorro» se llama «Inversión»** en toda la app (decisión de Ricardo); el
  «Ahorro» del Resumen (ingresos − gastos) no cambia.
- **Modo manual en Balances, decidido por Ricardo el 18/11/2026:** botón «Modo manual» (no en
  Desvío). En Real, cada celda de concepto es una casilla: lo escrito se guarda al salir o con
  Intro como importe a mano (manda sobre el automático; vacía = vuelve el automático, o 0 en un
  concepto manual). En Presupuesto, la casilla es la partida del mes (vacía = sin partida).
  Subtotales, totales y resultado se recalculan al momento en el navegador (`applyCellEdits` /
  `recalcSheet` en `lib/calc/balance.ts`) y luego llega la hoja guardada. Ordenador y móvil.
- **Modelo operativo de la Amex, explicado por Ricardo el 23/11/2026** (sustituye a lo
  anterior sobre gastos de la Amex en los Balances):
  - se paga con la Amex (Ricardo o Andrea) → se apunta en la **lista de la Amex** como
    pendiente → cada uno **transfiere desde su cuenta** (Ricardo: Bankinter) **a la cuenta de
    Casa** donde se carga la Amex → se marca como traspasado. Algunos gastos (la compra) **no se
    traspasan**: son de Casa. La Amex se cobra hacia el día 2; el extracto **cierra el 26**;
  - por eso la **lista de la Amex es un registro aparte y NO suma en ningún Balance**
    (`.neq("wallet","amex")` en `lib/data/balance.ts` y en `listManualPayments`): el gasto
    cuenta en el Balance personal por la transferencia del extracto y en Casa por el cargo de
    la Amex (concepto Casa › Amex). Los gastos a mano **sin** Amex (Bankinter, efectivo…)
    siguen sumando (decisión de Ricardo; ojo con cargar luego ese gasto desde el extracto);
  - en un gasto de la Amex se elige **«Lo paga»: Casa · Ricardo · Andrea** (formulario y bot).
    Persona → pendiente de traspaso por defecto; Casa → `paid_by = 'otros'`, nunca pendiente.
    El concepto se sigue pidiendo, solo informativo. Compras del Súper con Amex → Casa, sin
    traspaso. Reglas en `lib/calc/pagos.ts` (`amexPayer`, `amexPeriod`, `amexCycle`);
  - pestaña Amex: resumen y filtro por «Lo paga» y **cuadre del periodo** (27 → 26) por
    persona: gastado, traspasado, pendiente; y Casa (sin traspaso). **En vivo**: la pestaña se
    refresca cada 30 s y al volver a ella. Comprobado: periodo 27/10–26/11 = base de datos.
- **RETIRADO el 25/11/2026 (decisión de Ricardo): ya no hay bot de Telegram.** Los gastos se
  apuntan desde la app (píldoras «Gasto» y «Ticket» del móvil, ➕). Hecho: webhook quitado en
  Telegram (`deleteWebhook`, sin mensajes pendientes); borrados `app/api/telegram`,
  `lib/telegram/` y `lib/supabase/admin.ts` (la app ya no usa la clave de servicio); `/api/telegram`
  fuera de las rutas públicas del proxy. Los gastos que se apuntaron por Telegram siguen en
  Movimientos. Pendiente de Ricardo: **script 16** (opcional, borra `telegram_pending`); quitar
  de Vercel `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_USERS` y
  `SUPABASE_SERVICE_ROLE_KEY`; opcional, borrar @rqs_casa_bot en BotFather (/deletebot).
  Lo que sigue es cómo era (histórico):
- ~~Bot de Telegram para apuntar gastos (20/11/2026)~~: mensaje libre → Claude
  (`claude-opus-5-5`, esfuerzo bajo, salida estructurada, `fallbacks: "default"`;
  `lib/telegram/parse.ts`) saca importe, descripción, fecha, Amex y medio de pago → botones
  **Casa · Ricardo · Andrea** → si no es Amex y no se dijo el medio, botones con los de quien
  escribe → se guarda en `amex_expenses` con las reglas del formulario (concepto sugerido del
  Balance o «Otros gastos»; pendiente si Amex y no Casa; comentario «Apuntado desde
  Telegram») → botón «Deshacer». Webhook `app/api/telegram` (público en el proxy, protegido
  por `TELEGRAM_WEBHOOK_SECRET`); solo atiende a `TELEGRAM_USERS` («idTelegram:persona,…»);
  escribe con `SUPABASE_SERVICE_ROLE_KEY` (`lib/supabase/admin.ts`, solo para el bot).
  Estado de los botones en `telegram_pending` (**script 12**, RLS sin políticas).
  **Funcionando desde el 20/11/2026:** bot **@rqs_casa_bot**; script 12 ejecutado; claves en
  Vercel (producción y preview, sensibles) y en `.env.local`; webhook registrado con
  `secret_token` y `allowed_updates` message + callback_query; comando /ayuda. Autorizado:
  Ricardo (`TELEGRAM_USERS=1169906598:ricardo`); Andrea, pendiente de su id (escribe /start y
  el bot se lo dice). Al cambiar `TELEGRAM_USERS` hay que volver a desplegar. Probado: Claude
  entiende 6 mensajes de ejemplo (coma decimal, miles, «ayer», «el lunes», medio de pago,
  «hola» → pregunta); primer gasto real de Ricardo guardado bien (Bankinter, Otros gastos).
  **Selector de concepto (20/11/2026, decisión de Ricardo):** tras Balance y medio de pago, el
  bot muestra los conceptos de gastos de ese Balance tal como están en la app (los que ofrece
  el formulario de gastos a mano: enlazados a Pagos o con `pagos_visible`, sin archivar), en
  su orden, con los grupos (subtotales) que se abren y «‹ Volver», y arriba el sugerido (⭐,
  por historial de `amex_expenses`). Con un solo concepto (Andrea: «Otros gastos») no
  pregunta. Desde este cambio, «+ Concepto» marca `pagos_visible` en todo concepto de gastos
  automático (antes solo si el origen era Pagos); se marcaron Casa › Comisiones Financieras y
  Plan Ahorro Sabadell, que no salían.
- **Resumen sale de Balances, decidido por Ricardo el 18/11/2026** (antes: todos los
  movimientos del banco del Balance, con o sin concepto, y Andrea salía a 0): tarjetas, YTD,
  gráfico de 12 meses y gasto por concepto = hoja de Balances «Real» del Balance elegido
  (`getBalance` en `lib/data/summary.ts`). Ingresos = Total ingresos; Gastos = Total gastos;
  **Ahorro = Ingresos − Gastos** (lo invertido cuenta como ahorro); tasa = ahorro ÷ ingresos.
  Los movimientos sin concepto no cuentan hasta que se les asigna uno. Supermercado y Amex no
  cambian. Comprobado (Casa, Ricardo, Andrea): YTD = suma enero–noviembre de Balances.
- **Resumen · acumulado del año (18/11/2026):** las tarjetas Ingresos, Gastos, Ahorro y Tasa
  de ahorro llevan en pequeño «YTD <año>» (acumulado de enero al mes elegido) (`yearToDate` en
  `lib/calc/summary.ts`, mismas reglas que el mes; tasa = ahorro ÷ ingresos del año). Sale de
  la tendencia de 12 meses (siempre incluye enero..mes).
- **Sin grupo «Total ingresos» (18/11/2026, decisión de Ricardo):** duplicaba el total del
  bloque. Quitado en Casa, Ricardo y Andrea con `fc_delete_concept`; sus conceptos quedan
  sueltos en Ingresos, en el mismo orden y con todo lo que tenían.
- **Formato de cifras, decidido por Ricardo el 18/11/2026:** todos los importes de dinero de
  la app con **1 decimal y «€»** («1.234,6 €»), también la hoja de Balances (antes redondeada
  al euro y sin «€») y los ejes de gráficos; porcentajes con 1 decimal; recuentos, enteros.
  Todo sale de `lib/format.ts` (`formatAmount`, `formatSignedAmount`, `formatCellRounded`…).
  Las casillas de edición siguen admitiendo y mostrando céntimos exactos.
- **Movimientos del banco automáticos (04/12/2026, petición de Ricardo; cambia el «solo con
  botón» del 26/11):** la tarea diaria de las 21:00 (`app/api/cron/diario`) tiene un tercer paso,
  `?solo=bancos`, que llama a `autoSyncBanks` (`lib/data/bank-auto.ts`, clave de servicio, solo
  desde la tarea; anotado en `lib/supabase/admin.ts`).
  - Para cada cuenta conectada con permiso vigente (de Ricardo o de Andrea) trae lo
    contabilizado desde el último día guardado, descarta duplicados con las mismas reglas que
    «Traer del banco» (sacadas a `lib/import/dedupe.ts`, que usan los dos) y guarda el resto
    **sin concepto**, a nombre de quien conectó la cuenta. Nunca cambia ni borra lo que hay.
  - El recibo de la Amex («American Express», importe negativo) entra como `card_settlement`
    (`initialFlow`), también al traer con el botón o desde un extracto; así no cuenta doble.
  - Va sin cabeceras del usuario: cuenta para el límite de 4 consultas al día por cuenta del
    banco (una al día). El botón «Traer del banco» sigue igual y propone conceptos.
  - Comprobado sin escribir nada: 34 movimientos ya guardados de Sabadell Gasto reenviados →
    0 nuevos (solo el inventado); recibo de la Amex → liquidación, devolución y otros → normal;
    la tarea responde «bancos sin configurar» en local y 401 sin la clave. **Falta ver la primera
    noche en producción** (registros de Vercel: «Bancos (automático): …»).
  - **Concepto automático al importar (04/12/2026, petición de Ricardo):** `buildAutoConcept`
    (`lib/import/auto-concept.ts`, pura) pone el concepto si la misma descripción (sin números,
    como `proposeConcepts`) se ha visto ≥ 2 veces en el Balance y sus 3 últimos usos llevan el
    mismo concepto (que no esté archivado ni sea subtotal); si no, «Sin concepto». Se aplica en
    la tarea nocturna (`autoSyncBanks`; el registro dice cuántos entraron con concepto) y en el
    botón «Traer del banco» (después sigue proponiendo, para confirmar, los que no lo tienen
    claro). No en el recibo de la Amex (liquidación) ni en los extractos (ahí ya se elige en la
    vista previa).
  - Elegida con el historial: de 742 movimientos de 2026 con concepto, la regla lo pondría en
    586 (79 %) con 1 fallo; «el de la última vez» cubría el 82 % con el mismo fallo, pero se
    prefirió la prudente. Con historial hasta el 15/11, en Casa se pondrían solos 12 de 33
    (todos iguales que los puestos a mano, 3 de ellos «Traspaso Ricardo»); en Ricardo, 0.
  - **Concepto automático en la Amex (04/12/2026, petición de Ricardo):** misma regla
    (`amexAutoConcept` en `lib/data/amex-import.ts`), aprendida de los gastos de la Amex con
    concepto y solo con conceptos de Casa. Se aplica en la importación diaria de Sumanza
    (`addAmexExpenses`; el registro dice cuántos con concepto) y en «Añadir» un cargo de Sumanza
    que faltaba (`addSumanzaCharge`). Hoy solo 12 de 745 gastos tienen concepto, así que al
    principio casi no actúa; 529 tienen descripción repetida (90 comercios): mejora según se
    asignen conceptos. No se ha lanzado la importación en local (escribiría datos reales).
  - **Concepto por comercio en la pestaña Amex (04/12/2026, petición de Ricardo):** bloque «Sin
    concepto, por comercio» (`AmexMerchants`, datos en `listAmexMerchants`) bajo la lista de la
    Amex: gastos sin concepto (sin compras del Súper) agrupados por descripción sin números, de
    más a menos repetidos (12 y «Ver los N restantes»). Se elige un concepto de **Gastos** de
    Casa y «Poner a los N» (`assignAmexMerchantConcept`: el navegador solo manda la clave del
    comercio; el servidor reagrupa, comprueba que el concepto es de Gastos de Casa y solo toca
    los que siguen sin concepto). Hoy: 733 sin concepto en 303 comercios (Amazon 76, …).
    Comprobado en 390 y 1440 px (el desplegable desbordaba en móvil: corregido) y que el botón
    está desactivado sin concepto. No se ha pulsado «Poner» (cambiaría datos reales).
  - **Datos cambiados a petición de Ricardo (04/12/2026):** los 76 gastos de la Amex de Amazon
    sin concepto («Amazon» / «AMAZON») pasan al concepto «Amazon» de Casa (Gastos), con la misma
    regla que «Poner a los N». El total de Casa no cambia: antes contaban en «Amex».
    Ídem con los 39 de Land patisserie, los 29 de Gigi cafe, los 20 de Lucuma, los 18 de Ofi, los 17 de Galgo coffee y los 12 de Casa barre → «Ocio» de Casa; los 14 de Aldi → «Compra» de Casa.
    Uber (04/12/2026): Casa no tenía concepto de transporte; se creó «Transporte» en Gastos de Casa (enlazado a movimientos, como «+ Nuevo concepto») y se puso a los 13 de Uber («Uber», «Uber Lisboa», «UBER TRIP»). Se dejó fuera «Ubers pincho tortilla…» (mezcla comida).
    Los 2 de Chino y el de Maxichina → «Compra» de Casa (04/12/2026).
- **Movimientos › Casa simplificada (04/12/2026, petición de Ricardo: «es muy confuso»):**
  - Fuera la tarjeta de control (`CasaControl` / `getAmexControl`, borrados), las cifras del mes,
    los filtros y la lista mezclada. Ahora (`CasaTab` en la página, `CasaCards`):
    dos tarjetas (saldo de Sabadell Gasto del banco · «Adeudado en la Amex») y dos tablas a la
    misma altura (Sabadell Gasto | Amex del mes; `MovementsList` con `compact`: sin columna de
    cuenta y fecha corta). «Traspasos por casar» sigue, solo si hay alguno.
  - «Adeudado en la Amex» = suma de `liability_value` de las tarjetas en Sumanza
    (`getAmexOwed`, `listCards` trae ahora `debt`). Comprobado el 04/12: cuadra con los cargos
    desde el día 27 (el periodo sí cierra el 26). La cifra que Ricardo veía en Amex era mayor
    porque incluía cargos que Sumanza aún no había traído: por eso la tarjeta enseña la hora de
    la última actualización de Sumanza.
  - Probado en local (390 y 1440 px, claro y oscuro, diciembre y noviembre): sin desbordes ni
    errores; las dos tablas empiezan a la misma altura y miden lo mismo. El saldo del banco no
    se puede ver en local (sin claves de Enable Banking).
- **Amex y Sabadell Gasto «de la mano» (04/12/2026, decisiones de Ricardo):**
  - Dinámica que explicó Ricardo: Sabadell Gasto paga los recibos de la casa y el cargo de la
    Amex (hacia el día 2). Por cada gasto de la Amex que no es compra o puntual, quien lo hizo
    traspasa el importe a Sabadell; las compras y puntuales las paga Casa.
  - Decidido: el gasto de la Amex es gasto **de Casa** (y el traspaso de la persona, gasto suyo
    por su banco); el recibo mensual deja de ser gasto. `getBalance` (Casa) suma todos los gastos
    de la Amex sin `purchase_id`: en su concepto de Casa o, sin él, en «Amex» de Casa (734 de 745
    no tienen concepto). Las compras del Súper con Amex siguen contando por Supermercado.
  - **Datos cambiados con permiso de Ricardo:** los 8 recibos de la Amex de mayo a diciembre de
    2026 (concepto «Amex», `flow = normal`) pasan a `card_settlement`, como los anteriores.
    Recibo frente a gastos apuntados por mes: no cuadran exacto (periodo 27→26 y Súper aparte)
    y en algunos meses (p. ej. octubre) faltan gastos de la Amex por apuntar.
  - (Sustituido el mismo día por la Casa simplificada.) Movimientos › Casa: tarjeta de control (`CasaControl`, datos en `getAmexControl`): saldo
    del banco; Amex del periodo en curso con gastado acumulado y, por persona, gastado /
    traspasado / pendiente de traspaso (marca `pending`, la de la pestaña Amex); lo de Casa;
    «Quedará después del cargo» (saldo − recibo anterior si aún no se cobró − periodo en curso
    + traspasos pendientes); comprobación del último recibo (cargo con «American Express» en la
    cuenta tras el cierre) frente a lo apuntado: «cuadra» o «faltan X € por apuntar».
  - Se probó usar los traspasos reales del banco («Traspaso Ricardo/Andrea») en vez de la marca:
    no sirve, porque con esos conceptos también se cubren otras cosas (Ricardo: 4.121 €
    traspasados frente a 1.565 € de Amex desde septiembre).
  - **Traspasos por casar (04/12/2026, petición de Ricardo):** en la tarjeta de control,
    `getTransferProposals` busca traspasos a Casa con concepto «Traspaso Ricardo/Andrea» de los
    últimos 60 días que aún no cubren ningún gasto, y `matchTransfers` (lib/calc/pagos.ts, pura)
    les busca gastos de la Amex de esa persona pendientes de traspaso que sumen exactamente su
    importe: uno solo o hasta 3 (los menos y los más cercanos; de 45 días antes a 3 después).
    «Marcar como traspasado» (`confirmTransferMatch`, revalida todo en el servidor) quita la
    marca y guarda el traspaso en `amex_expenses.transaction_id` (columna que ya existía, sin
    uso; clave foránea a `transactions.id`). Sin suma exacta no se propone nada.
  - Simulado con los datos reales (solo recuentos): de 41 traspasos de 60 días, 21 casarían con
    un solo gasto; con 4 gastos salían casualidades, por eso el máximo es 3. Hoy no hay ningún
    gasto pendiente de traspaso, así que no sale ninguna propuesta hasta que lleguen gastos nuevos.
  - Comprobado con propuestas simuladas (390 y 1440 px, claro y oscuro) y que el servidor rechaza
    ids que no son un traspaso a Casa. No se ha confirmado ninguna propuesta real.
- **Movimientos › Casa = Sabadell Gasto + Amex (03/12/2026, decisión de Ricardo):**
  - Lista: movimientos de `CASA_MAIN_ACCOUNT` («Sabadell Gasto», en `lib/labels.ts`) y todos
    los gastos de la Amex (`listAmexRows`, etiqueta «Amex» y «Paga <quien>»), porque la Amex se
    carga en esa cuenta. Filtro de cuenta: «Sabadell Gasto / Gastos de la Amex». Fuera Sabadell
    Ahorro y los gastos a mano de Casa. Ingresos, Gastos y Saldo del mes salen de la lista.
  - Tarjeta «Saldo actual · Sabadell Gasto» (`MainBalanceCard`), siempre (también con mes
    pasado): saldo real del banco con la conexión de quien la conectó (`casaMainBalance`). El
    enlace de otra persona no se ve por RLS, así que se lee con el cliente de servicio solo
    para esa cuenta y tras comprobar que la sesión ve Casa (autorizado por Ricardo; anotado en
    `lib/supabase/admin.ts`). Comprobado en local con la cuenta de prueba, que no hizo la
    conexión: encuentra el enlace (en local enseña «no configurada» por no haber claves).
  - La pestaña de la persona sigue con «Saldo en cuenta» (sus cuentas, solo saldo del banco).
  - **Aviso a Ricardo:** el recibo de la Amex traído del banco el 03/12 está con `flow = normal`
    y concepto «Amex» (los anteriores eran `card_settlement`); con la Amex en la lista, cuenta
    doble hasta que se cambie a «Liquidación de tarjeta». No se ha tocado el dato.
- **Saldo en cuenta en Movimientos (03/12/2026, petición de Ricardo):** bloque bajo las cifras,
  en Casa y la persona, con el mes actual o «Todos los meses» (con un mes pasado no sale).
  - Primera versión: último `transactions.balance` de los extractos, luego mezclado con el del
    banco. **Ricardo lo rechazó el mismo día:** enseñaba datos antiguos de extractos (p. ej.
    Sabadell Ahorro, de abril, que no está conectada) y, si el banco fallaba, volvía en silencio
    a ellos. Ahora solo se enseña el saldo **real** del banco.
  - `listBalanceAccounts`: cuentas del Balance (sin la Cuenta Raw), marcando las que **este
    usuario** tiene conectadas con permiso vigente (RLS de `bank_links`: cada uno ve las suyas).
  - `listBankBalances`: `/accounts/{uid}/balances` de Enable Banking con la IP y el navegador del
    usuario (sin el límite de 4 al día); saldo contable (ITBD, CLBD, XPCD) antes que el
    disponible (ITAV, CLAV); 5 minutos en memoria; tiempo máximo 15 s. Si falla, la cuenta trae
    el motivo, que se enseña en naranja sin cifra.
  - Llega como promesa al bloque (cliente) sin frenar la página: mientras, «Preguntando al
    banco…». Total sin préstamos, con «falta N cuentas» si alguna no se ha podido leer.
  - Cuentas sin conexión: «No la tienes conectada · Conectar →» (a Bancos). Andrea ve así las
    que conectó Ricardo, y al revés.
  - Comprobado en local (sin claves del banco) con respuestas simuladas: esperando, saldo leído
    y permiso caducado; claro y oscuro, 390 y 1440 px, sin errores. **Falta verlo con el banco
    real en producción.**
- **Rediseño minimalista (02/12/2026, petición de Ricardo):** propuesta con 3 paletas en
  https://claude.ai/artifact/C9VN4XvRSVhhc33gcynY3q; Ricardo eligió **«Grafito y lima»**.
  - Tokens nuevos en `globals.css` (y en la especificación, apartado 4): neutros grafito,
    `--accent` = tinta, más `--hl` (lima) y `--on-hl` para el campo de color (utilidades
    `bg-hl`, `text-on-hl`). El juego oscuro queda comentado, elegido pero sin activar.
    Contrastes comprobados: texto ≥ 4,5:1 y series ≥ 3:1. Dentro del campo lima no se usa
    verde/rojo (no llega a 4,5:1): la señal va en ▲/▼ y texto.
  - `.fc-float` ahora es plana (radio 20 px, sin borde ni sombra) en toda la app.
  - **Barra superior** (`components/layout/top-bar.tsx`) en lugar del menú lateral, la barra
    inferior y la cabecera del móvil (borrados; también el menú plegable y su script). En
    móvil, solo iconos y el «+» flotante (`AddFab`); el botón «Gasto» de Resumen/Súper se quitó
    por duplicado (queda «Ticket», encima del «+»). El asistente pasa a icono de la barra.
    El avatar (`user-avatar.tsx`) lleva a Ajustes.
  - **Resumen:** ahorro del mes en el campo lima (`savings-hero.tsx`, sustituye a
    «Adónde fue el dinero»), tira de 3 cifras (ingresos, gastos, ahorro del año), gráfico
    12 meses con el mes elegido resaltado ⅔ + «Este mes» ⅓ (presupuesto, Súper y Amex en una
    tarjeta), gasto por concepto con iconos en burbuja. Borrados `money-split` y `mini-bars`.
  - Iconos de la PWA regenerados (FC negro sobre lima).
  - **Resto de pantallas (mismo día):** las cifras de Movimientos y Supermercado van en una
    sola tarjeta (`StatGroup`, celdas separadas por línea fina) con el icono en burbuja;
    `SectionIcon` pasa a burbuja `--track` en todas las cabeceras; Ajustes y las tablas de
    Presupuesto llevan iconos. Flujo de dinero usaba colores sueltos de la paleta antigua:
    ahora tokens (Casa = lima; Ricardo y Andrea conservan azul y fucsia para distinguirlos).
  - **PDF y Word del asistente** (`lib/assistant/documents.ts`): títulos en tinta, cabecera
    de tablas en lima suave, líneas y pie en los grises de la paleta y, en el PDF, una barra
    lima bajo el título. Las cifras de las tablas llevan siempre punto de miles («1.150»).
  - **Modo oscuro activado (mismo día, petición de Ricardo).** Tokens oscuros en
    `[data-theme="dark"]` de `globals.css`. `THEME_SCRIPT` (`lib/theme.ts`, en el `<head>` de
    `app/layout.tsx`) pone `data-theme` antes de pintar: por defecto según el sistema (y
    cambia en vivo si cambia el sistema); en Ajustes › Apariencia (`theme-picker.tsx`) se
    elige Sistema / Claro / Oscuro, guardado en `localStorage` `fc-theme` (por navegador, no
    en la base de datos). No se usa `next-themes` (inyecta un `<script>` en un componente,
    que React 19 avisa por consola). Flujo de dinero: lienzo de React Flow con variables
    `--xy-*` enlazadas a los tokens y chips de Ricardo/Andrea con variante oscura.
    `themeColor` del navegador según el sistema. Comprobado con el sistema en oscuro: las
    11 pantallas a 390 y 1440 px sin errores ni desbordamiento; selector probado (cambia,
    se recuerda al recargar, «Sistema» sigue al sistema).
  - **Botón de modo oscuro en la barra superior** (`ThemeToggle` en `theme-picker.tsx`): luna
    en claro, sol en oscuro; alterna y guarda Claro u Oscuro (para volver a seguir al sistema,
    Ajustes › Apariencia › Sistema). El icono se elige con la variante `dark:` (sin leer nada
    en el servidor). Cabe en la barra del móvil a 390 px.
  - **Iconos animados (AnimateIcons, `@animateicons/react` 0.13.0):** `components/ui/animated-icon.tsx`
    elige la versión animada por el `displayName` del icono de lucide (cada icono importado
    de su propio fichero, nunca del índice, que cargaría los 999) y, si no la hay (`Bus`,
    `Scale`), deja el estático. Alias: `TriangleExclamationPoint` → triangle-alert y
    `RotateCcwClock` → history (nombres actuales de lucide-react para TriangleAlert y
    History). Se anima al pasar el ratón, enfocar o tocar el enlace, botón, fila o tarjeta
    que lo contiene (`[data-anim-scope]`, `a`, `button`, `li`, `section`). Puesto en el menú,
    los botones de la barra, las burbujas (`IconBubble`, `SectionIcon`, `StatCard`), los
    conceptos de gasto, la hucha del Resumen y Apariencia. Con «reducir movimiento» no se
    mueve (comprobado). **Ojo:** el icono animado es un `<div>`: no ponerlo dentro de un `<p>`
    (error de hidratación #418, visto en Ajustes y corregido).
  - **Cifras y gráficos animados (mismo día).** `AnimatedNumber` (`amount`, `percent`,
    `integer`): la primera vez cuenta desde 0 al entrar en pantalla (IntersectionObserver);
    si el valor cambia (otro mes o Balance) pasa del anterior al nuevo, sin volver a 0
    (comprobado: Casa → Ricardo). Los cambios de estado van en `requestAnimationFrame`
    (la regla de lint `set-state-in-effect` no deja hacerlo dentro del efecto). Ahora también
    en Movimientos, Supermercado, Presupuesto y las tarjetas Súper/Amex/Presupuesto del
    Resumen. `Delta` (▲/▼) aparece al acabar la cuenta (`.fc-fade-up`). Las barras
    `.fc-grow-x` se deslizan a su nuevo ancho al cambiar de mes (transición de `width`);
    también la barra del Presupuesto. Gráfico 12 meses: barras 0,7 s y después la línea de
    ahorro se dibuja (empieza a 0,55 s); minigráficas 0,65 s. Recharts ya respeta
    «reducir movimiento» (`isAnimationActive` = `auto`); las cifras y el CSS también.
  - Comprobado con la sesión de prueba: 7 pantallas a 390 y 1440 px sin errores ni
    desbordamiento; lint y build correctos.
- **Hoja anual de Balances a lo ancho (18/11/2026):** la página de Balances usa hasta 1840 px
  (`data-wide` + `has-[[data-wide]]` en `app-shell.tsx`; el resto sigue en 1240 px). Tabla más
  compacta: en 1440 px caben los 12 meses y el Total (también Andrea con Notas); en modo manual
  caben a partir de ~1600 px. Si no caben, la tabla va en su caja con scroll propio, cabecera
  de meses y columna de conceptos fijas, altura ajustada a la pantalla (la barra horizontal
  queda a la vista) y barra siempre visible (`.scrollbar-visible` en `globals.css`).
- **Ocultar fila (como en Excel):** icono de ojo junto a la papelera de cada concepto en
  Balances (tabla y móvil). Es el mismo «Ocultar» del menú «⋯»: solo para quien la oculta
  (`user_preferences`), sigue sumando, y se ven con «N filas ocultas · Mostrar».
- **Extractos y lo escrito a mano:** al pulsar «Importar», si algún movimiento cae en un
  concepto enlazado al banco y mes con importe escrito a mano, se listan esos casos y en cada
  uno se elige «Mantener lo escrito» (por defecto) o «Usar el extracto» (se borra lo escrito
  en esa celda tras importar). Decisión de Ricardo: uno por uno.
- **Columna «Notas» en el Balance de Andrea** (ordenador), a la derecha de Concepto: es el
  texto de periodicidad (`andrea_concepts.periodicity`), editable ahí mismo. La periodicidad
  pasa a ser texto libre también en «Editar…» (antes un desplegable de 4 valores, que borraba
  textos como «Día 20 c/trim»). "" = vaciado a propósito: ya no se recurre al texto antiguo
  de `andrea_periodicity`.
- **Script 11 ejecutado** (18/11/2026). Borrado probado con la sesión de Ricardo: un concepto
  de prueba con 1 € escrito pasó su importe a «Otros (Ahorro)»; se limpió después.
- **Borrar conceptos, decidido por Ricardo el 18/11/2026** (antes un concepto solo se
  archivaba): icono de papelera a la izquierda de cada concepto en Balances (tabla y móvil).
  Avisa de lo que tiene y adónde va; al confirmar, **todo lo asignado pasa a su «Otros»**:
  el «Otros…» de su mismo grupo; si no, el «Otros…» suelto del bloque (primero «Otros gastos»
  / «Otros ingresos» / «Otras inversiones»); si no hay, se crea (o se recupera si está
  archivado). Movimientos, gastos a mano y compras cambian de concepto; importes escritos y
  presupuesto se suman si el destino ya tiene ese mes; comentarios se juntan. Un subtotal
  se borra y sus conceptos quedan sueltos. Lo hace `fc_delete_concept` (**script 11**,
  SECURITY DEFINER, todo o nada, solo en los Balances del rol). Sin el script, la app avisa.
- **Gastos a mano: Balance + casilla Amex, decidido por Ricardo el 18/11/2026** (sustituye a
  «paga Andrea o Ricardo; va a Casa o al Balance de quien pagó»):
  - el formulario (lista de la Amex, ➕ y editar desde Movimientos) pide **Balance** (Casa ·
    Ricardo · Andrea), concepto de ese Balance y la casilla **Amex** (marcada por defecto en
    la lista de la Amex, sin marcar en el ➕). Sin Amex se sigue eligiendo medio de pago (los
    de quien apunta). Se mantiene «Pendiente de traspaso» y «Marcar como traspasados»;
  - ya no se pregunta «Pagado por». `paid_by` se rellena solo: con Amex, la persona del
    Balance (en Casa, quien apunta o el que ya tenía); sin Amex, quien apunta. En
    Supermercado se quitó también el selector (las compras antiguas conservan el suyo);
  - la lista de la Amex resume y filtra **por Balance** (el del concepto; sin concepto, el
    de quien pagó; compras del Súper y antiguos «otros», Casa) — `balanceOf` en
    `lib/calc/pagos.ts`, la misma regla que usa Movimientos;
  - Andrea recupera «Otros gastos» (gastos a mano) para poder apuntarle gastos; sus demás
    variables siguen archivados. Las compras del Súper con Amex siguen saliendo en la Amex;
  - probado con Ricardo (390 px): alta Amex en Andrea › Otros gastos (pendiente marcado),
    alta con ➕ sin Amex en Casa con Bankinter, ambos borrados; cifras de la Amex iguales
    antes y después.
- **Movimientos sustituye a Pagos, decidido por Ricardo el 18/11/2026** (cambio tras la fase 5;
  sustituye a la pantalla única de Pagos con selector, que duró unas horas):
  - menú: Resumen · Contabilidad (Balances, Presupuesto) · Supermercado · **Movimientos**.
    Movimientos ya no está dentro de Contabilidad y la sección Pagos desaparece;
  - `/movimientos`: pestañas **Casa · <persona> · Amex** (`?balance=personal`, `?ver=amex`;
    admin elige la persona con su selector, como en Balances) y botón **Extractos**
    (`/movimientos/extractos`, antes «Cargar extracto»). «Revisar» sigue en
    `/movimientos/revisar` (solo movimientos del banco);
  - Casa y la persona: **una sola lista** con los movimientos del banco y los gastos
    apuntados a mano (`amex_expenses` sin `purchase_id`), por fecha, con la etiqueta
    «A mano». Cada gasto a mano sale en una sola pestaña: la del Balance de su concepto; sin
    concepto, la de quien pagó («otros», en Casa). Los de la Amex salen además en la pestaña
    Amex. Filtros: «Cuenta» tiene «Gastos apuntados a mano»; «Ingresos» y «No cuentan» los
    ocultan. Tocar uno abre el formulario de siempre (el de la Amex si se pagó con ella);
  - el formulario de alta (➕) **se queda como estaba** (tarjetas del banco, efectivo y Amex),
    por decisión de Ricardo, aunque un pago con tarjeta del banco puede quedar también en el
    extracto;
  - redirecciones en `next.config.ts`: `/contabilidad/movimientos/*`, `/pagos`,
    `/pagos/amex`, `/pagos/personales`. El origen «pagos» de los conceptos se llama ahora
    «Gastos apuntados a mano»;
  - el «+ Nuevo» medio de pago se crea para la persona del formulario (no la de la cookie);
  - probado (18/11/2026) con Ricardo (390 y 1440 px) y admin (390 px): Ricardo noviembre
    5 a mano / 392,45 €, Andrea 16 a mano (como en Pagos); alta con ➕ en Casa, abrir desde la
    lista y borrar, sin errores ni scroll horizontal.
- **Pagos, decidido por Ricardo el 18/11/2026** (fase 4):
  - paga siempre **Andrea o Ricardo**; «otros» solo se conserva en los gastos antiguos (al
    editarlos se puede dejar, y entonces van a Casa). En Supermercado con Amex, «Pagado por»
    es Andrea o Ricardo (por defecto quien ha entrado);
  - el gasto va al Balance de quien pagó **o a Casa**. Si Ricardo apunta algo que pagó
    Andrea, va al Balance de Andrea aunque él no lo vea: los nombres de los conceptos de Pagos
    de todos salen de la función `fc_pagos_concepts()` (script 08);
  - concepto obligatorio: se sugiere por gastos parecidos ya clasificados (misma regla que al
    cargar extractos); si no hay, «Otros gastos» de ese Balance. Casa no tiene ninguno: la app
    lo crea (enlazado, origen Pagos) la primera vez que se guarda un gasto en Casa;
  - «Pendiente de traspaso» se marca por defecto si el gasto va a un Balance personal y no
    si va a Casa (se puede cambiar).
- **Balances, detalles de la entrega 1:**
  - lo escrito a mano (`andrea_balance`) cuenta en cualquier mes, también futuros, como en
    producción; lo automático, solo hasta el mes en curso;
  - `andrea_balance` se casa con el concepto por `concept_id` o, si falta, por nombre dentro
    del Balance. Si queda algún importe sin concepto, la pantalla lo avisa (no suma);
  - Pagos: no cuentan los gastos con `purchase_id` (ya cuentan en Supermercado). Las compras
    de Supermercado sin concepto van a «Compra» de Casa;
  - desvío = real − presupuesto solo donde hay presupuesto y el mes ha empezado; en Gastos,
    negativo es bueno. Hoy `monthly_budgets` está vacía: Presupuesto y Desvío salen «—»;
  - hoja anual de ordenador redondeada al euro (13 columnas no caben con céntimos); el
    importe exacto va en el `title`. Móvil con 2 decimales;
  - conceptos archivados solo aparecen si tienen algún importe en el año.
- **Balances, entrega 2:**
  - quitar un importe a mano o un comentario borra su fila (`andrea_balance` /
    `andrea_comments`). Un concepto se archiva o, desde el 18/11/2026, se borra (ver
    «Borrar conceptos»);
  - renombrar cambia también `concept` (y pone `concept_id`) en importes y comentarios;
  - orden compartido en `andrea_concepts.sort_order` (se renumera de 10 en 10 al mover);
    filas ocultas por usuario en `user_preferences` (`key = 'balance_hidden'`,
    `value = {owner: [ids]}`); siguen sumando, como en producción;
  - periodicidad en `andrea_concepts.periodicity`; si está vacía se muestra la de
    `andrea_periodicity` (por nombre);
  - «rellenar año» solo para conceptos manuales: escribe el importe en los 12 meses;
  - las celdas se escriben buscando la fila existente (por `concept_id` o nombre) y
    actualizándola; si no hay, se inserta. No se usa upsert para no depender de índices únicos.
- **Supermercado:** datos (18/11/2026): 160 compras (dic. 2024 – oct. 2026), 496 líneas, todas
  con `catId`; ninguna pagada con Amex; ya no hay años «0026». Una compra tiene un total
  distinto de la suma de sus líneas: el gasto del mes usa el total y el detalle lo avisa. Las
  medias por categoría usan las líneas. Con Cache Components, la página lee la sesión antes
  de la hora (`new Date()` necesita un acceso dinámico previo).
- **Balance de Andrea en producción** (`dashboard-rqs.vercel.app/js/andrea.js`): todo manual.
  Importes de `andrea_balance` por nombre de concepto y mes (en positivo), conceptos fijos en
  el código + `andrea_concepts`; resultado = ingresos − gastos − ahorro; las filas ocultas
  suman; orden, ocultos, renombres y borrados de conceptos fijos solo en `localStorage`.
- **Datos (18/11/2026):** ningún gasto de `amex_expenses` ni compra de `supermarket_purchases`
  tiene `concept_id`; `andrea_balance`, `andrea_comments` y `andrea_periodicity` no tienen
  filas visibles para `ricardo` (serán de Andrea). El catálogo de Ricardo tiene sus conceptos.
- **Importación:**
  - el archivo se lee en el navegador (`lib/import/parse-file.ts`, SheetJS 0.20.3 desde el
    CDN oficial; la de npm tiene CVE);
  - duplicado = `import_hash` existente **o** ya hay en la cuenta tantos movimientos con la
    clave fecha|importe|descripción normalizada como apariciones lleva el archivo (también con
    la lectura «antigua» de los CSV UTF-8 mal decodificados);
  - hash nuevo = sha256(cuenta|fecha|importe|descripción normalizada), como dice la
    especificación, más `|n` desde la 2.ª fila idéntica del archivo (decisión de Ricardo);
  - plantillas: se leen letras y nombres, y se guardan en **letras** (las entiende producción);
  - concepto sugerido: misma descripción normalizada, o similitud de palabras ≥ 0,6;
  - máximo 3.000 filas por archivo.
- Comprobado con el extracto real de Sabadell (formato .xls binario): las 219 filas dan la
  misma clave de duplicado que la lectura de producción.
- **Bancos con Enable Banking (26/11/2026, petición de Ricardo):** solo **movimientos** y solo
  **con botón** (nada automático, sin saldos).
  - `/movimientos/bancos`: «Ir al banco» → permiso en la web del banco (hasta 180 días) →
    vuelta a `/api/banco/callback` → cada cuenta del banco se asigna a una cuenta de la app.
  - En Extractos, una cuenta conectada muestra «Traer del banco»: trae los movimientos
    contabilizados (BOOK, en euros) **desde el último día que ya tiene la cuenta, incluido**
    (la primera vez, 89 días) y los pasa por la misma vista previa que un archivo
    (duplicados, concepto sugerido, choques con lo escrito a mano).
  - **Botón «Traer del banco» en Movimientos (30/11/2026, petición de Ricardo):** junto a
    Extractos, visible solo si el usuario tiene alguna cuenta conectada con permiso vigente.
    Trae de una vez **todas** sus cuentas conectadas (Casa y la persona) con la misma lógica
    que Extractos (desde el último día guardado, mismos duplicados) y **guarda sin vista
    previa**, con el concepto sugerido (exacto o parecido); el resto queda «sin concepto» para
    Revisar. Lo escrito a mano en Balances **no se toca** (se avisa de cuántos caen en esos
    meses). Resultado por cuenta en un aviso; si una cuenta falla, las demás siguen.
    Acción `syncAllBanks` en `app/(app)/movimientos/actions.ts`; botón en
    `components/movimientos/bank-sync-button.tsx`. En local no aparece (las claves de Enable
    Banking solo están en Vercel). No se ha pulsado en pruebas (importaría datos reales).
  - El banco y el extracto describen distinto: el día de corte, un movimiento con el mismo
    importe que uno ya guardado ese día se da por duplicado. No mezclar archivo y banco en
    fechas que se solapen.
  - Tablas `bank_sessions` y `bank_links` (script 17), RLS por `user_id = auth.uid()`:
    quien conecta un banco es quien trae sus movimientos. Del IBAN solo se guardan los
    últimos 4 dígitos.
  - Claves solo en el servidor: `ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY` (el .pem;
    admite `\n`) y, opcional, `ENABLE_BANKING_REDIRECT_URL`. JWT RS256 de 1 h firmado en
    `lib/banking/enable-banking.ts`; se envían IP y navegador del usuario (Psu-*) para no
    gastar el límite de 4 consultas diarias.
- **Fuera la pantalla de Extractos (30/11/2026, petición de Ricardo):** con la conexión al
  banco ya no hace falta cargar archivos. Se borraron `/movimientos/extractos`, el asistente
  de importación (`import-wizard.tsx`), la lectura de archivos (`lib/import/parse-file.ts`) y
  la dependencia SheetJS (`xlsx`), y las acciones que solo usaba (vista previa, plantillas,
  guardar extracto). La URL antigua redirige a `/movimientos`. Las plantillas de
  `import_templates` siguen en la base de datos sin tocar (`getTemplate`/`saveTemplate` quedan
  en `lib/data/imports.ts` sin uso). Movimientos tiene ahora en la cabecera «Traer del banco»
  y enlaces a **Bancos** y **Cuentas** (solo icono en móvil). Una cuenta sin conexión al banco
  ya no tiene forma de recibir movimientos salvo los gastos a mano.
- **Mes en Movimientos como desplegable (30/11/2026):** el mismo `MonthSelect` de Resumen
  (desde enero de hace dos años) en las pestañas Casa, persona y Amex. `MonthSelect` admite
  `className` para el ancho (en Casa/persona ocupa todo el ancho en móvil).
- **Buscador y filtros de Movimientos (30/11/2026, petición de Ricardo):** antes solo
  buscaban dentro del mes elegido y exigían el texto seguido y con acentos. Ahora:
  - al escribir en el buscador o elegir un filtro, el mes pasa a **«Todos los meses»**
    (`?mes=todos`, opción nueva del desplegable; se puede volver a un mes concreto); al
    «Quitar filtros», vuelve al mes actual. Amex sigue yendo por mes;
  - cada palabra se busca por separado, en cualquier orden, como parte de una palabra y sin
    distinguir mayúsculas ni acentos (`lib/search.ts`). En la base de datos se preselecciona
    con un ILIKE amplio por palabra (vocales y «n» valen por cualquier letra) y el filtro
    exacto se hace después;
  - **páginas de 50** (Casa y la persona, con mes o con todos): abajo, números de página
    (`components/movimientos/pagination.tsx`; con más de 5, «1 … actual±1 … última») y
    «51–100 de N». `?pagina=`; cambiar un filtro, el mes o la pestaña vuelve a la primera.
    Los totales cuentan todas las páginas. Los días de otros años llevan el año.
- **Aprendizaje de conceptos (30/11/2026, petición de Ricardo; «antes de asignar, pregunta»):**
  nada se asigna sin confirmar. La clave es la descripción sin números (`similarityKey`).
  - Al poner un concepto a un movimiento se pregunta por los parecidos: «No, solo este»,
    «Solo los sin concepto (N)» (si también hay con otro concepto) o «Aplicar a N».
  - «Traer del banco» guarda lo nuevo **sin concepto** y después abre «N conceptos aprendidos
    para revisar»: los sin concepto (nuevos y antiguos) cuya clave ya tiene concepto (el del
    movimiento más reciente), todos marcados; se desmarcan los que no, y «Asignar»
    (`applyProposals`, solo a los que siguen sin concepto; lo escrito a mano no se toca).
    Propuestas en `proposeConcepts` (solo lectura).
  - Se quitó la similitud aproximada (≥ 0,6) al traer del banco: con «COMPRA TARJ. …» proponía
    Netflix para Amazon o Cecotec. Sigue en Revisar y en el alta de gastos, donde solo rellena.
  - Comprobado con la sesión de `ricardo` (solo lectura; en local no hay claves del banco y la
    cuenta de prueba no tiene bancos conectados, así que se quitó a mano el corte un momento):
    81 propuestas, todas de Ricardo; 390 y 1440 px sin errores. No se pulsó «Asignar».
- **Liquidaciones de la Amex ocultas (30/11/2026, decisión de Ricardo):** los movimientos con
  `flow = 'card_settlement'` (12 en Casa, el pago mensual de la Amex desde Sabadell; ninguno con
  concepto) no salen en la lista de Movimientos salvo con el filtro «No cuentan». Las cifras no
  cambian (ya no contaban). Los traspasos internos (`internal_transfer`) siguen viéndose.
- **Movimientos con el aspecto de Resumen (30/11/2026, petición de Ricardo):** en Casa y la
  persona, fila de 4 tarjetas `StatCard` (Ingresos, Gastos, Saldo y Sin concepto con «Revisar →»;
  nota con el periodo y «con filtros») en lugar de la línea de totales y el aviso suelto; el
  buscador y los filtros van en una sección `fc-float` con cabecera de icono, periodo y número
  de movimientos. En Amex, el mes va a la derecha de las pestañas (como en Casa y Resumen).
- **Asistente con IA (01/12/2026, petición de Ricardo; script 20 ejecutado por Ricardo el mismo día).**
  Decisiones de Ricardo: panel flotante en todas las pantallas; propone presupuestos y solo se
  guardan al pulsar «Aplicar»; conversaciones guardadas; se ejecuta en el servidor de la app
  (Messages API), no en Managed Agents.
  - Panel lateral (`components/asistente/assistant.tsx`): botón «Asistente» abajo a la derecha
    en ordenador; icono ✦ junto a Ajustes en la cabecera del móvil (en el móvil, abajo a la
    derecha ya están las píldoras Gasto/Ticket). El chat vive en el proveedor: cerrar el panel
    no lo pierde. Sugerencias de inicio, historial (abrir y borrar), «Nueva conversación».
    `lg:pb-24` en el `main` para que el botón no tape el final de las páginas.
  - `POST /api/asistente` (ruta, por el streaming; `maxDuration` 300): una línea JSON por
    evento (texto, estado «Buscando movimientos…», propuesta, fin o error). Bucle con
    herramientas en `lib/assistant/chat.ts`: claude-opus-5-5, esfuerzo medio, caché de prompt,
    respaldo de modelo si rechaza, como mucho 12 pasos. Se le dice la pantalla y el Balance
    que se está mirando.
  - Herramientas (`lib/assistant/tools.ts`), todas por `lib/data` con la sesión de quien
    pregunta y solo los Balances de su rol: `hoja_balance`, `resumen_mes`, `presupuesto_mes`,
    `buscar_movimientos` (filtros de `listTransactions`; se añadieron `from`/`to` a
    `TxFilters`), `supermercado_mes` y `proponer_presupuesto` (no guarda: valida los conceptos
    de Gastos e Inversión y pinta una tarjeta con Ahora/Propuesto y «Aplicar», que llama a
    `applyBudgetProposal` → `setBudgets`).
  - Script 20: tabla `assistant_conversations` (mensajes de la API en jsonb, RLS solo el
    propio usuario). Sin el script, el asistente funciona pero no guarda (aviso en el panel;
    el historial de la conversación abierta lo lleva el navegador).
  - Probado en local (sesión de `ricardo`, 390 y 1440 px, sin errores ni desbordamiento):
    gasto del mes en Casa (12 s), propuesta de presupuesto de Casa con 12 conceptos (17 s),
    media de Supermercado y mes de más gasto en el Balance personal. **No se pulsó «Aplicar»**
    (Presupuesto de Casa sigue vacío).
    La clave `ANTHROPIC_API_KEY` ya está en Vercel (la usa la lectura de tickets).
  - Tras el script 20 (01/12/2026, 1440 px): la conversación se guarda (sin aviso), sale en el
    historial, se reabre con sus mensajes, una pregunta de seguimiento usa el contexto anterior
    y borrarla la quita de la lista. La conversación de prueba se borró. Sin errores.
  - **Archivos adjuntos (01/12/2026, petición de Ricardo).** Clip junto al cuadro de texto
    (o arrastrar al panel en ordenador): fotos y capturas, PDF (facturas, extractos), CSV y
    texto; hasta 5 por mensaje y 4 MB cada uno (límite de Vercel). Las fotos se reducen en el
    navegador (`lib/image.ts`, compartido con el ticket del Súper). `POST /api/asistente/archivo`
    los sube a la **Files API** de Claude con el nombre `<userId>__archivo` y la conversación
    guarda solo el `file_id` (antes de cada adjunto, un texto «(Archivo adjunto: nombre)» con el
    que se pintan los chips al reabrir). Al preguntar se comprueba que cada archivo es de quien
    pregunta. Los CSV en Windows-1252 (bancos) se pasan a UTF-8. Quitar un chip borra el archivo; borrar la conversación borra sus
    archivos en Anthropic. Probado con ficheros inventados (factura PDF, foto de ticket y CSV en
    Windows-1252), 1440 y 390 px: totales leídos bien, chips al reabrir, Excel rechazado, sin
    desbordamiento; tras borrar, 0 archivos de prueba en Anthropic.
  - **Excel (.xlsx, .xls, .ods; 01/12/2026, petición de Ricardo).** Vuelve la dependencia
    `xlsx` (SheetJS 0.20.3 desde cdn.sheetjs.com, la versión sin los fallos de la de npm). En el
    servidor cada hoja pasa a CSV con «;» (`## Hoja: nombre`, máx. 20.000 filas por hoja) y se
    sube como texto; los .xls de bancos que son una tabla HTML se decodifican antes (UTF-8 o
    Windows-1252). Sin fórmulas ni HTML de celdas. Numbers no se admite (aviso). Probado a
    390 px con un .xlsx de 2 hojas, un .xls binario (BIFF8) y un .xls HTML en Windows-1252, todos
    inventados: hojas y sumas correctas, tildes bien; tras borrar, 0 archivos en Anthropic.
  - **Fallo «No se pudo responder» (01/12/2026, arreglado).** La API devolvía 400 «Invalid
    `signature` in `thinking` block … The `system` prompt differs»: con claude-opus-5-5 el
    razonamiento de cada respuesta queda atado al `system`, las herramientas y los mensajes
    anteriores exactos. Al cambiar las instrucciones (adjuntos, Excel) las conversaciones ya
    empezadas fallaban, y la fecha de hoy dentro de `system` las habría roto todas al cambiar de
    día. Ahora: `system` fijo; la fecha, quién pregunta, los Balances y la pantalla van en un
    bloque «(Contexto: …)» de cada mensaje (no se pinta); y `thinking.block_binding.
    prefix_mismatch_behavior = "drop_block"` (beta `thinking-binding-controls-2026-08-01`), para
    que si una versión nueva cambia las instrucciones se descarte el razonamiento antiguo en vez
    de fallar. **Regla:** nada que cambie por petición en `system` ni en las herramientas, y el
    historial solo se amplía (nunca reescribir mensajes anteriores). Probado: conversación
    empezada, `system` cambiado a mano y pregunta de seguimiento → responde bien.
- **App instalable en el iPhone (PWA, 01/12/2026, petición de Ricardo).** Sin App Store (habría
  exigido cuenta de desarrollador de Apple, Xcode y revisión). `app/manifest.ts` (nombre
  «Finanzas Casa», bajo el icono «Finanzas», abre en `/resumen`, `standalone`, colores de los
  tokens), `app/apple-icon.png` (180 px) y `public/icons/` (192, 512 y 512 «maskable»), con el
  monograma FC del logo (Manrope 800, blanco sobre `--accent`). En `layout.tsx`: `appleWebApp`
  (pantalla completa, barra de estado clara) y la etiqueta antigua `apple-mobile-web-app-capable`.
  El proxy deja pasar `manifest.webmanifest` sin sesión (los PNG ya pasaban). La interfaz ya
  respetaba la muesca y la barra de inicio (`viewportFit: cover` y `env(safe-area-inset-*)`).
  Sin service worker: la app necesita conexión para todo. **Avisos:** la app instalada guarda su
  propia sesión (hay que entrar una vez dentro de ella); conectar o renovar un banco desde la
  app instalada puede volver del banco a Safari sin sesión: en ese caso, hacerlo desde Safari.
  Comprobado: manifiesto, iconos y etiquetas servidos sin sesión; Resumen, Movimientos y Súper
  a 390 y 1440 px sin errores ni desbordamiento.
- **Supermercado: recibos del correo (01/12/2026, petición de Ricardo; PENDIENTE la contraseña).**
  Botón «Recibos del correo» junto a «Nueva compra». `GET /api/supermercado/correo?dias=90|400`
  entra por IMAP en el Gmail de Ricardo (`lib/mail/receipts.ts`, `imapflow` + `mailparser`, buzón
  «Todos» en solo lectura, como mucho 25 correos) con una **contraseña de aplicación** de Google:
  variables `GMAIL_IMAP_USER` y `GMAIL_IMAP_APP_PASSWORD` (Vercel y `.env.local`). Solo busca los
  asuntos de `RECEIPT_SEARCHES` (hoy `subject:"Recibo de Cobardes y Gallinas"`; añadir ahí otras
  tiendas). Cada correo se pasa a texto y lo lee Claude (`readReceiptText` en
  `lib/supermarket/ticket.ts`: mismo formato que la foto del ticket; fecha de la compra, no la del
  reenvío; propina como línea en «otros»). Marca «Ya está» si hay una compra con el mismo total
  (±1 día). «Añadir» abre el editor ya relleno; no se guarda nada sin pulsar Guardar. Las compras
  pueden llevar ahora líneas leídas **sin foto** (`ticket.path = null`; en el historial, «Recibo
  del correo»). Sin cambios de esquema. Probado en local con un recibo inventado reenviado (fecha,
  tarjeta, categorías y total bien), la ventana con un recibo y un error, el editor relleno, guardar
  sin foto, el aviso de «sin configurar» y la marca «Ya está». La compra de prueba se borró
  el 02/12/2026. Contraseña de aplicación puesta en Vercel y búsqueda real comprobada (02/12/2026);
  importados los recibos de 2025 y 2026 que faltaban (24 en total, todos en compras).
- **Asistente: crea Excel, Word y PDF (02/12/2026, petición de Ricardo):** herramienta
  `crear_archivo` (`lib/assistant/documents.ts`): Claude manda el contenido (Excel: hojas de filas,
  importes como número con formato `#,##0.00`; Word/PDF: título, subtítulos, párrafos, listas y
  tablas, `**negrita**`) y el servidor construye el archivo con SheetJS, `docx` 9.15.4 y `pdfmake`
  0.3.14 (fuentes Roboto desde su copia incluida; sin acceso a disco ni URLs; en
  `serverExternalPackages`). **No se guarda el archivo:** en el chat sale una tarjeta «Descargar»
  que llama a `/api/asistente/descarga?c=<conversación>&t=<id de la llamada>`, que lo vuelve a
  construir con lo que quedó en la conversación (solo su dueño, por RLS). Sin cambios de esquema.
  Probado en local (Excel, PDF y Word del gasto por concepto, reabrir la conversación, id
  inexistente 404, sin sesión → login; 390 y 1440 px); conversación de prueba borrada.
- **Recibos del correo automáticos (02/12/2026, petición de Ricardo):** se quita el botón (y la
  ruta `/api/supermercado/correo`); ahora una **tarea diaria de Vercel** (`vercel.json`, avisos a
  las 19:00 y 20:00 UTC; solo trabaja el que cae a las **21 en Madrid**) llama a
  `/api/cron/recibos` (hoy `/api/cron/diario`, ver Amex desde Sumanza), que busca los recibos de los **últimos 30 días**, los lee con Claude y
  **guarda directamente** los que no estén (misma fecha ±1 día y total; decisión de Ricardo). No se
  guarda un recibo que no se lea bien o cuyas líneas no sumen el total (queda en el log de Vercel).
  Se guardan a nombre del usuario cuyo correo es `GMAIL_IMAP_USER`, forma de pago la leída (por
  defecto tarjeta). **Excepción autorizada por Ricardo:** la ruta no tiene sesión (pública en el
  proxy, solo responde con `Authorization: Bearer CRON_SECRET`) y escribe con
  `SUPABASE_SERVICE_ROLE_KEY` (`lib/supabase/admin.ts`, solo para esto; datos en
  `lib/data/email-receipts.ts`). `CRON_SECRET` puesto en Vercel por Ricardo (02/12/2026).
  **Pendiente:** comprobar la primera ejecución (02/12/2026, 21:00).
- **Amex desde Sumanza (02/12/2026, petición de Ricardo):** Sumanza (Wealth Reader, S.L.; antes
  ALL WR) agrega las dos Platinum (titular Andrea y Ricardo). API de solo lectura
  `https://app.sumanza.com/api/v1/wealth/ext` (`GET /movements?kind=cards&from=…`, clave `wrk_…`
  con permiso `wealth:read` en `SUMANZA_API_KEY`; documentación en
  https://app.sumanza.com/es/docs/api/). Historial disponible desde el 05/09/2026.
  - La tarea diaria pasa a `/api/cron/diario` (mismos avisos de `vercel.json`): primero los
    recibos del correo y después la Amex (`lib/amex/import.ts`, cliente `lib/amex/sumanza.ts`,
    datos `lib/data/amex-import.ts`). `?ahora=1` fuerza, `?solo=recibos|amex` hace una parte.
  - Decisiones de Ricardo: automático cada día; **solo añade lo que falta** (mismo `import_hash`
    `sz:<uuid>` o un gasto Amex con el mismo importe a ±3 días, incluidas las compras del Súper
    con Amex); nunca cambia ni borra nada; **sin concepto**, `pending = true`, `paid_by` = titular
    de la tarjeta, `wallet = 'amex'`. Los abonos no se guardan: el recibo mensual («RECIBO
    ENVIADO A SU BANCO») ya está en el banco y las devoluciones salen en el log para apuntarlas
    a mano (la app no tiene importes negativos en `amex_expenses`).
  - **Empieza el 01/12/2026** (`START`): hasta noviembre se apuntaban a mano, a veces juntos o
    redondeados (p. ej. 2 × 8 € como 16 €), y saldrían repetidos. Noviembre: de 31 cargos sin
    pareja exacta, Ricardo aprobó añadir 19 (995,71 €), guardados el 02/12/2026 como los
    automáticos (`sz:<uuid>`). Los otros 12 ya estaban apuntados a mano con otro importe o juntos
    (Supercor, Casa Barre, Tu Tienda Salud, Amazon, Aesop) o son dudosos (Amazon 22/11, Uber
    28–29/11) y no se añadieron.
  - Usuario dueño de las filas: `SUMANZA_USER_EMAIL` o, si falta, `GMAIL_IMAP_USER`. Misma
    excepción sin sesión (clave de servicio) que los recibos, autorizada por Ricardo.
  - Visto al comparar: en noviembre hay 7 compras del Súper con Amex apuntadas **dos veces** en
    la lista de la Amex (la de la compra y otra a mano): Aldi, Costco y Cobardes y Gallinas.
    Borradas las 7 de mano el 02/12/2026 a petición de Ricardo (315,74 €); quedan las de la
    compra, con concepto. La del 28/11 (57,14 €) estaba pendiente; la de la compra no.
  - `SUMANZA_API_KEY` puesta en Vercel por Ricardo (02/12/2026).
  - **Pestaña Amex en directo (02/12/2026, petición de Ricardo):** la lista del mes sale de la
    API de Sumanza (`getAmexLive` en `lib/data/amex-live.ts`) y cada cargo se enlaza con su gasto
    guardado (`linkAmex` en `lib/amex/link.ts`: primero `sz:<uuid>`, si no mismo importe a ±3
    días, mirando también los 3 días de los meses vecinos). Cada fila: descripción del banco,
    tarjeta («Andrea ····1020»), quién paga, concepto y estado. Estados nuevos: **SIN APUNTAR**
    (está en Sumanza y no en la app: al pulsarlo se puede añadir, `addSumanzaCharge`, que lo
    vuelve a leer de Sumanza en el servidor), **SOLO EN LA APP** (apuntado a mano y sin cargo
    igual) y **ABONO** (recibo mensual, solo informativo). Datos clave, pendientes y cuadre
    siguen saliendo de lo guardado. Si Sumanza falla, aviso y lista de lo guardado.
  - **Fallo en producción corregido (02/12/2026):** la lista salía siempre de lo guardado porque
    el `try/catch` de `getAmexLive` capturaba la señal interna de Next al preparar la página
    («During prerendering, `connection()` rejects…»). Ahora llama a `unstable_rethrow` primero.
    En `next dev` no se ve: probar con `npm run build && npx next start`.
  - **Tabla central del registro (02/12/2026, petición de Ricardo):** en ordenador, la lista ocupa
    todo el ancho debajo de los datos clave. Columnas (Ricardo, 02/12/2026): **Fecha (dd/mm/aaaa),
    Descripción, Importe (con signo, como Sumanza) y Titular (solo el nombre: Ricardo, Andrea; en los gastos solo en la app, quién paga)**; el resto de campos de Sumanza se
    quitó (casi todos venían vacíos). Lo de la app (quién paga, concepto, SIN APUNTAR,
    PENDIENTE…) va en pequeño debajo de la descripción. En el móvil sigue la lista por días. Los gastos «solo en la app» (p. ej. los de diciembre
    mientras Sumanza aún no trae cargos del mes) muestran su fecha, descripción, importe (en
    negativo, como Sumanza) y moneda en vez de «—».
  - **Nuevo gasto** ya no ocupa un bloque: botón flotante «+ Amex» abajo a la derecha (en
    ordenador, encima del de Asistente) que abre el formulario en una ventana.
  - **Gastado y traspasado a Casa (02/12/2026, petición de Ricardo):** tarjeta en la pestaña
    Amex, debajo del cuadre. Por persona y por **periodo de la Amex (del 27 al 26)**, decisión de
    Ricardo: gastado con la Amex (lista de la app, «Lo paga», igual que el cuadre) frente a lo traspasado a la cuenta de Casa (movimientos de Casa, `flow =
    'normal'`, con concepto **«Traspaso Ricardo» / «Traspaso Andrea»**; las «Transferencia
    periódica …» llevan otro concepto y quedan fuera). Diseño (rehecho a petición de Ricardo):
    un bloque por persona con barras de gastado y traspasado a la misma escala y una etiqueta
    «▲ … de más» / «▼ … por traspasar» / «✓ Cuadrado»; abajo, «Entre los dos».
  - **Disposición de la pestaña Amex en ordenador (02/12/2026, Ricardo):** dos columnas iguales;
    arriba «Gastado en el mes» | «Gastado y traspasado a Casa»; debajo «Pendiente de traspaso» |
    «Cuadre del periodo»; y la tabla de Sumanza a todo el ancho. En el móvil, el mismo orden.
    Depende de los nombres de esos dos conceptos (`TRANSFER_CONCEPTS` en `lib/data/pagos.ts`)
    y de que los traspasos del extracto tengan el concepto puesto. Comprobado con noviembre.
- **Cuentas a mano (26/11/2026, petición de Ricardo):** `/movimientos/cuentas` (enlace desde
  Extractos) para añadir y quitar cuentas de Casa y de la persona. Al quitar una cuenta con
  movimientos, **no se borran**: pasan a otra cuenta del mismo Balance o, por defecto, a la
  **«Cuenta Raw»** del Balance (se crea sola). Después se borra la cuenta, ya vacía, con su
  plantilla y su enlace con el banco. Los Balances no cambian (van por concepto, no por cuenta).
  Script 19 (sustituye al 18): quita `household_accounts` y `household_transactions`
  (políticas anteriores con `USING (true)` que dejaban a cualquier usuario leer y escribir
  cuentas y movimientos de cualquier Balance y anulaban el script 04), permite quitar cuentas
  de tus Balances y añade una política RESTRICTIVA: nunca se borra una cuenta con
  movimientos (borrar una cuenta borra sus movimientos en cascada).

## 6. Cómo probar

- `npm run dev` → http://localhost:3000. Producción local: `npm run build && PORT=3100 npm start`.
- GitHub CLI: instalado con Homebrew y autenticado localmente (`gh auth status`, 18/11/2026).
- **Credenciales de prueba:** `.env.test.local` (git lo ignora) con `FC_TEST_EMAIL` y
  `FC_TEST_PASSWORD`. Los valores pueden llevar espacios en los extremos: hay que quitarlos
  al leerlos. Nunca mostrar su contenido.
- Las capturas se hicieron con Playwright instalado en un directorio temporal (no forma
  parte del proyecto). Para volver a usarlo: `npm i playwright` en una carpeta aparte y
  `npx playwright install chromium`.
- Para revisar la maqueta sin datos, se crearon rutas temporales `app/zz-preview/*` con datos
  inventados, añadiendo `/zz-preview` a `PUBLIC_PATHS` en `lib/supabase/proxy.ts`. **Hay que
  borrarlas y restaurar el proxy antes de cada commit.**
- Con Cache Components, `usePathname()` fuera de `<Suspense>` rompe el build en rutas
  dinámicas; las rutas actuales son estáticas.

## 7. Mapa del código

```
app/login, app/sin-acceso              públicas / sin rol
app/(app)/layout.tsx                   carcasa (barra superior y «+» flotante)
app/(app)/resumen                      Paso 2
app/(app)/movimientos                  banco + gastos a mano + Amex (+ bancos/, cuentas/, revisar/,
                                       actions.ts, pagos-actions.ts)
app/(app)/contabilidad                 Balances y Presupuesto
app/(app)/supermercado                 Supermercado
lib/assistant/                         asistente con IA (chat, herramientas, acciones)
app/api/asistente                      ruta del chat (streaming, conversaciones)
lib/data/                              ÚNICO acceso a datos (session, summary, transactions,
                                       concepts, accounts, imports, query)
lib/calc/summary.ts                    reglas del apartado 6 (puras)
lib/import/                            normalize, suggest, hash (servidor)
lib/balance.ts, lib/labels.ts          roles, Balances, etiquetas compartidas
supabase/sql/                          scripts para que Ricardo los revise y ejecute
```

- **Estilo Apple (14/12/2026):** Ricardo aprobó el dashboard de prueba y pidió pasarlo a la app. Colores del sistema de Apple (fondo `#F2F2F7`, azul `#0071E3` en el botón principal, verde/naranja/rojo/índigo de Apple en sus variantes legibles), letra del sistema con Manrope de respaldo, tarjetas tipo widget (radio 22 px, sombra suave), menú como control segmentado y barra translúcida. Claro y oscuro comprobados a 390 y 1440 px. Anillos de presupuesto pasados a cada Balance (`components/balances/budget-rings.tsx`): los tres grupos o conceptos con más presupuesto. Barras de gastos por mes tipo Salud al lado de los anillos (`components/balances/month-bars.tsx`, con elementos HTML para que la letra no se encoja en el móvil). Lista agrupada de iOS en «Gastos imputados» y «Otros gastos» de la pantalla Amex (15/12/2026). Ya está todo el dashboard de prueba pasado a la app. Ojo: tras cambiar tokens en `globals.css`, compilar con `.next` borrado (la caché dejó sin generar las clases nuevas).
- **Botón «Actualizar» (16/12/2026):** en la barra de arriba (`components/layout/refresh-button.tsx` → `app/(app)/refresh-actions.ts`). Trae ya los movimientos nuevos de los bancos de los tres Balances (como «Traer del banco») y los cargos nuevos de la Amex de Sumanza (últimos 30 días, como la importación de la noche) y vuelve a pintar la pantalla (saldo y deuda en directo). En el móvil sustituye al botón de modo oscuro, que sigue en Ajustes › Apariencia.
