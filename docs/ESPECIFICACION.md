# Finanzas Casa · Especificación para desarrollo

App de contabilidad doméstica de Andrea y Ricardo, conectada a la base de datos de Supabase **existente** (sin migrar datos). **Versión sencilla (10/12/2026, decisión de Ricardo):** una sola cuenta, tres Balances, Amex y Supermercado. Los apartados 2, 3, 6 y 7 sustituyen a los anteriores; los documentos y maquetas de antes ya no valen.

---

## 1. Stack y principios

- Next.js (App Router) + TypeScript, Tailwind + shadcn/ui, Recharts, `@supabase/ssr`. Despliegue en Vercel.
- Una sola app **responsive**: móvil y ordenador, con barra superior en los dos.
- **Seguridad:** todo acceso a datos con la sesión del usuario (clave anon + RLS). La `service_role` solo en el servidor y solo si es imprescindible; **nunca** se acepta un `userId` enviado desde el navegador: el usuario sale siempre de la sesión.
- Importes con 2 decimales y formato `es-ES` (1.234,56 €), dígitos `tabular-nums`, alineados a la derecha. Fechas dd/mm/aaaa.
- Código e identificadores en inglés; textos de la interfaz en español.

## 2. Cuenta única y Balances

- **Una sola cuenta** de Supabase Auth, con contraseña, que lo ve y lo edita todo. La app no distingue usuarios ni roles. En `user_roles` esa cuenta tiene `admin` (script 21), que es lo que abre los tres Balances en RLS; una cuenta sin fila va a `/sin-acceso`.
- Cada dato pertenece a un **Balance** (`owner`): `casa` (principal), `ricardo` o `andrea`. El Balance sale de la dirección (`/balances/<balance>`) y se valida en el servidor.
- Mapeo de cuentas: `accounts.ownership_scope` = `common` → casa, `ricardo` → ricardo, `andrea` → andrea.

## 3. Navegación

```
Balances (submenú)
  ├─ Casa      /balances/casa       (inicio en el ordenador)
  ├─ Ricardo   /balances/ricardo
  └─ Andrea    /balances/andrea
       Cada uno:  ?ver=movimientos   tabla superpuesta
                  ?ver=presupuesto   tabla superpuesta
                  /flujo             flujo de dinero
                  /bancos            conexiones y cuentas
Amex              /amex                (registro aparte; inicio en el móvil)
Supermercado      /supermercado
```

- **Barra superior en todos los anchos.** Logo; Balances (desplegable), Amex y Supermercado, con icono (y nombre desde `lg`). A la derecha: modo claro/oscuro, asistente, «+ Añadir gasto» (solo ordenador) y Ajustes.
- **Móvil:** al entrar (y desde el logo) se abre la pantalla Amex, con Sabadell, Amex y la diferencia lo primero (Ricardo, 14/12/2026). El «+» de alta rápida de gasto es un botón flotante abajo a la derecha.
- Las direcciones antiguas redirigen a su equivalente en Casa.

## 4. Diseño · estilo A, colores y tarjetas de Apple (14/12/2026)

Aprobado por Ricardo el 14/12/2026 a partir del dashboard de prueba; sustituye a «Crema y ámbar». Colores del sistema de Apple; en texto se usan sus variantes oscuras para llegar a 4,5:1. Definir como tokens (CSS variables + tema Tailwind/shadcn), nunca colores sueltos en componentes:

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#F2F2F7` | Fondo app (gris de iOS) |
| `--surface` | `#FFFFFF` | Tarjetas, tablas |
| `--border` | `#E5E5EA` | Bordes y separadores |
| `--text` | `#1C1C1E` | Texto principal |
| `--muted` | `#6C6C70` | Texto secundario |
| `--accent` | `#0066CC` | Azul de Apple en texto, enlaces, barras y foco |
| `--accent-soft` | `#E5F0FF` | Fondos activos |
| `--positive` | `#1F7A35` | Ingresos, mejoras |
| `--warning` | `#C93400` | Avisos: pendiente, sin concepto, errores de conexión (naranja) |
| `--negative` | `#D70015` | Excesos y negativos: te pasas, falta dinero (rojo) |
| `--track` | `#E3E3E8` | Fondo de barras de progreso y del control segmentado |
| `--hl` | `#0071E3` | Botón principal y logo |
| `--on-hl` | `#FFFFFF` | Texto sobre `--hl` |

Series de gráficos: ingresos `#1F7A35`, gastos `#C93400`, ahorro `#5856D6` (índigo). Comparar conceptos con barras horizontales ordenadas y el importe escrito; evolución con líneas o barras por mes (presupuesto en discontinua); nada de tartas de más de 5 partes. Si un color de Apple no llega a 3:1 sobre blanco, la cifra va escrita al lado.

- Tipografía del sistema de Apple (`-apple-system`, SF Pro) en iPhone y Mac; Manrope (vía `next/font`) en el resto. Título de página 28 px (móvil) / 32 px (ordenador); texto 14 px; mínimo 11 px; cifras grandes en negrita con interletra negativa. Pesos suaves (16/12/2026): títulos y cifras en seminegrita (600), etiquetas en 500, texto normal en 400; nada de negrita gruesa ni títulos pequeños en mayúsculas.
- Tarjetas tipo widget: blancas, radio 22 px, sin borde y con sombra muy suave (sin sombra en oscuro); cabecera con icono y nombre en el color de la cifra. Botones ≥ 44 px de alto; el botón principal es redondeado. Menú superior como pestañas con subrayado (16/12/2026): sin cajas; cada sección con su icono en cuadradito de color como Ajustes de iOS (Balances, barras en verde `--nav-balances`; Amex, su logo; Supermercado, cesta en naranja `--nav-super`); la activa en seminegrita con línea azul debajo. Solo el logo, sin el nombre de la app; «Añadir gasto» es solo un «+» redondo azul. Barra translúcida.
- **Anillos de presupuesto** (como Actividad de Apple) en cada Balance, entre las cifras principales y las fichas: los tres grupos o conceptos de gasto con más presupuesto ese mes, en rojo, naranja y verde (`--activity-1..3`, con pista suave `-soft`). Al lado, lo gastado «de» lo presupuestado y «Quedan …» o «▲ Te pasas en …». Si ningún concepto tiene presupuesto, no sale.
- **Barras de gastos por mes** (como Salud de Apple), al lado de los anillos (debajo en el móvil): los últimos seis meses del año hasta el elegido, «Media mensual» arriba, el presupuesto del mes en línea discontinua y el mes elegido resaltado con su importe; las demás barras, en el mismo naranja con menos opacidad.
- Ingresos con «+» en `--positive`; gastos con «−». El color nunca es la única señal (▲/▼ o signo).
- Accesibilidad: contraste ≥ 4,5:1, foco visible, `aria-label` en botones de solo icono.
- **Modo oscuro** (Apple, 14/12/2026): los mismos tokens en `[data-theme="dark"]` — `--bg #000000`, `--surface #1C1C1E`, `--border #38383A`, `--text #FFFFFF`, `--muted #AEAEB2`, `--accent #0A84FF`, `--accent-soft #0A2A4D`, `--positive #30D158`, `--warning #FF9F0A`, `--negative #FF453A`, `--track #2C2C2E`, `--hl #0071E3`, `--on-hl #FFFFFF`; series: ingresos `#30D158`, gastos `#FF9F0A`, ahorro `#A5A3FF`. Por defecto sigue al sistema; en Ajustes › Apariencia se elige Sistema, Claro u Oscuro (se guarda en el navegador).

## 5. Base de datos (existente, ya preparada con los scripts 01 y 03)

Tablas y columnas que usa la app (no renombrar ni borrar nada):

- **`user_roles`** `(user_id uuid pk, role text)`.
- **`accounts`** `(id, user_id, name, bank, account_type, currency, ownership_scope, created_at)`.
- **`import_templates`** `(id, user_id, account_id, header_row, data_start_row, start_column, date_column, description_column, amount_column, balance_column, …)` · única `(user_id, account_id)`.
- **`transactions`** `(id, user_id, account_id, transaction_date date, amount numeric (gasto negativo), description, movement_type 'expense'|'income', balance, import_hash, category_group, category_subgroup, category, owner, concept_id, flow, note, created_at)`.
  - `owner` = Balance (casa/andrea/ricardo). En importaciones nuevas lo elige el usuario.
  - `flow` ∈ `normal | internal_transfer | card_settlement`. **Solo `normal` cuenta** en ingresos/gastos.
  - Duplicados: únicos `(account_id, import_hash)`.
  - `category_*` = categorías antiguas: solo lectura, no se usan para cálculos.
- **`andrea_concepts`** = **catálogo único de conceptos** `(id, user_id, owner, concept, section 'ingresos'|'gastos'|'ahorro', kind 'manual'|'linked'|'subtotal', parent_id, pagos_visible, link_source, periodicity, sort_order, archived)` · única `(owner, concept)`.
  - `subtotal` = suma de sus hijos (`parent_id`). `linked` = su importe real sale de los movimientos/pagos/compras asignados. `manual` = importe escrito en el Balance.
  - `pagos_visible = true` → aparece en el desplegable de Pagos de ese owner (bloque «Gastos de Pagos»).
- **`andrea_balance`** `(id, user_id, owner, year, month, concept text, concept_id, section, amount)` · importes manuales del Balance (y sobrescrituras manuales de conceptos enlazados). Única nueva `(owner, year, month, concept)`.
- **`andrea_comments`** `(…, owner, year, month, concept, concept_id, comment)`; **`andrea_periodicity`** `(…, owner, concept, concept_id, periodicity)`.
- **`amex_expenses`** = tabla de **Pagos** `(id, user_id, expense_date, concept text = descripción, amount numeric positivo, paid_by 'andrea'|'ricardo'|'otros', pending, comments, import_hash, wallet 'amex'|'andrea'|'ricardo', payment_method_id, concept_id, purchase_id, transaction_id)`.
- **`payment_methods`** `(id, owner 'andrea'|'ricardo', name, kind 'tarjeta'|'efectivo'|'otro', sort_order, archived)`.
- **`supermarket_purchases`** `(id, user_id, purchase_date, store_name, payment_type 'tarjeta'|'efectivo'|'otros'|'amex', total, items jsonb, concept_id)`.
  - `items` = `[{catId, concept, amount}]`. **Agrupar siempre por `catId`** (los nombres cambiaron).
  - `purchase_batches` / `purchase_items` = **no usar** (duplicados antiguos).
- **`monthly_budgets`** `(id, year, month, owner, concept_id, budget_amount, …)` · vacía · única `(owner, year, month, concept_id)`.
- **`user_preferences`** `(user_id, key, value jsonb)` · **`product_category_map`** (fase futura) · **`concept_rules`** (sin uso).

Categorías de Supermercado (`catId` → nombre): frutas Frutas y Verduras · carnes Carnes y Aves · pescados Pescados y Mariscos · legumbres Pasta, legumbres y frutos secos · lacteos Lácteos y Huevos · embutidos Embutidos · panaderia Panadería y Bollería · bebidas Bebidas · conservas Conservas · snacks Snacks y Dulces · limpieza Limpieza · higiene Higiene y Cuidados · congelados Alimentos congelados · otros Otros.

**Permisos (RLS):** hoy hay políticas antiguas laxas. El endurecimiento por `owner`/rol se hará con un script de estreno aparte (no en la fase 1). Mientras, la app debe **filtrar igualmente por owner y rol en todas las consultas** y centralizar esa lógica en un único módulo de acceso a datos.

## 6. Reglas de cálculo

| Indicador | Cálculo |
|---|---|
| Ingresos, gastos e inversión del mes | Suma de los conceptos de cada bloque en la hoja del Balance (`lib/calc/balance.ts`). Solo movimientos con `flow='normal'` |
| Aportaciones a Casa (Ricardo, 10/12/2026) | La cuota mensual y lo que se abona para cubrir gastos de la Amex son **gasto de la persona** (concepto «Traspasos» de su Balance) **e ingreso de Casa** («Traspaso …» o «Transferencia periódica …»). Son movimientos normales en cada lado, con `flow = 'normal'`; no hay ninguna regla especial |
| Resultado | Ingresos − gastos − inversión |
| Queda de presupuesto | Presupuesto de Gastos − gastado en los conceptos que tienen presupuesto. Lo gastado en los demás se dice aparte («fuera») |
| Saldo en el banco | Suma del saldo real (Enable Banking) de las cuentas conectadas del Balance. Nunca `transactions.balance` |
| Adeudado en la Amex | Solo en Casa: la deuda que da Amex vía Sumanza (`liability_value`); no se calcula con los gastos |
| Gasto Supermercado del mes | Suma de `supermarket_purchases.total` del mes |
| % Supermercado vs mes anterior | Mes en curso: gasto del día 1 a hoy vs gasto del mes anterior del día 1 hasta la **primera fecha de compra igual o posterior** al día de hoy (si no hay, mes completo). Mes cerrado: mes completo vs mes completo |
| Desvío Supermercado vs media 12 m | € y % frente a la media de los 12 meses cerrados anteriores; en mes en curso, frente a la media proporcional a los días transcurridos |
| Gastos de la Amex (Ricardo, 14/12/2026) | **No suman en ningún Balance**: son un registro aparte (módulo Amex) con fecha, quién lo paga (Casa, Ricardo o Andrea), concepto (informativo, de cualquier Balance) y si está pendiente de abonar a Casa. Casa cuenta la Amex por el **recibo mensual** del banco (concepto «Amex», `flow = 'normal'`) |
| Gastos apuntados a mano | En el Balance de su concepto; sin concepto, en el de quien pagó |
| Real de un concepto enlazado | Movimientos + gastos a mano (sin Amex) + compras con ese `concept_id` en el mes, salvo importe manual en `andrea_balance` |
| Duplicado al importar | `import_hash` = hash de cuenta + fecha + importe + descripción normalizada |

Doble conteo: el gasto de la Amex cuenta una sola vez, por el recibo mensual en Casa; la lista de la Amex no suma. Los recibos nuevos entran como `normal`; los antiguos que aún son `card_settlement` no suman hasta cambiarlos. Los traspasos entre cuentas del mismo Balance (`internal_transfer`) tampoco suman. En `amex_expenses`, `paid_by` es quién paga (`otros` = Casa) y `pending`, pendiente de abonar; `transaction_id` se conserva, pero no se usa (no se casan abonos con gastos).

## 7. Pantallas

### Balance (Casa, Ricardo y Andrea)
Cada Balance tiene su pantalla, con el mismo diseño y solo con lo suyo:
1. Título y cuatro botones: **Movimientos**, **Presupuesto**, **Flujo** y **Bancos**.
2. Selector de mes y vista de la hoja (Real · Presupuesto · Desvío).
3. Cuatro cifras: saldo en el banco; adeudado en la Amex (Casa) o ingresos (persona); gastado; queda de presupuesto. El saldo y la Amex llegan después, sin frenar la página.
4. **Hoja anual** (concepto × 12 meses; en móvil, el mes elegido) con alta, edición, orden, ocultar, archivar, modo manual y comentarios.

### Movimientos (tabla superpuesta)
Movimientos del banco y gastos a mano del Balance, juntos y por fecha (la Amex tiene su módulo y las compras del súper solo salen en Supermercado). Mes o todos, buscador y filtros (cuenta, concepto, tipo), 50 por página, «N sin concepto» y «Traer del banco» (solo las cuentas del Balance). El concepto se cambia en la propia tabla y se ofrece aplicarlo a los parecidos.

### Amex (módulo del menú, Ricardo 14/12/2026)
Arriba, un cuadro con tres cifras de hoy: **saldo de Sabadell Gasto** (del banco), **adeudado en la Amex** (de Amex vía Sumanza) y la **diferencia**; sin más cuadros (Ricardo, 14/12/2026). Debajo, el mes, la lista principal **«Gastos imputados»** (Fecha, Importe, Descripción, Pagado por, Pendiente) como lista agrupada de iOS (15/12/2026: inicial de quien paga en un círculo —Ricardo azul, Andrea índigo, Casa verde—, descripción, fecha y persona debajo, etiqueta «Pendiente», importe y «›»; debajo, el total y lo pendiente), la lista **«Otros gastos»** (igual; pagados por Ricardo o Andrea sin la Amex, `wallet = 'otros'`, script 23; no suman en ningún Balance) y la lista del mes en directo desde Sumanza, enlazada con lo guardado (por id o mismo importe a ±3 días): cada cargo con quién lo paga, concepto y si está pendiente; «Sin apuntar» si está en Sumanza y no en la app (se añade con un botón); buscador y filtros (quién paga, concepto, solo pendientes). Al pulsar un gasto se edita con el formulario sencillo (abajo); su concepto se conserva. Los cargos se traen solos cada noche, pagados por el titular de la tarjeta y pendientes de abonar.

### Presupuesto (tabla superpuesta)
Importe fijo al mes por concepto (`andrea_concepts.monthly_budget`), **independiente en cada Balance**, editable. En las personas, % sobre la nómina o los ingresos del mes; en Casa, sin %.

### Flujo de dinero
Un diagrama por Balance (`money_flow`, una fila por Balance).

### Bancos
Conexiones de Enable Banking con alguna cuenta del Balance (las demás, plegadas) y las cuentas del Balance. Un mismo banco puede dar cuentas a varios Balances. Los movimientos se traen solos cada noche (21:00), sin duplicados y con concepto automático si el historial lo deja claro; el recibo de la Amex entra como gasto normal (concepto «Amex» de Casa por el historial).

### Añadir gasto
Formulario sencillo (Ricardo, 14/12/2026), en móvil y ordenador: pestaña **Amex u Otros**; fecha (hoy), importe, descripción, **pagado por** (Amex: Casa, Ricardo o Andrea; Otros: Ricardo o Andrea) y **pendiente de abonar a Casa** (si paga una persona; marcado de entrada). Ni Amex ni Otros suman en ningún Balance. Los gastos apuntados a mano de un Balance se siguen cambiando desde sus Movimientos con el formulario completo.

### Supermercado, asistente y ajustes
Supermercado sigue igual. El asistente usa el Balance de la pantalla si no se dice otro. Ajustes: cuenta, apariencia y cerrar sesión.

## 8. Fuera de alcance por ahora
Alertas (email/WhatsApp), lectura de tickets por foto, análisis avanzado de extractos.
