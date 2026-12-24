# Reservanza — Marketplace de reservas multi-vertical

## Stack
- Backend: NestJS + TypeScript (Node 22)
- Base de datos: PostgreSQL + TypeORM
- Frontend: Next.js (fase 2)
- Pagos: Wompi (PSE + tarjeta)
- Notificaciones: WhatsApp por la Cloud API de Meta + correo (Brevo mientras no haya dominio propio, después Resend)

## Arquitectura
- Monolito modular NestJS — un módulo por dominio
- Multi-vertical: campo `vertical` en `businesses` define el tipo
- Verticales: 'sports_field' | 'barbershop' | 'beauty_center' | 'professional'
- Precios SIEMPRE en centavos como integer (50000 = COP $500.00)
- UUIDs como PK en todas las tablas
- Soft deletes con deleted_at — nunca DELETE físico
- Todo vive en un solo sitio: la portada (`/?ciudad=&tipo=`) mezcla los negocios y se filtra por categoría. Solo se muestran las categorías que ya se pueden reservar (`frontend/lib/verticals.ts` y `backend/src/businesses/verticals.ts`). Los textos generales no hablan solo de canchas
- A los negocios se les invita a empezar, manejen o no reservas hoy: ningún texto da por hecho que ya atienden con reserva o cita. La invitación vive en `/para-negocios`, que dice cuáles categorías ya se pueden abrir
- No hay slots guardados: los turnos libres se calculan del horario semanal del negocio, menos reservas y cierres (`agenda/turns.ts`)

## Estructura
backend/src/
├── auth/
├── users/
├── businesses/
├── services/
├── agenda/ (turnos libres, cierres)
├── bookings/
├── payments/
├── accounts/ (cuentas y gastos)
├── team/ (encargados)
├── premium/ (plan de cada negocio)
├── staff/ (barberos: servicios que hacen y descansos)
├── cities/ (municipios del DANE)
├── notifications/
└── common/ (guards, decorators, filters, interceptors)

## Convenciones
- Archivos: kebab-case
- Clases: PascalCase
- Variables/funciones: camelCase
- Tablas DB: snake_case
- DTOs: siempre validar con class-validator
- Respuesta API estándar: { success, data, message?, timestamp }
- Commits: conventional commits (feat:, fix:, chore:, docs:)

## Comandos
- npm run start:dev — desarrollo
- npm run build — compilar
- npm run test — tests unitarios
- npm run migration:generate -- --name=Nombre — crear migración
- npm run migration:run — correr migraciones

## Reglas de seguridad — CRÍTICAS
- Nunca guardar datos de tarjeta, CVV ni PAN en la DB
- Pagos: solo guardar provider_reference de Wompi y estado
- JWT obligatorio en todas las rutas protegidas
- Rate limiting en todas las rutas públicas
- Variables sensibles solo en .env, nunca hardcodeadas

## Reglas de negocio
- Una reserva guarda cancha, inicio y fin. Dos reservas activas de la misma cancha no se pueden cruzar: lo impide la base de datos (`EX_bookings_no_overlap`)
- El cliente reserva de 1 a 3 turnos seguidos, hasta 90 días adelante. Al cancelar, el rato queda libre sin hacer nada más
- El precio se suma turno por turno, según la hora en que empieza cada uno: de noche (`night_starts_at`) se cobra `night_price_cents`
- En canchas puede haber otro precio para sábados, domingos y festivos (`weekend_price_cents`), también de noche
- Los festivos de Colombia se calculan (`common/holidays.ts`, con copia en `frontend/lib/holidays.ts`: se cambian juntas). El negocio decide si abren como cualquier día, a otra hora o no abren
- Un negocio puede cerrar después de medianoche, hasta las 5 a. m. Esas horas son de la jornada en que abrió: la 1 a. m. del sábado sale en el viernes, con su horario, su precio y su agenda. Para saber de qué día es una hora se usa `workdayOf` (`businesses/schedule.ts`, `frontend/lib/schedule.ts`), nunca la fecha sola. Las cuentas van igual: cada pago y gasto cuenta en su jornada
- Cambiar horario o precio no toca las reservas hechas
- El negocio puede apartar para alguien sin cuenta: queda confirmada de una vez y sin anticipo
- Reservanza Premium es por negocio y trae tres cosas: horas fijas, cuentas del mes (comparar, lo de cada barbero o cancha, Excel) y clientes que dejaron de venir. Nada de lo que era gratis se quitó. Lo que es de Premium se corta en el backend con `BusinessesService.assertPremium`; en la web solo se muestra qué se gana
- El dueño lo prueba 30 días, una sola vez por negocio. Lo pagado, lo de fundadores y las cortesías los activa a mano quien administra Reservanza en `/admin`; los meses se suman a lo que quede. Nada se cobra ni se renueva solo. Se avisa 7 días antes de vencer
- `/admin` es para el rol `admin`, que se pone en la base (nadie se registra así) y también sirve para tener negocios propios. No da acceso a los negocios de otros. Al entrar abre `/admin`, y sin negocio propio no se le pide crear uno
- Hora fija (`bookings.series_id`): repite una reserva 4, 8 o 12 semanas. Son reservas sueltas, en firme y sin anticipo, con el precio de cada día; la semana ocupada o cerrada se salta y se dice cuál. Al alargarla no se vuelve a llenar una semana que ya tuvo la suya, aunque se haya movido. Siguen en pie si se vence Premium, y soltarlas no lo pide
- Dejó de venir: vino dos veces o más, la última hace más de 30 días, y no tiene nada apartado. El negocio le escribe a mano por WhatsApp
- El porcentaje de cada barbero (`share_percentage`) lo ve solo el dueño (`select: false`). Se calcula sobre lo que valen sus citas cumplidas, y al cambiarlo cambia también en los meses pasados
- El encargado (`business_staff`) maneja agenda, clientes y datos del negocio. No ve Cuentas ni el equipo, y no crea ni borra negocios, ni los envía a revisión
- Las ciudades salen de la lista del DANE; se guarda el código, nunca texto libre
- Recordatorios se programan al CONFIRMAR reserva, no al crearla
- Reseñas solo si la reserva está en estado 'completed'
- Una reserva sin pagar vence en `bookings.expires_at` y libera la hora: 15 minutos si se paga por la app, y si el anticipo es directo, 12 horas y nunca después de empezar (`holdUntil`). Máximo 3 sin pagar por celular o correo. Las que ya pasaron sin que el negocio respondiera no cuentan
- Reservar no pide cuenta: nombre, celular y correo. La reserva se maneja con un enlace privado (`/r/<enlace>`, firmado con `JWT_SECRET`, no se guarda); al corregir el celular o el correo cambia el enlace y el anterior deja de servir. Solo se corrigen si pagó anticipo: sin anticipo ya se comprobó con el código
- Barberías: la agenda es de cada barbero, no del servicio. Cada uno tiene los servicios que hace y los días que descansa, y sigue el horario del negocio. Un barbero no entra a la app
- En barbería se reserva una cita de un servicio, que puede empezar cada 30 minutos. El cliente elige barbero o "Cualquiera", y se le asigna uno libre que haga ese servicio. El precio es el mismo todo el día
- El negocio pasa una cita a otro barbero a la misma hora, si está libre y hace ese servicio. Cerrar un rato o el día es por barbero o para todos, y no toca las citas hechas
- Cualquier negocio puede no pedir anticipo (`deposit_percentage` 0). Entonces el cliente confirma con un código de 6 dígitos, máximo 3 reservas próximas sin anticipo por celular o correo en cada negocio, y puede cambiar o cancelar gratis hasta que empiece
- El cliente pide un tipo de cancha y se le asigna cualquiera libre, o elige una
- El cliente cancela hasta que empiece. Con más de 24h le devuelven el anticipo; con menos, el negocio se queda solo con el anticipo pagado por la app: lo cobrado aparte se devuelve. El dueño cancela hasta que empiece y siempre devuelve todo
- Al reservar se manda el precio que vio el cliente (`totalCents`) y al cancelar lo que se le dijo que perdía (`keptCents`): si ya no coinciden, el servidor responde 409 y no hace nada
- No se borra un negocio con devoluciones pendientes
- Cada cosa que le pasa a una reserva queda en `booking_events`, en la misma transacción del cambio (`BookingEventsService.record`): si se agrega una acción nueva, se registra ahí. No guarda datos del cliente. El dueño y el encargado ven el de cada reserva; el de todo el negocio (`/panel/<negocio>/negocio/historial`), solo el dueño
- La reserva guarda por dónde llegó (`source`): portada, enlace del negocio o anotada por él. La portada se marca en la pestaña (`frontend/lib/visit.ts`); ante la duda cuenta como enlace, a favor del negocio. Lo dice el navegador, así que hay que comprobarlo mejor antes de cobrar comisión con ese dato
- Quien reserva ve el celular del negocio (`businesses.phone`) para escribirle por WhatsApp. La app solo promete los avisos que salen (`noticeOf` en `frontend/lib/channels.ts`). Los avisos al negocio llegan al celular del dueño y, si no tiene, al del negocio
- Dentro de una transacción, toda consulta usa su `manager`: pedir otra conexión ahí bloquea la app con muchas reservas a la vez
- Con anticipo, el cliente cambia la hora hasta 24h antes; en canchas, solo entre canchas iguales, y nunca a una que valga menos de lo que ya pagó
- Los códigos de quien reserva llegan al correo (decidido por Brayhan el 2026-12-23, mientras se puede conectar WhatsApp o SMS, que es más fácil para el usuario). Se cambia con `CODE_CHANNEL=whatsapp` en el backend (`common/code-channel.ts`): la web lo lee de `/notifications/channels` y pide el celular en vez del correo. Con el correo, las rutas `/auth/phone/*` responden 503
- "Mis reservas" se abre con el correo y un código de 6 dígitos (10 minutos, 5 intentos, un solo uso), y muestra solo las reservas hechas con ese correo, nunca las de un celular escrito sin comprobar. Las de antes de pedir correo se abren con su enlace. El código solo sale en pantalla en modo de pruebas y sin correo configurado; si el envío falla, no
- El correo de quien reserva va en `users.booking_email`, aparte de `users.email`, que es el de entrar con contraseña: un dueño puede reservar con su mismo correo
- Los avisos al cliente salen por correo con el enlace privado, y también por WhatsApp cuando se conecte. Al que falta por venir, el negocio le recuerda con "Recordarle por WhatsApp", desde su propio número
- La portada recuerda la última reserva hecha en ese navegador (`lib/server/last-booking.ts`): guarda el enlace privado en una cookie que el código de la página no puede leer, y se borra con "Quitar de aquí" o al cerrar sesión
- Las ayudas de la primera vez (`components/guide.tsx`) son de tres pasos, se cierran y no vuelven. La del negocio se va sola con la primera reserva
- Con correo y contraseña solo se registran los negocios. Su sesión dura 30 días, también la del encargado; la de quien reserva y la de quien administra, lo que diga `JWT_EXPIRES_IN` (24 h)
- Un negocio nuevo queda en revisión (`pending`): su equipo usa la agenda, pero nadie más lo ve ni le reserva hasta que quien administra Reservanza compruebe a mano que existe y lo apruebe en `/admin`. Ahí también se le dice qué le falta, o se suspende con una razón que ve el dueño; las reservas hechas siguen en pie. Los correos salen de `BusinessReviewsService`
- Si cambia de nombre, celular, dirección o ciudad pierde el "Negocio revisado" (`reviewed_at`) y vuelve a salir por revisar, sin dejar de recibir reservas
- El tipo de cancha puede ser fútbol de 2 a 15 (`football_7`) o uno propio con nombre (`custom:Vóley playa`): `KIND_PATTERN` en el backend y `kindFrom` en `frontend/lib/courts.ts`
- `WHATSAPP_TEST_PHONES`: con el número de prueba de Meta (máximo 5 celulares), la app solo les escribe a esos y a los demás no les promete mensajes
- WhatsApp solo deja escribir primero con plantillas aprobadas: están en `notifications/whatsapp-templates.ts` y el backend crea al arrancar las que falten. Para cambiar un texto se le pone otro nombre a la plantilla. El correo usa el mismo texto
- Los códigos por WhatsApp usan la plantilla `cupo_codigo`, que Meta solo aprueba con el negocio verificado y límite de 2.000 clientes al día. `canSendCodeTo` mira si ya está aprobada
- El webhook de Meta (`/notifications/whatsapp`, firmado con `WHATSAPP_APP_SECRET`) marca los avisos no entregados y responde solo, máximo una vez por hora, que nadie lee ese número, con el enlace de la reserva
- Contraseña olvidada (`/recuperar`): código de 6 dígitos al correo, con los mismos límites que el del celular. Sin correo configurado y en modo de pruebas, sale en pantalla: quien sepa el correo de un negocio puede entrar, así que hay que conectar el correo antes de abrir a desconocidos. Cambiarla cierra las sesiones abiertas
- Al cancelar una reserva pagada, el pago pasa a 'refund_pending' hasta que el dueño marca la devolución
- En canchas, un servicio equivale a una cancha: sus turnos duran lo mismo que el servicio y van seguidos
- Las reservas confirmadas pasan a 'completed' cuando pasa la hora de fin
- Todas las horas se guardan con zona (timestamptz) y se muestran en America/Bogota
- Las páginas de información (`/privacidad`, `/terminos`, `/cancelaciones`, `/ayuda`, `/contacto`, `/quienes-somos`) explican estas reglas: si una cambia, se cambia también ahí. Los datos de contacto salen de `CONTACT_*` en `frontend/.env.local`, nunca del código. Antes de cobrar de verdad, `IS_TRIAL` pasa a false en `frontend/lib/server/site.ts`
- El negocio elige entre tres formas de anticipo (decidido por Brayhan el 2026-12-23): sin anticipo, y no se le pide ninguna cuenta; manual, con su Nequi o su llave Bre-B obligatoria; o que Reservanza se encargue (Wompi), que hoy sale como "Próximamente". Un negocio nuevo empieza sin anticipo
- Anticipo manual o directo (`businesses.direct_payment`): el cliente le paga al negocio sin pasar por la app y le manda el comprobante por WhatsApp. No hay botón de "Ya pagué": al reservar se crea el pago `direct` en `pending`, y el negocio responde si le llegó. Si dice que sí queda aprobada; si no, se cancela (`payment_rejected`). Mientras tanto el cliente puede soltarla, y el negocio no puede cancelarla sin responder. Si vence sin respuesta se les avisa a los dos y la pregunta sigue en "Te falta": con un sí se recupera si la hora sigue libre; si no, queda por devolver. Si al cliente no le llega ningún aviso, al aprobar se le ofrece al negocio avisarle por WhatsApp con el mensaje escrito
- La cuenta la cambia y la ve solo el dueño, y quien tiene una reserva por pagar; el encargado solo responde si llegó. Nunca sale en rutas públicas (`select: false`): ahí solo va `hasDirectPayment`. No se quita mientras haya un anticipo por responder (409)
- El anticipo directo es plata de verdad aunque `IS_TRIAL` sea true, y cuenta como anticipo al cancelar (`DEPOSIT_PROVIDERS`). Sin cuenta puesta y sin Wompi conectado (`WOMPI_PUBLIC_KEY` y `WOMPI_INTEGRITY_SECRET`) no se pide anticipo, aunque haya quedado un porcentaje: `BusinessesService.findDeposit`. Al conectar Wompi hay que ofrecer la tercera opción del anticipo y cambiar los textos que dicen que no se pide
- Pago simulado: `PAYMENTS_SIMULATED=true` en el .env del backend (se ignora en producción). Para ensayarlo hacen falta además las dos llaves de Wompi, aunque sean inventadas

## Prueba publicada (gratis, no comercial)
- Web en Vercel (carpeta `frontend`), backend en Render (`render.yaml`) y base en Neon (`DATABASE_URL`). Se publica sola con cada cambio en `master`, y las migraciones corren en el build de Render
- Usa `NODE_ENV=staging`: con `production` se apagan el pago simulado y el código en pantalla
- `JWT_SECRET` es el mismo en Render y en Vercel
- Render duerme el backend a los 15 minutos sin visitas: `frontend/lib/server/backend.ts` lo espera y muestra una página mientras abre. Dormido no corren las tareas de cada minuto. No mantenerlo despierto con visitas automáticas: gasta las horas gratis de Neon

## Respuesta API estándar
Todos los endpoints retornan:
{
  success: boolean,
  data: any,
  message?: string,
  timestamp: string
}

## Identidad visual
- Azul y ámbar (aprobada por Brayhan el 2026-12-23). El nombre es Reservanza (elegido por Brayhan el 2026-12-23, porque Cupo ya estaba registrado; antes se llamaba así y queda en nombres internos: el color `cupo`, las cookies, las plantillas de WhatsApp, el repositorio). El logo es un chulo con un bloque ámbar, la hora libre que queda apartada (`lib/logo.ts`). Lema: "Reserva con confianza". Ámbar (`cupo`) = hora libre; azul (`primary`) = lo elegido y lo que se toca. No usar el ámbar para avisos: para eso está `notice`
- El sitio de quien reserva lleva el encabezado azul, y el panel del negocio, azul noche (`foreground`): arriba en el celular, al lado izquierdo en el computador
- Títulos y horas en Lexend 600 (`titulo-1`, `-2`, `-3`, `hora` en `globals.css`); el resto en Source Sans 3. Esquinas: `rounded-hora`, `rounded-boton` y `rounded-tarjeta`
- En la portada cada negocio muestra la franja del día (`components/marketplace/day-strip.tsx`): qué horas están libres y cuáles ocupadas, con lo que devuelve `/agenda/next` en `day`. Foto solo si el negocio la subió: nunca dibujos ni fotos inventadas
- Al elegir la hora, las ocupadas se ven tachadas, no se esconden
- Para pasar de pantalla se usa `GoLink` (avisa que está abriendo) y, en un recorrido, `Step` con `way="seguir"` o `"volver"`. El movimiento solo explica qué cambió, y se apaga con "reducir movimiento"

## Alcance — canchas y barberías
- Empezó con **canchas deportivas (`sports_field`)**. El 2026-12-22 Brayhan pidió abrir ya **barberías (`barbershop`)** en el mismo sitio. Siguen maquillaje y veterinarias; salud queda de última y pide revisión legal (datos sensibles).
- Se construye **primero el lado B2B** (negocio: perfil, canchas, agenda) y **después el B2C** (usuario: búsqueda, reserva, pago) — el B2C necesita datos reales creados por el B2B para probarse.
- Notificaciones (WhatsApp + email) **sí están en el MVP** — reducen no-shows y dan confianza al negocio piloto.
- Reseñas (`reviews`) **no están en el MVP** — dependen de tener historial de reservas `completed`, que no existe en las primeras semanas. Pasan a V2.
- `staff_members` y `bookings.staff_member_id` se usan en barberías; en canchas quedan vacíos.

## Lo que NO va en el MVP
- Belleza, veterinarias y profesionales
- Reseñas (`reviews`)
- Comisión, boost de visibilidad, reportes premium B2B
- App móvil nativa
- Facturación DIAN
- IA de precios dinámicos
- Multi-sede
- Pago total (solo depósito por ahora)

## Roadmap post-MVP
- **V2 — más categorías:** maquillaje y veterinarias, sobre la agenda por persona que ya usan las barberías. Sin reviews ni comisión todavía.
- **V3 — monetización:** reseñas (solo si `booking.status = 'completed'`), Reservanza Premium primero, y después comisión por cliente nuevo y boost de visibilidad.
- **V4 — premium B2B / tercer vertical:** reportes avanzados y multi-sede para negocios; posible tercer vertical (`beauty_center` o `professional`).
- Backlog sin fecha: app móvil nativa, facturación DIAN, IA de precios dinámicos, pago del total de la reserva (vs. depósito).

## Modelo de negocio
- Freemium: negocios entran gratis sin fricción
- Recibir reservas es gratis siempre y sin límite
- Primer cobro (decidido por Brayhan el 2026-12-23): Reservanza Premium, $19.900 al mes, opcional y por negocio, con funciones que ahorran tiempo o dan control. Al vencer vuelve a gratis sin perder datos ni dejar de recibir reservas
- Las reservas que se paguen dentro de la app llevarán una tarifa de servicio aparte, que cubra lo que cobra Wompi. Falta decidir cuánto y quién la paga; pagarle directo al negocio no la tiene
- Comisión: va después de Premium, cuando haya pagos en línea, y solo por clientes nuevos que trajo Reservanza
- Boost de visibilidad: negocios pagan para aparecer primero en búsquedas (V3)
- Reportes avanzados y multi-sede van en Premium
- La suscripción nunca es obligatoria para publicar ni para recibir reservas

## Competencia conocida
- Easycancha: solo canchas, fuerte en Colombia
- AgendaPro: solo belleza/bienestar, modelo B2B
- Fresha/Booksy: solo belleza, mercado global
- Nuestra ventaja: único multi-vertical con marketplace B2C en Colombia

## Diseño de base de datos

### users
id UUID PK, email NULLABLE, password_hash NULLABLE, full_name, phone,
password_changed_at TIMESTAMPTZ,  ← una sesión anterior a esa hora no sirve
booking_email NULLABLE,  ← correo con el que reserva, comprobado con un código
phone_verified_at TIMESTAMPTZ,  ← quien entra con celular no tiene correo ni contraseña
role ENUM('customer','business_owner','business_staff','admin'),
created_at, deleted_at

### phone_codes
id UUID PK, phone, code_hash, attempts INT, expires_at, created_at, deleted_at  ← deleted_at al usarlo
← Códigos para entrar con el celular

### email_codes
Igual que `phone_codes`, con email en vez de phone
← Códigos de quien reserva mientras llegan al correo

### password_codes
Igual que `phone_codes`, con email en vez de phone
← Códigos para cambiar la contraseña olvidada

### businesses
id UUID PK, owner_id FK(users), name,
vertical ENUM('sports_field','barbershop','beauty_center','professional'),
description, phone VARCHAR(20) NULLABLE, address, city, city_code VARCHAR(5) (código DANE), lat FLOAT, lng FLOAT,
opening_hours JSONB,  ← 7 posiciones, 0 = domingo; {open, close} en minutos, o null si no abre; close pasa de 1440 si cierra después de medianoche
has_holiday_hours BOOL, holiday_hours JSONB NULLABLE,  ← horario de los festivos; null = no abre
night_starts_at INT NULLABLE,  ← minuto del día; null si el precio es igual todo el día
reviewed_at TIMESTAMPTZ,  ← cuándo se comprobó que existe
review_note VARCHAR(300),  ← qué le falta o por qué se suspendió; solo lo ve su equipo
deposit_percentage INT,
direct_payment JSONB NULLABLE,  ← {holder, nequi, breb}; a dónde le pagan el anticipo directo
metadata JSONB,  ← atributos únicos por vertical
status ENUM('pending','active','suspended'),
created_at, deleted_at

### services
id UUID PK, business_id FK, name, kind VARCHAR ('football_5', 'padel'…),
duration_minutes INT, price_cents INT, night_price_cents INT NULLABLE, weekend_price_cents INT NULLABLE, weekend_night_price_cents INT NULLABLE, currency VARCHAR(3),
photo_updated_at TIMESTAMPTZ,  ← la foto vive aparte, en service_photos
is_active BOOL, deleted_at

### staff_members
id UUID PK, business_id FK, name,
role VARCHAR, is_active BOOL,
service_ids UUID[] NULLABLE,  ← servicios que hace; null = todos
days_off INT[],  ← 0 = domingo
share_percentage INT NULLABLE,  ← lo que le toca de cada servicio; solo lo ve el dueño
created_at, deleted_at
← Obligatorio en barberías; en canchas no se usa

### closures
id UUID PK, business_id FK, service_id FK NULLABLE, staff_member_id FK NULLABLE,  ← exactamente uno de los dos
start_time TIMESTAMPTZ, end_time TIMESTAMPTZ, created_at, deleted_at
← Rato en que una cancha o un barbero no recibe reservas aunque el horario la tenga abierta

### business_members
id UUID PK, business_id FK, user_id FK NULLABLE, name,
invite_hash, invite_expires_at, created_at, deleted_at
← Encargados. Sin user_id es una invitación por aceptar

### premium_grants
id UUID PK, business_id FK, kind ENUM('trial','paid','founder','courtesy'),
starts_at, ends_at TIMESTAMPTZ, amount_cents INT, created_by FK(users), created_at, deleted_at
← Cada tiempo de Premium empieza donde termina el anterior. Es Premium mientras no pase el último `ends_at`

### expenses
id UUID PK, business_id FK,
category ENUM('rent','utilities','maintenance','staff','other'),
amount_cents INT, created_at, deleted_at

### bookings
id UUID PK, user_id FK NULLABLE, customer_name, customer_phone, customer_email NULLABLE,  ← user_id solo en reservas viejas hechas con cuenta
by_business BOOL,  ← la apartó el negocio, no el cliente
series_id UUID NULLABLE,  ← hora fija de cada semana; null si es suelta
source ENUM('marketplace','link','business') NULLABLE,  ← por dónde llegó; null en las viejas
business_id FK, service_id FK, staff_member_id FK NULLABLE,
start_time TIMESTAMPTZ, end_time TIMESTAMPTZ,
status ENUM('pending','confirmed','cancelled','completed'),
total_cents INT, deposit_cents INT,
notes TEXT, created_at, cancelled_at, no_show_at,
expires_at TIMESTAMPTZ,  ← hasta cuándo se guarda sin pago; null si no vence
payment_reported_at TIMESTAMPTZ,  ← de cuando existía "Ya pagué"; ya no se llena
cancellation_reason ENUM('customer','business','expired','payment_rejected')

### booking_events
id UUID PK, booking_id FK,
type ENUM('created','payment_reported','paid','moved','phone_corrected','email_corrected','collected','collect_undone','no_show','no_show_undone','cancelled','refunded','refund_undone'),
actor ENUM('customer','business','system'), user_id FK NULLABLE,  ← quién del negocio
details JSONB, created_at, deleted_at
← Historial de cada reserva: solo se agrega

### payments
id UUID PK, booking_id FK,
provider VARCHAR ('wompi','direct','cash','transfer'),  ← 'direct' es el anticipo pagado al negocio; efectivo y transferencia los anota el negocio
provider_reference VARCHAR,  ← ID que da Wompi, nunca datos de tarjeta
amount_cents INT, currency VARCHAR(3),
status ENUM('pending','approved','rejected','refund_pending','refunded'),
created_at, paid_at, refunded_at, deleted_at

### notifications
id UUID PK, user_id FK, booking_id FK,
channel ENUM('whatsapp','email','push'),
type ENUM('confirmation','reminder_24h','reminder_1h','cancellation','rescheduled','payment_reported'),
status ENUM('pending','sent','failed','cancelled'),
scheduled_at TIMESTAMPTZ, sent_at TIMESTAMPTZ

### reviews
id UUID PK, booking_id FK, user_id FK, business_id FK,
rating INT CHECK(1-5), comment TEXT, created_at
← Solo se puede crear si booking.status = 'completed'

## Decisiones de arquitectura tomadas
- Monolito modular ahora, preparado para extraer microservicios después
- NO microservicios ni Kubernetes en MVP (problema de escala que aún no existe)
- PostgreSQL como única DB (no Redis, no MongoDB por ahora)
- Reservas con inicio y fin, y turnos calculados del horario (decidido el 2026-12-22; antes los slots eran filas). La doble reserva la evita una restricción de PostgreSQL
- JSONB metadata en businesses para no alterar schema al agregar verticales
- Precios en centavos integer (nunca decimal) para evitar errores de punto flotante

## Flujos principales del MVP

### Onboarding negocio
registro → tipo de negocio → nombre y ubicación → canchas (duración, horario, precio) o barbería (servicios con precio, barberos, horario) → anticipo → revisión de Reservanza → publicado

### Reserva de usuario
portada por ciudad y categoría → qué (tipo de cancha o servicio) → cuándo (duración o barbero, día, hora) → nombre, celular y correo → pagar depósito, o código si no hay anticipo → reserva lista, con enlace privado

### Cancelación
cliente abre su enlace → ve cuánto le devuelven → cancela → la hora queda libre → notificar negocio

## Roadmap del MVP (canchas, B2B → B2C)
- Semanas 1-2: setup + entidades TypeORM (incluye `staff_members` sin uso aún) + conexión DB
- Semanas 3-4: `auth` + módulo `businesses` + `services` (lado B2B: perfil, servicios, precios)
- Semanas 5-6: agenda (lado B2B: horarios/disponibilidad)
- Semanas 7-8: búsqueda + módulo `bookings` (lado B2C: flujo de reserva completo sobre datos reales del B2B)
- Semana 9: pagos con Wompi (depósito)
- Semana 10: notificaciones WhatsApp + email
- Semanas 11-12: testing + piloto con canchas reales
